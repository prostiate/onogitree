package main

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"

	"onogitree/backend/workspace"
)

// ListRepoDirectory lists the immediate children of a repository directory.
func (a *App) ListRepoDirectory(repoPath string, relDir string, showHidden bool) ([]workspace.FileEntry, error) {
	return workspace.ListDirectory(a.ctx, repoPath, relDir, showHidden)
}

func (a *App) isRegisteredRepo(repoPath string) bool {
	if a.store == nil {
		return false
	}
	ws, err := a.store.GetActiveWorkspace()
	if err != nil {
		return false
	}
	clean := filepath.Clean(repoPath)
	repos, err := a.store.GetRepositories(ws.ID)
	if err != nil {
		return false
	}
	for _, repo := range repos {
		if filepath.Clean(repo.Path) == clean {
			return true
		}
	}
	return false
}

// ReadRepoFile reads a regular repository file up to maxBytes.
func (a *App) ReadRepoFile(repoPath string, relPath string, maxBytes int64) (*workspace.FileContentResult, error) {
	return workspace.ReadFileSafe(repoPath, relPath, maxBytes)
}

// WriteRepoFile saves UTF-8 text content to a repository file.
func (a *App) WriteRepoFile(repoPath string, relPath string, content string) (*workspace.FileContentResult, error) {
	return workspace.WriteFileSafe(repoPath, relPath, content)
}

// CreateRepoFile creates a new empty file inside a repository.
func (a *App) CreateRepoFile(repoPath string, relPath string) error {
	return workspace.CreateFileSafe(repoPath, relPath)
}

// CreateRepoDirectory creates a new directory inside a repository.
func (a *App) CreateRepoDirectory(repoPath string, relPath string) error {
	return workspace.CreateDirectorySafe(repoPath, relPath)
}

// RenameRepoPath renames or moves a file or directory inside a repository.
func (a *App) RenameRepoPath(repoPath string, oldRelPath string, newRelPath string) error {
	return workspace.RenamePathSafe(repoPath, oldRelPath, newRelPath)
}

// DeleteRepoPath deletes a file or directory inside a repository.
func (a *App) DeleteRepoPath(repoPath string, relPath string) error {
	return workspace.DeletePathSafe(repoPath, relPath)
}

// IndexWorkspaceFiles builds the quick-open file index for the selected repositories.
func (a *App) IndexWorkspaceFiles(repoPaths []string, maxFilesPerRepo int) ([]workspace.IndexedFile, error) {
	return workspace.IndexWorkspaceFiles(a.ctx, repoPaths, maxFilesPerRepo)
}

// SearchWorkspaceFiles searches text files across the selected repositories.
func (a *App) SearchWorkspaceFiles(req workspace.SearchRequest) (*workspace.SearchResult, error) {
	return workspace.SearchWorkspace(a.ctx, req)
}

// ReplaceInWorkspaceFiles replaces matches across one or more repository files.
func (a *App) ReplaceInWorkspaceFiles(req workspace.ReplaceRequest) (*workspace.ReplaceResult, error) {
	return workspace.ReplaceInWorkspace(a.ctx, req)
}

// OpenFileInExternalEditor opens a repository file in a supported editor.
func (a *App) OpenFileInExternalEditor(repoPath, relPath, editorCmd string) error {
	editor := strings.TrimSpace(editorCmd)
	switch editor {
	case "code", "code-insiders", "cursor", "zed", "nvim":
	default:
		return fmt.Errorf("unsupported external editor %q", editor)
	}

	path, err := externalEditorFile(repoPath, relPath)
	if err != nil {
		return err
	}
	args := []string{path}
	if editor == "nvim" && runtime.GOOS == "linux" {
		nvim, err := exec.LookPath(editor)
		if err != nil {
			return fmt.Errorf("find Neovim: %w", err)
		}
		editor, args = "x-terminal-emulator", []string{"-e", nvim, path}
	}

	cmd := exec.Command(editor, args...)
	if editor == "nvim" {
		cmd.Stdin, cmd.Stdout, cmd.Stderr = os.Stdin, os.Stdout, os.Stderr
	}
	if err := cmd.Start(); err != nil {
		return fmt.Errorf("start external editor %q: %w", editor, err)
	}
	go func() { _ = cmd.Wait() }()
	return nil
}

func externalEditorFile(repoPath, relPath string) (string, error) {
	rel := filepath.Clean(relPath)
	if !filepath.IsLocal(rel) {
		return "", fmt.Errorf("path %q is outside repository", relPath)
	}
	root, err := filepath.Abs(repoPath)
	if err != nil {
		return "", err
	}
	root, err = filepath.EvalSymlinks(root)
	if err != nil {
		return "", err
	}
	target, err := filepath.EvalSymlinks(filepath.Join(root, rel))
	if err != nil {
		return "", err
	}
	resolvedRel, err := filepath.Rel(root, target)
	if err != nil || !filepath.IsLocal(resolvedRel) {
		return "", fmt.Errorf("path %q is outside repository", relPath)
	}
	info, err := os.Stat(target)
	if err != nil {
		return "", err
	}
	if !info.Mode().IsRegular() {
		return "", fmt.Errorf("repository path %q is not a regular file", relPath)
	}
	return target, nil
}
