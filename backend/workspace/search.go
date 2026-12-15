package workspace

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"sync"
	"sync/atomic"
)

const (
	defaultMaxSearchMatches = 500
	maxSearchFileBytes      = 1 << 20 // 1 MiB per file
)

// SearchRequest configures a multi-repository text search.
type SearchRequest struct {
	RepoPaths     []string `json:"repoPaths"`
	Query         string   `json:"query"`
	CaseSensitive bool     `json:"caseSensitive"`
	WholeWord     bool     `json:"wholeWord"`
	UseRegex      bool     `json:"useRegex"`
	IncludeGlob   string   `json:"includeGlob"`
	ExcludeGlob   string   `json:"excludeGlob"`
	MaxMatches    int      `json:"maxMatches"`
}

// SearchMatch represents a single matching line inside a repository file.
type SearchMatch struct {
	RepoPath  string `json:"repoPath"`
	RepoName  string `json:"repoName"`
	RelPath   string `json:"relPath"`
	Line      int    `json:"line"`
	Column    int    `json:"column"`
	LineText  string `json:"lineText"`
	MatchText string `json:"matchText"`
}

// SearchResult holds matches found across repositories.
type SearchResult struct {
	Matches   []SearchMatch `json:"matches"`
	Truncated bool          `json:"truncated"`
}

// ReplaceRequest replaces matches across one or more files.
type ReplaceRequest struct {
	RepoPaths     []string `json:"repoPaths"`
	RelPath       string   `json:"relPath,omitempty"` // optional single-file restriction
	Query         string   `json:"query"`
	Replacement   string   `json:"replacement"`
	CaseSensitive bool     `json:"caseSensitive"`
	WholeWord     bool     `json:"wholeWord"`
	UseRegex      bool     `json:"useRegex"`
	IncludeGlob   string   `json:"includeGlob"`
	ExcludeGlob   string   `json:"excludeGlob"`
}

// ReplaceResult summarizes replacements applied on disk.
type ReplaceResult struct {
	FilesModified     int `json:"filesModified"`
	ReplacementsCount int `json:"replacementsCount"`
}

func compileSearchPattern(query string, caseSensitive, wholeWord, useRegex bool) (*regexp.Regexp, error) {
	if query == "" {
		return nil, errors.New("search query is required")
	}
	pattern := query
	if !useRegex {
		pattern = regexp.QuoteMeta(pattern)
	}
	if wholeWord {
		pattern = `\b(?:` + pattern + `)\b`
	}
	if !caseSensitive {
		pattern = `(?i)` + pattern
	}
	re, err := regexp.Compile(pattern)
	if err != nil {
		return nil, fmt.Errorf("invalid search pattern: %w", err)
	}
	return re, nil
}

func matchesGlobList(relPath, globList string) bool {
	if strings.TrimSpace(globList) == "" {
		return false
	}
	base := filepath.Base(relPath)
	for part := range strings.SplitSeq(globList, ",") {
		g := strings.TrimSpace(part)
		if g == "" {
			continue
		}
		if ok, _ := filepath.Match(g, relPath); ok {
			return true
		}
		if ok, _ := filepath.Match(g, base); ok {
			return true
		}
		if strings.Contains(relPath, strings.Trim(g, "*")) && !strings.ContainsAny(strings.Trim(g, "*"), "*?[") {
			return true
		}
	}
	return false
}

