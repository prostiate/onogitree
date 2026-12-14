package github

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	prListWorkers = 4
	prListFields  = "number,title,url,author,state,isDraft,reviewDecision,updatedAt,statusCheckRollup"
	prDetailQuery = `query($owner: String!, $repo: String!, $number: Int!) {
  repository(owner: $owner, name: $repo) {
    pullRequest(number: $number) {
      id number title url author { login } state isDraft reviewDecision updatedAt
      body baseRefName headRefName mergeable
      labels(first: 100) { nodes { name } }
      reviewRequests(first: 100) { nodes { requestedReviewer {
        ... on User { login }
        ... on Bot { login }
        ... on Mannequin { login }
        ... on Team { name }
        ... on EnterpriseTeam { name }
      } } }
      comments(last: 100) { nodes { id author { login } body url createdAt } }
      submittedReviews: reviews(last: 100, states: [APPROVED, CHANGES_REQUESTED, COMMENTED, DISMISSED]) { nodes {
        id author { login } body url submittedAt state
      } }
      files(first: 100) { ` + prFilePageFields + ` }
      reviewThreads(first: 100) { nodes {
        id path line startLine originalLine diffSide startDiffSide isResolved isOutdated
        comments(first: 100) { nodes { ...ReviewComment } }
      } }
      reviews(last: 100, states: [PENDING]) { nodes {
        id state viewerDidAuthor body comments(first: 100) { nodes { ...ReviewComment } }
      } }
      commits(last: 1) { nodes { commit { statusCheckRollup {
        state
        contexts(first: 100) { nodes {
          ... on CheckRun { name status conclusion detailsUrl startedAt completedAt }
          ... on StatusContext { context state targetUrl createdAt }
        } }
      } } } }
    }
  }
}
fragment ReviewComment on PullRequestReviewComment { id author { login } body url createdAt }`
)

// RepoPRError reports a failed PR listing for one local repository.
type RepoPRError struct {
	RepoPath string `json:"repoPath"`
	Error    string `json:"error"`
}

type prSummaryResponse struct {
	PullRequestSummary
	Author struct{ Login string } `json:"author"`
	Checks []prCheckResponse      `json:"statusCheckRollup"`
}

func (pr prSummaryResponse) summary(repoPath, owner, repo string) PullRequestSummary {
	summary := pr.PullRequestSummary
	summary.RepoPath, summary.Owner, summary.Repo = repoPath, owner, repo
	summary.Author = pr.Author.Login
	return summary
}

// ListPullRequestsAcrossRepos returns PRs newest first and reports individual repository failures.
func (c *Client) ListPullRequestsAcrossRepos(ctx context.Context, repoPaths []string, state string) ([]PullRequestSummary, []RepoPRError, error) {
	state = strings.ToLower(strings.TrimSpace(state))
	if state == "" {
		state = "open"
	}
	switch state {
	case "open", "closed", "merged", "all":
	default:
		return nil, nil, errors.New("invalid pull request state filter")
	}

	type repoResult struct {
		prs []PullRequestSummary
		err error
	}
	results := make([]repoResult, len(repoPaths))
	slots := make(chan struct{}, prListWorkers)
	var workers sync.WaitGroup
schedule:
	for index, repoPath := range repoPaths {
		select {
		case slots <- struct{}{}:
		case <-ctx.Done():
			break schedule
		}
		workers.Go(func() {
			defer func() { <-slots }()
			if ctx.Err() == nil {
				results[index].prs, results[index].err = c.listRepoPRs(ctx, repoPath, state)
			}
		})
	}
	workers.Wait()

	prs := []PullRequestSummary{}
	repoErrors := []RepoPRError{}
	for index, result := range results {
		if result.err != nil {
			repoErrors = append(repoErrors, RepoPRError{RepoPath: repoPaths[index], Error: result.err.Error()})
		}
		prs = append(prs, result.prs...)
	}
	slices.SortStableFunc(prs, func(a, b PullRequestSummary) int {
		aTime, _ := time.Parse(time.RFC3339Nano, a.UpdatedAt)
		bTime, _ := time.Parse(time.RFC3339Nano, b.UpdatedAt)
		return bTime.Compare(aTime)
	})
	return prs, repoErrors, ctx.Err()
}

