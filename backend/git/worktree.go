package git

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"
)

// worktreeMutationTimeout bounds `git worktree add/remove/prune`. Adding a
// worktree checks out a full working tree, so it gets more room than the
// runner's 30s default.
const worktreeMutationTimeout = 2 * time.Minute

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

// ListLinkedWorktreesIfPresent returns only the linked (non-main) worktrees of
// repoPath. It first checks for `.git/worktrees` entries on disk and returns nil
// without spawning git when the repository has no linked worktrees, keeping
// status refreshes free of extra subprocesses for the common case.
func ListLinkedWorktreesIfPresent(ctx context.Context, runner Runner, repoPath string) []WorktreeInfo {
	return listLinkedWorktrees(ctx, runner, repoPath, false)
}

func listLinkedWorktrees(ctx context.Context, runner Runner, repoPath string, quiet bool) []WorktreeInfo {
	entries, err := os.ReadDir(filepath.Join(repoPath, ".git", "worktrees"))
	if err != nil || len(entries) == 0 {
		return nil
	}
	out, err := runStatusCommand(ctx, runner, repoPath, quiet, "worktree", "list", "--porcelain")
	if err != nil {
		return nil
	}
	var linked []WorktreeInfo
	for _, wt := range ParseWorktreeListPorcelain(out) {
		if !wt.IsMain {
			linked = append(linked, wt)
		}
	}
	return linked
}

// validateWorktreeArg rejects empty values and values that git would parse as options.
func validateWorktreeArg(name, value string) error {
	if strings.TrimSpace(value) == "" {
		return fmt.Errorf("%s is required", name)
	}
	if strings.HasPrefix(value, "-") {
		return fmt.Errorf("%s must not start with '-': %q", name, value)
	}
	return nil
}

// CreateWorktree adds a linked worktree at targetPath. When createBranch is true,
// a new branch is created (optionally from baseRef); otherwise the existing
// branch is checked out into the new worktree.
func (s *BranchService) CreateWorktree(ctx context.Context, repoPath, targetPath, branch, baseRef string, createBranch bool) error {
	if err := errors.Join(
		validateWorktreeArg("worktree path", targetPath),
		validateWorktreeArg("branch", branch),
	); err != nil {
		return fmt.Errorf("create worktree: %w", err)
	}
	if baseRef != "" {
		if err := validateWorktreeArg("base ref", baseRef); err != nil {
			return fmt.Errorf("create worktree: %w", err)
		}
	}

	args := []string{"worktree", "add", targetPath, branch}
	if createBranch {
		args = []string{"worktree", "add", "-b", branch, targetPath}
		if baseRef != "" {
			args = append(args, baseRef)
		}
	}
	return s.runWorktreeMutation(ctx, repoPath, "create worktree", args...)
}

// RemoveWorktree removes the linked worktree at worktreePath. force discards
// uncommitted changes in that worktree.
func (s *BranchService) RemoveWorktree(ctx context.Context, repoPath, worktreePath string, force bool) error {
	if err := validateWorktreeArg("worktree path", worktreePath); err != nil {
		return fmt.Errorf("remove worktree: %w", err)
	}
	args := []string{"worktree", "remove"}
	if force {
		args = append(args, "--force")
	}
	args = append(args, worktreePath)
	return s.runWorktreeMutation(ctx, repoPath, "remove worktree", args...)
}

// PruneWorktrees deletes administrative data for worktrees whose directories are gone.
func (s *BranchService) PruneWorktrees(ctx context.Context, repoPath string) error {
	return s.runWorktreeMutation(ctx, repoPath, "prune worktrees", "worktree", "prune")
}

func (s *BranchService) runWorktreeMutation(ctx context.Context, repoPath, action string, args ...string) error {
	ctx, cancel := context.WithTimeout(ctx, worktreeMutationTimeout)
	defer cancel()
	if _, err := s.runner.RunBatch(ctx, repoPath, args...); err != nil {
		return fmt.Errorf("%s: %w", action, err)
	}
	return nil
}