// SearchWorkspace searches text files across the given repositories safely and concurrently.
func SearchWorkspace(ctx context.Context, req SearchRequest) (*SearchResult, error) {
	re, err := compileSearchPattern(req.Query, req.CaseSensitive, req.WholeWord, req.UseRegex)
	if err != nil {
		return nil, err
	}
	maxMatches := req.MaxMatches
	if maxMatches <= 0 {
		maxMatches = defaultMaxSearchMatches
	}
	indexed, err := IndexWorkspaceFiles(ctx, req.RepoPaths, 5000)
	if err != nil {
		return nil, err
	}

	includeGlob := strings.TrimSpace(req.IncludeGlob)
	excludeGlob := strings.TrimSpace(req.ExcludeGlob)
	candidates := make([]IndexedFile, 0, len(indexed))
	for _, file := range indexed {
		if includeGlob != "" && !matchesGlobList(file.RelPath, includeGlob) {
			continue
		}
		if excludeGlob != "" && matchesGlobList(file.RelPath, excludeGlob) {
			continue
		}
		candidates = append(candidates, file)
	}
	if len(candidates) == 0 {
		return &SearchResult{Matches: []SearchMatch{}}, nil
	}

	roots := make(map[string]*os.Root, len(req.RepoPaths))
	for _, rp := range req.RepoPaths {
		if _, exists := roots[rp]; exists {
			continue
		}
		if r, openErr := os.OpenRoot(rp); openErr == nil {
			roots[rp] = r
		}
	}
	defer func() {
		for _, r := range roots {
			_ = r.Close()
		}
	}()

	var literalNeedle []byte
	if req.CaseSensitive && !req.WholeWord && !req.UseRegex {
		literalNeedle = []byte(req.Query)
	}

	perFileMatches := make([][]SearchMatch, len(candidates))
	workers := min(max(runtime.GOMAXPROCS(0), 2), 8, len(candidates))
	var nextIdx atomic.Int64
	var totalFound atomic.Int64

	var wg sync.WaitGroup
	for range workers {
		wg.Go(func() {
			for {
				if ctx.Err() != nil {
					return
				}
				idx := int(nextIdx.Add(1) - 1)
				if idx >= len(candidates) {
					return
				}
				// Soft early stop once we have well over maxMatches in earlier files.
				if int(totalFound.Load()) >= maxMatches*2 {
					return
				}
				file := candidates[idx]
				root := roots[file.RepoPath]
				if root == nil {
					continue
				}
				data, ok := readTextFileFromRoot(root, file.RelPath)
				if !ok {
					continue
				}
				if len(literalNeedle) > 0 {
					if !bytes.Contains(data, literalNeedle) {
						continue
					}
				} else if !re.Match(data) {
					continue
				}

				matches := scanFileMatches(file, data, re, literalNeedle, maxMatches)
				if len(matches) > 0 {
					perFileMatches[idx] = matches
					totalFound.Add(int64(len(matches)))
				}
			}
		})
	}
	wg.Wait()
	if err := ctx.Err(); err != nil {
		return nil, err
	}

	result := &SearchResult{Matches: make([]SearchMatch, 0, min(int(totalFound.Load()), maxMatches))}
	for _, matches := range perFileMatches {
		for _, m := range matches {
			if len(result.Matches) >= maxMatches {
				result.Truncated = true
				return result, nil
			}
			result.Matches = append(result.Matches, m)
		}
	}
	return result, nil
}

func scanFileMatches(file IndexedFile, data []byte, re *regexp.Regexp, literalNeedle []byte, maxMatches int) []SearchMatch {
	var matches []SearchMatch
	lineNum := 1
	offset := 0
	for offset <= len(data) {
		end := bytes.IndexByte(data[offset:], '\n')
		var lineBytes []byte
		if end < 0 {
			lineBytes = data[offset:]
		} else {
			lineBytes = data[offset : offset+end]
		}
		if len(lineBytes) > 0 && lineBytes[len(lineBytes)-1] == '\r' {
			lineBytes = lineBytes[:len(lineBytes)-1]
		}

		var matchStart, matchEnd int
		found := false
		if len(literalNeedle) > 0 {
			if pos := bytes.Index(lineBytes, literalNeedle); pos >= 0 {
				matchStart = pos
				matchEnd = pos + len(literalNeedle)
				found = true
			}
		} else if loc := re.FindIndex(lineBytes); loc != nil {
			matchStart = loc[0]
			matchEnd = loc[1]
			found = true
		}

		if found {
			lineStr := string(lineBytes)
			matches = append(matches, SearchMatch{
				RepoPath:  file.RepoPath,
				RepoName:  file.RepoName,
				RelPath:   file.RelPath,
				Line:      lineNum,
				Column:    matchStart + 1,
				LineText:  lineStr,
				MatchText: lineStr[matchStart:matchEnd],
			})
			if len(matches) >= maxMatches {
				break
			}
		}

		if end < 0 {
			break
		}
		offset += end + 1
		lineNum++
	}
	return matches
}