func (c *Client) listRepoPRs(ctx context.Context, repoPath, state string) ([]PullRequestSummary, error) {
	owner, repo, ok := c.ResolveRepoSlug(ctx, repoPath)
	if !ok {
		return nil, nil
	}
	output, err := c.ghRunner.RunGH(ctx, repoPath, "pr", "list", "--repo", githubHost+"/"+owner+"/"+repo,
		"--state", state, "--limit", "100", "--json", prListFields)
	if err != nil {
		return nil, fmt.Errorf("list pull requests: %w", err)
	}
	var response []prSummaryResponse
	if err := json.Unmarshal([]byte(output), &response); err != nil || response == nil {
		return nil, errors.New("invalid pull request list response")
	}
	prs := make([]PullRequestSummary, 0, len(response))
	for _, pr := range response {
		summary := pr.summary(repoPath, owner, repo)
		for _, check := range pr.Checks {
			status := check.rollupState()
			if status == "FAILURE" {
				summary.CheckStatus = status
				break
			}
			if summary.CheckStatus != "PENDING" {
				summary.CheckStatus = status
			}
		}
		prs = append(prs, summary)
	}
	return prs, nil
}

type prNodes[T any] struct{ Nodes []T }

type prCheckResponse struct {
	PRCheckRun
	Context, State, TargetURL, CreatedAt string
}

func (check prCheckResponse) rollupState() string {
	switch {
	case check.State == "FAILURE" || check.State == "ERROR":
		return "FAILURE"
	case check.State == "SUCCESS":
		return "SUCCESS"
	case check.State != "" || check.Status != "COMPLETED":
		return "PENDING"
	}
	switch check.Conclusion {
	case "SUCCESS", "SKIPPED", "NEUTRAL":
		return "SUCCESS"
	case "ACTION_REQUIRED", "CANCELLED", "FAILURE", "STALE", "STARTUP_FAILURE", "TIMED_OUT":
		return "FAILURE"
	default:
		return "PENDING"
	}
}

type prCommentResponse struct {
	PRComment
	ID     string
	Author struct{ Login string } `json:"author"`
}

func prComments(response prNodes[prCommentResponse]) []PRComment {
	comments := make([]PRComment, 0, len(response.Nodes))
	for _, node := range response.Nodes {
		comment := node.PRComment
		comment.NodeID = node.ID
		comment.Author = node.Author.Login
		comments = append(comments, comment)
	}
	return comments
}

type prDetailResponse struct {
	prSummaryResponse
	ID, Body, BaseRefName, HeadRefName, Mergeable string
	Files                                         prFilePage
	Labels                                        prNodes[struct{ Name string }]
	Comments                                      prNodes[prCommentResponse]
	ReviewRequests                                prNodes[struct {
		RequestedReviewer struct{ Login, Name string }
	}]
	SubmittedReviews prNodes[struct {
		prCommentResponse
		State, SubmittedAt string
	}]
	ReviewThreads prNodes[struct {
		PRReviewThread
		ID       string
		Comments prNodes[prCommentResponse] `json:"comments"`
	}]
	Reviews prNodes[struct {
		ID, State, Body string
		ViewerDidAuthor bool
		Comments        prNodes[prCommentResponse]
	}]
	Commits prNodes[struct {
		Commit struct{ StatusCheckRollup prStatusRollup }
	}]
}

type prStatusRollup struct {
	State    string
	Contexts prNodes[prCheckResponse]
}

