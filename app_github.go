package main

import "onogitree/backend/github"

// PullRequestListResult carries the PRs and any per-repository listing failures.
type PullRequestListResult struct {
	PRs        []github.PullRequestSummary `json:"prs"`
	RepoErrors []github.RepoPRError        `json:"repoErrors"`
}

// CheckGHAuth reports whether GitHub CLI is authenticated.
func (a *App) CheckGHAuth() (github.GHAuthStatus, error) {
	return a.githubClient.CheckAuth(a.ctx)
}

// ListPullRequestsAcrossRepos lists PRs for the selected repositories.
func (a *App) ListPullRequestsAcrossRepos(repoPaths []string, state string) (PullRequestListResult, error) {
	prs, repoErrors, err := a.githubClient.ListPullRequestsAcrossRepos(a.ctx, repoPaths, state)
	return PullRequestListResult{PRs: prs, RepoErrors: repoErrors}, err
}

// GetPullRequestDetail loads review details for a pull request.
func (a *App) GetPullRequestDetail(repoPath string, number int) (*github.PullRequestDetail, error) {
	return a.githubClient.GetPullRequestDetail(a.ctx, repoPath, number)
}

// GetPullRequestDiff returns the pull request's unified diff.
func (a *App) GetPullRequestDiff(repoPath string, number int) (string, error) {
	return a.githubClient.GetPullRequestDiff(a.ctx, repoPath, number)
}

// SetFileViewed updates the viewer's file review state.
func (a *App) SetFileViewed(prNodeID, path string, viewed bool) error {
	return a.githubClient.SetFileViewed(a.ctx, prNodeID, path, viewed)
}

// AddIssueComment posts a comment to a pull request conversation.
func (a *App) AddIssueComment(repoPath string, number int, body string) error {
	return a.githubClient.AddIssueComment(a.ctx, repoPath, number, body)
}

// StartPendingReview opens a draft review.
func (a *App) StartPendingReview(prNodeID string) (string, error) {
	return a.githubClient.StartPendingReview(a.ctx, prNodeID)
}

// AddInlineReviewComment posts or saves an inline review comment.
func (a *App) AddInlineReviewComment(input github.InlineCommentInput) (*github.PRComment, error) {
	return a.githubClient.AddInlineReviewComment(a.ctx, input)
}

// DeletePendingComment deletes a draft review comment.
func (a *App) DeletePendingComment(commentNodeID string) error {
	return a.githubClient.DeletePendingComment(a.ctx, commentNodeID)
}

// SubmitReview submits a review to GitHub.
func (a *App) SubmitReview(prNodeID, pendingReviewID string, event github.ReviewEvent, body string) error {
	return a.githubClient.SubmitReview(a.ctx, prNodeID, pendingReviewID, event, body)
}

// SetReviewThreadResolved resolves or reopens a review thread.
func (a *App) SetReviewThreadResolved(threadNodeID string, resolved bool) error {
	return a.githubClient.SetReviewThreadResolved(a.ctx, threadNodeID, resolved)
}

// CheckoutPRLocally checks out a PR after verifying the working tree is clean.
func (a *App) CheckoutPRLocally(repoPath string, number int) error {
	return a.githubClient.CheckoutPRLocally(a.ctx, repoPath, number)
}

// MergePR merges a pull request on GitHub.
func (a *App) MergePR(repoPath string, number int, method github.MergeMethod, deleteBranch bool) error {
	return a.githubClient.MergePR(a.ctx, repoPath, number, method, deleteBranch)
}
