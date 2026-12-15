package workspace

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"math"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"onogitree/backend/system"
)

type FileEntry struct {
	Name      string `json:"name"`
	RelPath   string `json:"relPath"`
	IsDir     bool   `json:"isDir"`
	Size      int64  `json:"size"`
	IsIgnored bool   `json:"isIgnored"`
}

type FileContentResult struct {
	RelPath     string `json:"relPath"`
	RepoPath    string `json:"repoPath"`
	Content     string `json:"content"`
	LineCount   int    `json:"lineCount"`
	SizeBytes   int64  `json:"sizeBytes"`
	IsBinary    bool   `json:"isBinary"`
	IsTruncated bool   `json:"isTruncated"`
}

type IndexedFile struct {
	RepoPath string `json:"repoPath"`
	RepoName string `json:"repoName"`
	RelPath  string `json:"relPath"`
}

const (
	defaultReadLimit = 1 << 20
	defaultFileLimit = 10_000
	indexWorkers     = 4
)

func cleanRepoRelativePath(path string) (string, error) {
	clean := filepath.Clean(path)
	if !filepath.IsLocal(clean) {
		return "", fmt.Errorf("path %q is outside repository", path)
	}
	return clean, nil
}

func skipExplorerName(name string) bool {
	switch name {
	case ".git", "node_modules", "dist", ".next", ".nuxt", "target":
		return true
	}
	return false
}

// ListDirectory returns immediate children, with directories first and alphabetical order within each group.
func ListDirectory(ctx context.Context, repoPath string, relDir string, showHidden bool) ([]FileEntry, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	dir, err := cleanRepoRelativePath(relDir)
	if err != nil {
		return nil, err
	}
	root, err := os.OpenRoot(repoPath)
	if err != nil {
		return nil, err
	}
	defer root.Close()
	subdir, err := root.OpenRoot(dir)
	if err != nil {
		return nil, fmt.Errorf("open repository directory %q: %w", relDir, err)
	}
	defer subdir.Close()
	children, err := fs.ReadDir(subdir.FS(), ".")
	if err != nil {
		return nil, err
	}

	entries := make([]FileEntry, 0, len(children))
	for _, child := range children {
		if err := ctx.Err(); err != nil {
			return nil, err
		}
		name := child.Name()
		if !showHidden && (skipExplorerName(name) || strings.HasPrefix(name, ".")) {
			continue
		}
		info, err := child.Info()
		if err != nil {
			if errors.Is(err, fs.ErrNotExist) {
				continue
			}
			return nil, err
		}
		// Keep the tree and quick-open index free of link cycles and special files.
		if !info.IsDir() && !info.Mode().IsRegular() {
			continue
		}
		rel := filepath.ToSlash(filepath.Join(dir, name))
		entries = append(entries, FileEntry{Name: name, RelPath: rel, IsDir: info.IsDir(), Size: info.Size()})
	}

	ignored, err := ignoredExplorerEntries(ctx, repoPath, entries)
	if err != nil {
		return nil, err
	}
	visible := entries[:0]
	for _, entry := range entries {
		entry.IsIgnored = ignored[entry.RelPath]
		if showHidden || !entry.IsIgnored {
			visible = append(visible, entry)
		}
	}
	sort.SliceStable(visible, func(i, j int) bool {
		return visible[i].IsDir && !visible[j].IsDir
	})
	return visible, nil
}

func ignoredExplorerEntries(ctx context.Context, repoPath string, entries []FileEntry) (map[string]bool, error) {
	if len(entries) == 0 || !isGitRepo(repoPath) {
		return nil, nil
	}
	var paths strings.Builder
	for _, entry := range entries {
		if entry.RelPath == ".git" || strings.HasPrefix(entry.RelPath, ".git/") {
			continue
		}
		paths.WriteString("./" + entry.RelPath)
		paths.WriteByte(0)
	}
	if paths.Len() == 0 {
		return nil, nil
	}

	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, "git", "check-ignore", "-z", "--stdin")
	system.ConfigureHiddenCommand(cmd)
	cmd.Dir = repoPath
	cmd.Env = append(cmd.Environ(), "LC_ALL=C", "GIT_TERMINAL_PROMPT=0", "GIT_SSH_COMMAND=ssh -o BatchMode=yes")
	cmd.Stdin = strings.NewReader(paths.String())
	out, err := cmd.Output()
	if ctx.Err() != nil {
		return nil, ctx.Err()
	}
	var exit *exec.ExitError
	if err != nil && (!errors.As(err, &exit) || exit.ExitCode() != 1) {
		if exit != nil && bytes.HasPrefix(exit.Stderr, []byte("fatal: not a git repository")) {
			return nil, nil
		}
		return nil, fmt.Errorf("check Git ignore rules: %w", err)
	}
	if len(out) == 0 {
		return nil, nil
	}
	ignored := make(map[string]bool)
	for path := range strings.SplitSeq(strings.TrimSuffix(string(out), "\x00"), "\x00") {
		ignored[strings.TrimPrefix(path, "./")] = true
	}
	return ignored, nil
}

