package git

import (
	"context"
	"fmt"
	"path/filepath"
	"strings"
)

// WorktreeInfo describes one entry from `git worktree list --porcelain`.
type WorktreeInfo struct {
	Path       string `json:"path"`
	Name       string `json:"name"`
	Head       string `json:"head"`
	Branch     string `json:"branch"`
	IsMain     bool   `json:"isMain"`
	IsBare     bool   `json:"isBare"`
	IsDetached bool   `json:"isDetached"`
	IsLocked   bool   `json:"isLocked"`
	IsPrunable bool   `json:"isPrunable"`
}

// ParseWorktreeListPorcelain parses `git worktree list --porcelain` output.
func ParseWorktreeListPorcelain(output string) []WorktreeInfo {
	var result []WorktreeInfo
	var current *WorktreeInfo

	flush := func() {
		if current == nil || current.Path == "" {
			return
		}
		if len(result) == 0 {
			current.IsMain = true
		}
		current.Name = filepath.Base(current.Path)
		result = append(result, *current)
		current = nil
	}

	for _, rawLine := range strings.Split(strings.ReplaceAll(output, "\r\n", "\n"), "\n") {
		line := strings.TrimSpace(rawLine)
		if line == "" {
			flush()
			continue
		}
		if path, ok := strings.CutPrefix(line, "worktree "); ok {
			flush()
			current = &WorktreeInfo{Path: strings.TrimSpace(path)}
			continue
		}
		if current == nil {
			continue
		}
		switch {
		case strings.HasPrefix(line, "HEAD "):
			current.Head = strings.TrimSpace(strings.TrimPrefix(line, "HEAD "))
		case strings.HasPrefix(line, "branch "):
			ref := strings.TrimSpace(strings.TrimPrefix(line, "branch "))
			current.Branch = strings.TrimPrefix(ref, "refs/heads/")
		case line == "bare":
			current.IsBare = true
		case line == "detached":
			current.IsDetached = true
		case line == "locked" || strings.HasPrefix(line, "locked "):
			current.IsLocked = true
		case line == "prunable" || strings.HasPrefix(line, "prunable "):
			current.IsPrunable = true
		}
	}
	flush()
	return result
}

// ListWorktrees returns all worktrees linked to the repository at repoPath.
func (s *BranchService) ListWorktrees(ctx context.Context, repoPath string) ([]WorktreeInfo, error) {
	out, err := s.runner.Run(ctx, repoPath, "worktree", "list", "--porcelain")
	if err != nil {
		return nil, fmt.Errorf("list worktrees: %w", err)
	}
	return ParseWorktreeListPorcelain(out), nil
}