// GetPullRequestDetail loads review state and CI checks in a single GraphQL request.
func (c *Client) GetPullRequestDetail(ctx context.Context, repoPath string, number int) (*PullRequestDetail, error) {
	ctx, cancel := context.WithTimeout(ctx, commandTimeout)
	defer cancel()

	owner, repo, err := c.resolvePRRepo(ctx, repoPath, number)
	if err != nil {
		return nil, err
	}
	output, err := c.ghRunner.RunGH(ctx, repoPath, "api", "graphql", "--hostname", githubHost,
		"-f", "query="+prDetailQuery, "-f", "owner="+owner, "-f", "repo="+repo, "-F", "number="+strconv.Itoa(number))
	if err != nil {
		return nil, fmt.Errorf("get pull request detail: %w", err)
	}
	var response struct {
		Data struct {
			Repository struct{ PullRequest *prDetailResponse }
		}
		Errors []json.RawMessage
	}
	if err := json.Unmarshal([]byte(output), &response); err != nil || len(response.Errors) != 0 {
		return nil, errors.New("invalid pull request GraphQL response")
	}
	pr := response.Data.Repository.PullRequest
	if pr == nil || pr.ID == "" {
		return nil, errors.New("pull request detail is missing from the GraphQL response")
	}
	files, err := c.readPRFiles(ctx, repoPath, owner, repo, number, pr.Files)
	if err != nil {
		return nil, err
	}
	detail := &PullRequestDetail{
		PullRequestSummary: pr.summary(repoPath, owner, repo),
		NodeID:             pr.ID,
		Body:               pr.Body,
		BaseRefName:        pr.BaseRefName,
		HeadRefName:        pr.HeadRefName,
		Mergeable:          pr.Mergeable,
		Files:              files,
		Checks:             []PRCheckRun{},
		ReviewThreads:      make([]PRReviewThread, 0, len(pr.ReviewThreads.Nodes)),
	}
	detail.Labels, detail.Reviewers, detail.Conversation = pr.overview()
	for _, node := range pr.ReviewThreads.Nodes {
		thread := node.PRReviewThread
		thread.NodeID = node.ID
		thread.Comments = prComments(node.Comments)
		detail.ReviewThreads = append(detail.ReviewThreads, thread)
	}
	for _, review := range slices.Backward(pr.Reviews.Nodes) {
		if review.ViewerDidAuthor && review.State == "PENDING" {
			detail.PendingReview = &PRPendingReview{NodeID: review.ID, Body: review.Body, Comments: prComments(review.Comments)}
			break
		}
	}
	if len(pr.Commits.Nodes) > 0 {
		rollup := pr.Commits.Nodes[0].Commit.StatusCheckRollup
		detail.CheckStatus = rollup.State
		for _, check := range rollup.Contexts.Nodes {
			run := check.PRCheckRun
			if check.Context != "" {
				run = PRCheckRun{Name: check.Context, Status: check.State, DetailsURL: check.TargetURL, StartedAt: check.CreatedAt}
			}
			detail.Checks = append(detail.Checks, run)
		}
	}
	return detail, nil
}

func (pr *prDetailResponse) overview() ([]string, []string, []PRConversationEntry) {
	labels := make([]string, 0, len(pr.Labels.Nodes))
	for _, label := range pr.Labels.Nodes {
		labels = append(labels, label.Name)
	}
	reviewers := []string{}
	addReviewer := func(name string) {
		if name != "" && !slices.Contains(reviewers, name) {
			reviewers = append(reviewers, name)
		}
	}
	for _, request := range pr.ReviewRequests.Nodes {
		reviewer := request.RequestedReviewer
		addReviewer(cmp.Or(reviewer.Login, reviewer.Name))
	}
	conversation := make([]PRConversationEntry, 0, len(pr.Comments.Nodes)+len(pr.SubmittedReviews.Nodes))
	for _, comment := range prComments(pr.Comments) {
		conversation = append(conversation, PRConversationEntry{PRComment: comment})
	}
	for _, review := range pr.SubmittedReviews.Nodes {
		addReviewer(review.Author.Login)
		conversation = append(conversation, PRConversationEntry{
			PRComment:   PRComment{NodeID: review.ID, Author: review.Author.Login, Body: review.Body, URL: review.URL, CreatedAt: review.SubmittedAt},
			ReviewState: review.State,
		})
	}
	slices.SortStableFunc(conversation, func(a, b PRConversationEntry) int {
		return strings.Compare(a.CreatedAt, b.CreatedAt)
	})
	return labels, reviewers, conversation
}

// GetPullRequestDiff returns the unified diff emitted by gh.
func (c *Client) GetPullRequestDiff(ctx context.Context, repoPath string, number int) (string, error) {
	owner, repo, err := c.resolvePRRepo(ctx, repoPath, number)
	if err != nil {
		return "", err
	}
	diff, err := c.ghRunner.RunGH(ctx, repoPath, "pr", "diff", strconv.Itoa(number), "--repo", githubHost+"/"+owner+"/"+repo, "--color", "never")
	if err != nil {
		return "", fmt.Errorf("get pull request diff: %w", err)
	}
	return diff, nil
}

func (c *Client) resolvePRRepo(ctx context.Context, repoPath string, number int) (string, string, error) {
	if number <= 0 {
		return "", "", errors.New("pull request number must be positive")
	}
	owner, repo, ok := c.ResolveRepoSlug(ctx, repoPath)
	if err := ctx.Err(); err != nil {
		return "", "", err
	}
	if !ok {
		return "", "", errors.New("repository has no GitHub origin")
	}
	return owner, repo, nil
}
