package github

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"strings"
)

// InlineCommentInput targets either a new diff line or an existing review thread.
// PendingReviewID attaches the comment to a draft review when supplied.
type InlineCommentInput struct {
	PRNodeID        string `json:"prNodeId"`
	PendingReviewID string `json:"pendingReviewId"`
	ThreadNodeID    string `json:"threadNodeId"`
	Path            string `json:"path"`
	Line            int    `json:"line"`
	Side            string `json:"side"`
	Body            string `json:"body"`
}

const (
	reviewCommentFields = `id author { login } body url createdAt`
	lineVariables       = `$body: String!, $path: String!, $line: Int!, $side: DiffSide!`
	lineInput           = `body: $body, path: $path, line: $line, side: $side`
)

// SetFileViewed updates the current viewer's file review state.
func (c *Client) SetFileViewed(ctx context.Context, prNodeID string, path string, viewed bool) error {
	operation := "markFileAsViewed"
	if !viewed {
		operation = "unmarkFileAsViewed"
	}
	return c.runReviewMutation(ctx, operation, "$pr: ID!, $path: String!", "pullRequestId: $pr, path: $path",
		"pullRequest { id }", nil, "-f", "pr="+prNodeID, "-f", "path="+path)
}

// AddIssueComment posts to the pull request conversation.
func (c *Client) AddIssueComment(ctx context.Context, repoPath string, number int, body string) error {
	if strings.TrimSpace(body) == "" {
		return errors.New("comment body must not be empty")
	}
	ctx, cancel := context.WithTimeout(ctx, commandTimeout)
	defer cancel()

	owner, repo, err := c.resolvePRRepo(ctx, repoPath, number)
	if err != nil {
		return err
	}
	return c.runPRCommand(ctx, repoPath, "comment", strconv.Itoa(number), "--repo", githubHost+"/"+owner+"/"+repo, "--body="+body)
}

// StartPendingReview starts a draft review and returns its GitHub node ID.
func (c *Client) StartPendingReview(ctx context.Context, prNodeID string) (string, error) {
	var payload struct{ PullRequestReview struct{ ID string } }
	err := c.runReviewMutation(ctx, "addPullRequestReview", "$pr: ID!", "pullRequestId: $pr",
		"pullRequestReview { id }", &payload, "-f", "pr="+prNodeID)
	if err != nil {
		return "", err
	}
	if payload.PullRequestReview.ID == "" {
		return "", errors.New("GitHub did not return the pending review ID")
	}
	return payload.PullRequestReview.ID, nil
}

// AddInlineReviewComment posts a comment or saves it to a pending review.
func (c *Client) AddInlineReviewComment(ctx context.Context, input InlineCommentInput) (*PRComment, error) {
	if strings.TrimSpace(input.Body) == "" {
		return nil, errors.New("comment body must not be empty")
	}
	if input.ThreadNodeID != "" {
		return c.addReviewThreadReply(ctx, input)
	}
	if input.Path == "" || input.Line <= 0 || (input.Side != "LEFT" && input.Side != "RIGHT") {
		return nil, errors.New("inline comments require a file path, a positive line number, and a LEFT or RIGHT diff side")
	}

	var payload struct {
		Thread            struct{ Comments prNodes[prCommentResponse] }
		PullRequestReview struct{ Comments prNodes[prCommentResponse] }
	}
	commentSelection := "comments(first: 1) { nodes { " + reviewCommentFields + " } }"
	fields := []string{"-f", "body=" + input.Body, "-f", "path=" + input.Path, "-F", "line=" + strconv.Itoa(input.Line), "-f", "side=" + input.Side}
	if input.PendingReviewID != "" {
		err := c.runReviewMutation(ctx, "addPullRequestReviewThread", "$review: ID!, "+lineVariables,
			"pullRequestReviewId: $review, "+lineInput, "thread { "+commentSelection+" }", &payload,
			append([]string{"-f", "review=" + input.PendingReviewID}, fields...)...)
		if err != nil {
			return nil, err
		}
		return firstReviewComment(payload.Thread.Comments)
	}
	// Submit the single comment with its review in one mutation.
	err := c.runReviewMutation(ctx, "addPullRequestReview", "$pr: ID!, "+lineVariables,
		"pullRequestId: $pr, event: COMMENT, threads: [{ "+lineInput+" }]",
		"pullRequestReview { "+commentSelection+" }", &payload, append([]string{"-f", "pr=" + input.PRNodeID}, fields...)...)
	if err != nil {
		return nil, err
	}
	return firstReviewComment(payload.PullRequestReview.Comments)
}

func (c *Client) addReviewThreadReply(ctx context.Context, input InlineCommentInput) (*PRComment, error) {
	var payload struct{ Comment prCommentResponse }
	fields := []string{"-f", "thread=" + input.ThreadNodeID, "-f", "body=" + input.Body}
	if input.PendingReviewID != "" {
		fields = append(fields, "-f", "review="+input.PendingReviewID)
	}
	err := c.runReviewMutation(ctx, "addPullRequestReviewThreadReply", "$thread: ID!, $body: String!, $review: ID",
		"pullRequestReviewThreadId: $thread, body: $body, pullRequestReviewId: $review",
		"comment { "+reviewCommentFields+" }", &payload, fields...)
	if err != nil {
		return nil, err
	}
	return firstReviewComment(prNodes[prCommentResponse]{Nodes: []prCommentResponse{payload.Comment}})
}

