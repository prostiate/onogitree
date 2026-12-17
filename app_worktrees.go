package main

import "onogitree/backend/git"

// ListWorktrees returns all Git worktrees linked to the repository at repoPath.
func (a *App) ListWorktrees(repoPath string) ([]git.WorktreeInfo, error) {
	return a.branchSvc.ListWorktrees(a.ctx, repoPath)
}

// CreateWorktree adds a linked worktree at targetPath. When createBranch is true,
// branch is created from baseRef (or HEAD when empty); otherwise the existing
// branch is checked out into the new worktree.
func (a *App) CreateWorktree(repoPath, targetPath, branch, baseRef string, createBranch bool) error {
	return a.branchSvc.CreateWorktree(a.ctx, repoPath, targetPath, branch, baseRef, createBranch)
}

// RemoveWorktree removes the linked worktree at worktreePath (--force when force is true).
func (a *App) RemoveWorktree(repoPath, worktreePath string, force bool) error {
	return a.branchSvc.RemoveWorktree(a.ctx, repoPath, worktreePath, force)
}

// PruneWorktrees prunes stale worktree administrative data.
func (a *App) PruneWorktrees(repoPath string) error {
	return a.branchSvc.PruneWorktrees(a.ctx, repoPath)
}
