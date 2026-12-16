package main

import (
	"context"

	"github.com/wailsapp/wails/v2/pkg/runtime"
	"onogitree/backend/git"
)

// AuditBranches returns detailed branch metadata, reflog creation info, and
// merge status against main and staging targets.
func (a *App) AuditBranches(repoPath string) (*git.BranchAuditResult, error) {
	return git.AuditBranches(a.ctx, a.runner, repoPath)
}

// DeleteBranch deletes a local branch (-d or -D when force is true).
func (a *App) DeleteBranch(repoPath string, branchName string, force bool) error {
	return a.branchSvc.DeleteBranch(a.ctx, repoPath, branchName, force)
}

// PullRepository pulls changes from the upstream branch of a repository.
func (a *App) PullRepository(repoPath string) error {
	return a.branchSvc.Pull(a.ctx, repoPath)
}

// PullRepositoryRebase pulls changes using rebase.
func (a *App) PullRepositoryRebase(repoPath string) error {
	return a.branchSvc.PullRebase(a.ctx, repoPath)
}

// PushRepositoryForce pushes commits using --force-with-lease.
func (a *App) PushRepositoryForce(repoPath string) error {
	return a.branchSvc.PushForce(a.ctx, repoPath)
}

// PublishBranch publishes the current local branch to origin with upstream tracking.
func (a *App) PublishBranch(repoPath string) error {
	return a.branchSvc.PublishBranch(a.ctx, repoPath)
}

// SyncRepository pulls and then pushes the active branch.
func (a *App) SyncRepository(repoPath string) error {
	return a.branchSvc.Sync(a.ctx, repoPath)
}

// SyncRepositoryRebase pulls with rebase and then pushes the active branch.
func (a *App) SyncRepositoryRebase(repoPath string) error {
	return a.branchSvc.SyncRebase(a.ctx, repoPath)
}

// FetchRepository fetches from the default remote.
func (a *App) FetchRepository(repoPath string) error {
	return a.branchSvc.Fetch(a.ctx, repoPath)
}

// FetchRepositoryPrune fetches from the default remote and prunes deleted refs.
func (a *App) FetchRepositoryPrune(repoPath string) error {
	return a.branchSvc.FetchPrune(a.ctx, repoPath)
}

// FetchRepositoryAll fetches from all remotes with pruning.
func (a *App) FetchRepositoryAll(repoPath string) error {
	return a.branchSvc.FetchAll(a.ctx, repoPath)
}

// StashRepository stashes tracked changes.
func (a *App) StashRepository(repoPath string) error {
	return a.branchSvc.Stash(a.ctx, repoPath)
}

// StashRepositoryIncludeUntracked stashes tracked and untracked changes.
func (a *App) StashRepositoryIncludeUntracked(repoPath string) error {
	return a.branchSvc.StashIncludeUntracked(a.ctx, repoPath)
}

// StashRepositoryStaged stashes only staged changes.
func (a *App) StashRepositoryStaged(repoPath string) error {
	return a.branchSvc.StashStaged(a.ctx, repoPath)
}

// StashApplyLatest applies the latest stash without popping it.
func (a *App) StashApplyLatest(repoPath string) error {
	return a.branchSvc.StashApplyLatest(a.ctx, repoPath)
}

// StashPopLatest applies and drops the latest stash.
func (a *App) StashPopLatest(repoPath string) error {
	return a.branchSvc.StashPopLatest(a.ctx, repoPath)
}

// StashDropAll clears all stashes in the repository.
func (a *App) StashDropAll(repoPath string) error {
	return a.branchSvc.StashDropAll(a.ctx, repoPath)
}

// DiscardAllChanges restores all tracked changes and cleans all untracked files.
func (a *App) DiscardAllChanges(repoPath string) error {
	return a.branchSvc.DiscardAllChanges(a.ctx, repoPath)
}

// ListWorktrees returns all Git worktrees linked to the repository at repoPath.
func (a *App) ListWorktrees(repoPath string) ([]git.WorktreeInfo, error) {
	return a.branchSvc.ListWorktrees(a.ctx, repoPath)
}

// RunAutoFetch quietly runs `git fetch --prune` only on repositories in the
// active workspace that have AutoFetch enabled.
func (a *App) RunAutoFetch() error {
	statuses, err := a.RefreshAllRepositories()
	if err != nil {
		return err
	}

	autoRepos := make([]git.RepoStatus, 0, len(statuses))
	for _, s := range statuses {
		if s.AutoFetchEnabled {
			autoRepos = append(autoRepos, *s)
		}
	}
	if len(autoRepos) == 0 {
		return nil
	}

	go a.pool.FetchAll(context.Background(), autoRepos, func(event git.BatchProgressEvent) {
		runtime.EventsEmit(a.ctx, "batch:progress", event)
	})
	return nil
}

// UndoLastCommit performs git reset --soft HEAD~1.
func (a *App) UndoLastCommit(repoPath string) error {
	return a.branchSvc.UndoLastCommit(a.ctx, repoPath)
}

// AbortRebase aborts an active rebase.
func (a *App) AbortRebase(repoPath string) error {
	return a.branchSvc.AbortRebase(a.ctx, repoPath)
}

// PushTags pushes all local tags to remote.
func (a *App) PushTags(repoPath string) error {
	return a.branchSvc.PushTags(a.ctx, repoPath)
}

// CompareCommitsDiff returns unified diff output between two commits (base..target).
func (a *App) CompareCommitsDiff(repoPath, baseHash, targetHash string) (string, error) {
	return git.CompareCommitsDiff(a.ctx, a.runner, repoPath, baseHash, targetHash)
}

// CompareCommitsFiles returns changed files between two commits.
func (a *App) CompareCommitsFiles(repoPath, baseHash, targetHash string) ([]git.CommitFileChange, error) {
	return git.CompareCommitsFiles(a.ctx, a.runner, repoPath, baseHash, targetHash)
}

// CheckoutCommit checks out a specific commit (detached HEAD).
func (a *App) CheckoutCommit(repoPath, commitHash string) error {
	return git.CheckoutCommit(a.ctx, a.runner, repoPath, commitHash)
}

// CherryPickCommit cherry-picks a commit onto the active branch.
func (a *App) CherryPickCommit(repoPath, commitHash string) error {
	return git.CherryPickCommit(a.ctx, a.runner, repoPath, commitHash)
}

// RevertCommit reverts a commit without opening an editor.
func (a *App) RevertCommit(repoPath, commitHash string) error {
	return git.RevertCommit(a.ctx, a.runner, repoPath, commitHash)
}

// ResetToCommit resets the active branch to commitHash with mode soft, mixed, or hard.
func (a *App) ResetToCommit(repoPath, commitHash, mode string) error {
	return git.ResetToCommit(a.ctx, a.runner, repoPath, commitHash, mode)
}
