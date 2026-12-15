package git

import (
	"context"
	"fmt"
	"strings"
)

// Pull pulls changes from the configured upstream branch.
func (s *BranchService) Pull(ctx context.Context, repoPath string) error {
	_, err := s.runner.RunBatch(ctx, repoPath, "pull")
	return err
}

// PullRebase pulls changes from upstream using rebase.
func (s *BranchService) PullRebase(ctx context.Context, repoPath string) error {
	_, err := s.runner.RunBatch(ctx, repoPath, "pull", "--rebase")
	return err
}

// PushForce pushes the current branch using --force-with-lease for safety.
func (s *BranchService) PushForce(ctx context.Context, repoPath string) error {
	_, err := s.runner.RunBatch(ctx, repoPath, "push", "--force-with-lease")
	return err
}

// PublishBranch publishes the current local branch to origin with upstream tracking.
func (s *BranchService) PublishBranch(ctx context.Context, repoPath string) error {
	branchOut, err := s.runner.Run(ctx, repoPath, "branch", "--show-current")
	if err != nil {
		return err
	}
	branch := strings.TrimSpace(branchOut)
	if branch == "" {
		return fmt.Errorf("cannot publish detached HEAD")
	}
	_, err = s.runner.RunBatch(ctx, repoPath, "push", "-u", "origin", branch)
	return err
}

// Sync pulls from upstream and then pushes local commits.
func (s *BranchService) Sync(ctx context.Context, repoPath string) error {
	if err := s.Pull(ctx, repoPath); err != nil {
		return err
	}
	return s.Push(ctx, repoPath)
}

// SyncRebase pulls with rebase and then pushes local commits.
func (s *BranchService) SyncRebase(ctx context.Context, repoPath string) error {
	if err := s.PullRebase(ctx, repoPath); err != nil {
		return err
	}
	return s.Push(ctx, repoPath)
}

// Fetch fetches updates from the default remote.
func (s *BranchService) Fetch(ctx context.Context, repoPath string) error {
	_, err := s.runner.RunBatch(ctx, repoPath, "fetch")
	return err
}

// FetchPrune fetches updates and prunes deleted remote-tracking branches.
func (s *BranchService) FetchPrune(ctx context.Context, repoPath string) error {
	_, err := s.runner.RunBatch(ctx, repoPath, "fetch", "--prune")
	return err
}

// FetchAll fetches updates from all configured remotes and prunes stale refs.
func (s *BranchService) FetchAll(ctx context.Context, repoPath string) error {
	_, err := s.runner.RunBatch(ctx, repoPath, "fetch", "--all", "--prune")
	return err
}

// Stash saves tracked working tree and staged changes to the stash stack.
func (s *BranchService) Stash(ctx context.Context, repoPath string) error {
	_, err := s.runner.Run(ctx, repoPath, "stash", "push")
	return err
}

// StashIncludeUntracked saves tracked and untracked changes to the stash stack.
func (s *BranchService) StashIncludeUntracked(ctx context.Context, repoPath string) error {
	_, err := s.runner.Run(ctx, repoPath, "stash", "push", "--include-untracked")
	return err
}

// StashStaged saves only staged changes to the stash stack.
func (s *BranchService) StashStaged(ctx context.Context, repoPath string) error {
	_, err := s.runner.Run(ctx, repoPath, "stash", "push", "--staged")
	return err
}

// StashApplyLatest applies the latest stash entry without removing it.
func (s *BranchService) StashApplyLatest(ctx context.Context, repoPath string) error {
	_, err := s.runner.Run(ctx, repoPath, "stash", "apply")
	return err
}

// StashPopLatest applies and removes the latest stash entry.
func (s *BranchService) StashPopLatest(ctx context.Context, repoPath string) error {
	_, err := s.runner.Run(ctx, repoPath, "stash", "pop")
	return err
}

// StashDropAll clears all entries from the stash list.
func (s *BranchService) StashDropAll(ctx context.Context, repoPath string) error {
	_, err := s.runner.Run(ctx, repoPath, "stash", "clear")
	return err
}

// DiscardAllChanges restores all tracked changes and removes all untracked files.
func (s *BranchService) DiscardAllChanges(ctx context.Context, repoPath string) error {
	if _, err := s.runner.Run(ctx, repoPath, "restore", "--staged", "--worktree", "."); err != nil {
		return err
	}
	_, err := s.runner.Run(ctx, repoPath, "clean", "-fd")
	return err
}

// UndoLastCommit performs a soft reset to HEAD~1, keeping changes staged.
func (s *BranchService) UndoLastCommit(ctx context.Context, repoPath string) error {
	_, err := s.runner.Run(ctx, repoPath, "reset", "--soft", "HEAD~1")
	return err
}

// AbortRebase aborts an in-progress rebase operation.
func (s *BranchService) AbortRebase(ctx context.Context, repoPath string) error {
	_, err := s.runner.Run(ctx, repoPath, "rebase", "--abort")
	return err
}

// PushTags pushes all local tags to the remote repository.
func (s *BranchService) PushTags(ctx context.Context, repoPath string) error {
	_, err := s.runner.RunBatch(ctx, repoPath, "push", "--tags")
	return err
}