// ReadFileSafe returns the contents of a repository file within the byte limit.
func ReadFileSafe(repoPath string, relPath string, maxBytes int64) (*FileContentResult, error) {
	rel, err := cleanRepoRelativePath(relPath)
	if err != nil {
		return nil, err
	}
	if maxBytes <= 0 {
		maxBytes = defaultReadLimit
	}
	root, err := os.OpenRoot(repoPath)
	if err != nil {
		return nil, err
	}
	defer root.Close()
	info, err := root.Stat(rel)
	if err != nil {
		return nil, fmt.Errorf("stat repository file %q: %w", relPath, err)
	}
	if !info.Mode().IsRegular() {
		return nil, fmt.Errorf("repository path %q is not a regular file", relPath)
	}
	result := &FileContentResult{
		RepoPath: repoPath, RelPath: filepath.ToSlash(rel), SizeBytes: info.Size(), IsTruncated: info.Size() > maxBytes,
	}
	if result.IsTruncated {
		return result, nil
	}
	file, err := root.Open(rel)
	if err != nil {
		return nil, fmt.Errorf("open repository file %q: %w", relPath, err)
	}
	defer file.Close()
	info, err = file.Stat()
	if err != nil {
		return nil, err
	}
	if !info.Mode().IsRegular() {
		return nil, fmt.Errorf("repository path %q is not a regular file", relPath)
	}
	data, err := io.ReadAll(io.LimitReader(file, min(maxBytes, math.MaxInt64-1)+1))
	if err != nil {
		return nil, err
	}
	result.SizeBytes = max(info.Size(), int64(len(data)))
	if int64(len(data)) > maxBytes {
		result.IsTruncated = true
		return result, nil
	}
	result.IsBinary = !strings.HasPrefix(http.DetectContentType(data), "text/") ||
		bytes.IndexByte(data, 0) >= 0 || !utf8.Valid(data)
	if !result.IsBinary {
		result.Content = string(data)
		if len(data) > 0 {
			result.LineCount = strings.Count(strings.TrimSuffix(result.Content, "\n"), "\n") + 1
		}
	}
	return result, nil
}

// IndexWorkspaceFiles walks repositories in parallel and returns up to the requested number of files per repository.
func IndexWorkspaceFiles(ctx context.Context, repoPaths []string, maxFilesPerRepo int) ([]IndexedFile, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	if maxFilesPerRepo <= 0 {
		maxFilesPerRepo = defaultFileLimit
	}
	runs := make([]struct {
		files []IndexedFile
		err   error
	}, len(repoPaths))
	var wg sync.WaitGroup
	for worker := range min(indexWorkers, len(repoPaths)) {
		wg.Go(func() {
			for i := worker; i < len(repoPaths) && ctx.Err() == nil; i += indexWorkers {
				runs[i].files, runs[i].err = indexRepository(ctx, repoPaths[i], maxFilesPerRepo)
			}
		})
	}
	wg.Wait()
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	files := make([]IndexedFile, 0)
	for _, run := range runs {
		if run.err != nil {
			return nil, run.err
		}
		files = append(files, run.files...)
	}
	return files, nil
}

func indexRepository(ctx context.Context, path string, limit int) ([]IndexedFile, error) {
	ctx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()
	root, err := os.OpenRoot(path)
	if err != nil {
		return nil, err
	}
	defer root.Close()
	var files []IndexedFile
	name := filepath.Base(path)
	err = fs.WalkDir(root.FS(), ".", func(rel string, entry fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if err := ctx.Err(); err != nil {
			return err
		}
		if rel != "." && skipExplorerName(entry.Name()) {
			if entry.IsDir() {
				return fs.SkipDir
			}
			return nil
		}
		if entry.Type().IsRegular() {
			files = append(files, IndexedFile{RepoPath: path, RepoName: name, RelPath: rel})
			if len(files) == limit {
				return fs.SkipAll
			}
		}
		return nil
	})
	return files, err
}