// ReplaceInWorkspace replaces pattern matches in repository text files safely using os.OpenRoot.
func ReplaceInWorkspace(ctx context.Context, req ReplaceRequest) (*ReplaceResult, error) {
	re, err := compileSearchPattern(req.Query, req.CaseSensitive, req.WholeWord, req.UseRegex)
	if err != nil {
		return nil, err
	}

	var targets []IndexedFile
	if req.RelPath != "" && len(req.RepoPaths) == 1 {
		targets = []IndexedFile{{
			RepoPath: req.RepoPaths[0],
			RepoName: filepath.Base(req.RepoPaths[0]),
			RelPath:  req.RelPath,
		}}
	} else {
		targets, err = IndexWorkspaceFiles(ctx, req.RepoPaths, 5000)
		if err != nil {
			return nil, err
		}
	}

	res := &ReplaceResult{}
	roots := make(map[string]*os.Root, len(req.RepoPaths))
	defer func() {
		for _, r := range roots {
			_ = r.Close()
		}
	}()

	for _, file := range targets {
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		if req.RelPath == "" {
			if strings.TrimSpace(req.IncludeGlob) != "" && !matchesGlobList(file.RelPath, req.IncludeGlob) {
				continue
			}
			if matchesGlobList(file.RelPath, req.ExcludeGlob) {
				continue
			}
		}
		root := roots[file.RepoPath]
		if root == nil {
			r, openErr := os.OpenRoot(file.RepoPath)
			if openErr != nil {
				continue
			}
			roots[file.RepoPath] = r
			root = r
		}
		data, ok := readTextFileFromRoot(root, file.RelPath)
		if !ok {
			continue
		}
		orig := string(data)
		matches := re.FindAllStringIndex(orig, -1)
		if len(matches) == 0 {
			continue
		}
		var updated string
		if req.UseRegex {
			updated = re.ReplaceAllString(orig, req.Replacement)
		} else {
			updated = re.ReplaceAllLiteralString(orig, req.Replacement)
		}
		if updated == orig {
			continue
		}
		if err := writeTextFileToRoot(root, file.RelPath, []byte(updated)); err != nil {
			return nil, fmt.Errorf("replace in %s: %w", file.RelPath, err)
		}
		res.FilesModified++
		res.ReplacementsCount += len(matches)
	}
	return res, nil
}

func readTextFileFromRoot(root *os.Root, relPath string) ([]byte, bool) {
	f, err := root.Open(filepath.FromSlash(relPath))
	if err != nil {
		return nil, false
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil || !info.Mode().IsRegular() || info.Size() > maxSearchFileBytes {
		return nil, false
	}
	data, err := io.ReadAll(io.LimitReader(f, maxSearchFileBytes+1))
	if err != nil || len(data) > maxSearchFileBytes || bytes.IndexByte(data, 0) >= 0 {
		return nil, false
	}
	return data, true
}

func writeTextFileToRoot(root *os.Root, relPath string, data []byte) error {
	f, err := root.OpenFile(filepath.FromSlash(relPath), os.O_WRONLY|os.O_TRUNC, 0o644)
	if err != nil {
		return err
	}
	_, writeErr := f.Write(data)
	closeErr := f.Close()
	if writeErr != nil {
		return writeErr
	}
	return closeErr
}