func firstReviewComment(response prNodes[prCommentResponse]) (*PRComment, error) {
	comments := prComments(response)
	if len(comments) == 0 || comments[0].NodeID == "" {
		return nil, errors.New("GitHub did not return the review comment")
	}
	return &comments[0], nil
}

// DeletePendingComment deletes the draft comment identified by the caller.
func (c *Client) DeletePendingComment(ctx context.Context, commentNodeID string) error {
	return c.runReviewMutation(ctx, "deletePullRequestReviewComment", "$comment: ID!", "id: $comment",
		"pullRequestReviewComment { id }", nil, "-f", "comment="+commentNodeID)
}

// SubmitReview submits a pending review or creates a new submitted review.
func (c *Client) SubmitReview(ctx context.Context, prNodeID string, pendingReviewID string, event ReviewEvent, body string) error {
	switch event {
	case ReviewEventApprove, ReviewEventRequestChanges, ReviewEventComment:
	default:
		return errors.New("review event must be APPROVE, REQUEST_CHANGES, or COMMENT")
	}
	operation, idField, id := "addPullRequestReview", "pullRequestId", prNodeID
	if pendingReviewID != "" {
		operation, idField, id = "submitPullRequestReview", "pullRequestReviewId", pendingReviewID
	}
	return c.runReviewMutation(ctx, operation, "$id: ID!, $event: PullRequestReviewEvent!, $body: String",
		idField+": $id, event: $event, body: $body", "pullRequestReview { id }", nil,
		"-f", "id="+id, "-f", "event="+string(event), "-f", "body="+body)
}

// SetReviewThreadResolved resolves or reopens a review thread.
func (c *Client) SetReviewThreadResolved(ctx context.Context, threadNodeID string, resolved bool) error {
	operation := "resolveReviewThread"
	if !resolved {
		operation = "unresolveReviewThread"
	}
	return c.runReviewMutation(ctx, operation, "$thread: ID!", "threadId: $thread",
		"thread { id }", nil, "-f", "thread="+threadNodeID)
}

// CheckoutPRLocally checks for uncommitted changes before checking out a PR.
func (c *Client) CheckoutPRLocally(ctx context.Context, repoPath string, number int) error {
	if repoPath == "" {
		return errors.New("repository path must not be empty")
	}
	ctx, cancel := context.WithTimeout(ctx, commandTimeout)
	defer cancel()

	status, err := c.gitRunner.RunBatch(ctx, repoPath, "status", "--porcelain", "--untracked-files=all", "--ignore-submodules=none")
	if err != nil {
		return fmt.Errorf("check working tree: %w", err)
	}
	if strings.TrimSpace(status) != "" {
		return errors.New("working tree has uncommitted changes; commit or stash them before checking out the pull request")
	}

	owner, repo, err := c.resolvePRRepo(ctx, repoPath, number)
	if err != nil {
		return err
	}
	prURL := fmt.Sprintf("https://%s/%s/%s/pull/%d", githubHost, owner, repo, number)
	return c.runPRCommand(ctx, repoPath, "checkout", prURL)
}

// MergePR merges a pull request with the selected method and branch deletion option.
func (c *Client) MergePR(ctx context.Context, repoPath string, number int, method MergeMethod, deleteBranch bool) error {
	switch method {
	case MergeMethodMerge, MergeMethodSquash, MergeMethodRebase:
	default:
		return errors.New("merge method must be merge, squash, or rebase")
	}
	ctx, cancel := context.WithTimeout(ctx, commandTimeout)
	defer cancel()

	owner, repo, err := c.resolvePRRepo(ctx, repoPath, number)
	if err != nil {
		return err
	}
	args := []string{strconv.Itoa(number), "--repo", githubHost + "/" + owner + "/" + repo, "--" + string(method)}
	if deleteBranch {
		args = append(args, "--delete-branch")
	}
	return c.runPRCommand(ctx, repoPath, "merge", args...)
}

func (c *Client) runPRCommand(ctx context.Context, repoPath, operation string, args ...string) error {
	if _, err := c.ghRunner.RunGH(ctx, repoPath, append([]string{"pr", operation}, args...)...); err != nil {
		return fmt.Errorf("pull request %s: %w", operation, err)
	}
	return nil
}

// Only schema literals form the query. User input is passed as CLI variables.
func (c *Client) runReviewMutation(ctx context.Context, operation, variables, input, selection string, target any, fields ...string) error {
	ctx, cancel := context.WithTimeout(ctx, commandTimeout)
	defer cancel()

	query := fmt.Sprintf("mutation(%s) { %s(input: { %s }) { %s } }", variables, operation, input, selection)
	args := append([]string{"api", "graphql", "--hostname", githubHost, "-f", "query=" + query}, fields...)
	output, err := c.ghRunner.RunGH(ctx, "", args...)
	if err != nil {
		return fmt.Errorf("%s: %w", operation, err)
	}
	var response struct {
		Data   map[string]json.RawMessage
		Errors []json.RawMessage
	}
	if err := json.Unmarshal([]byte(output), &response); err != nil || len(response.Errors) > 0 {
		return fmt.Errorf("%s: invalid GitHub GraphQL response", operation)
	}
	payload := response.Data[operation]
	if len(payload) == 0 || string(payload) == "null" {
		return fmt.Errorf("%s: missing GitHub GraphQL payload", operation)
	}
	if target != nil {
		if err := json.Unmarshal(payload, target); err != nil {
			return fmt.Errorf("%s: invalid GitHub GraphQL payload", operation)
		}
	}
	return nil
}
