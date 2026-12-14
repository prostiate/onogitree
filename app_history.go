package main

import "onogitree/backend/git"

// GetMultiRepoHistory returns the combined history for the selected repositories.
func (a *App) GetMultiRepoHistory(repoPaths []string, limitPerRepo int, allBranches bool) (*git.MultiRepoHistoryResult, error) {
	return git.GetMultiRepoHistory(a.ctx, a.runner, repoPaths, limitPerRepo, allBranches)
}
