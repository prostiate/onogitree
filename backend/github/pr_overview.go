package github

import (
	"cmp"
	"slices"
	"strings"
)

type prOverviewData struct {
	labels           []string
	labelItems       []PRLabel
	assignees        []string
	reviewers        []string
	reviewerStatuses []PRReviewerStatus
	conversation     []PRConversationEntry
}

func prComments(response prNodes[prCommentResponse]) []PRComment {
	comments := make([]PRComment, 0, len(response.Nodes))
	for _, node := range response.Nodes {
		comment := node.PRComment
		comment.NodeID = node.ID
		comment.Author = node.Author.Login
		comment.Body = rewritePrivateGitHubImages(comment.Body, node.BodyHTML)
		comments = append(comments, comment)
	}
	return comments
}

func (pr *prDetailResponse) overview() prOverviewData {
	labels := make([]string, 0, len(pr.Labels.Nodes))
	labelItems := make([]PRLabel, 0, len(pr.Labels.Nodes))
	for _, label := range pr.Labels.Nodes {
		labels = append(labels, label.Name)
		labelItems = append(labelItems, PRLabel{Name: label.Name, Color: label.Color})
	}
	assignees := make([]string, 0, len(pr.Assignees.Nodes))
	for _, assignee := range pr.Assignees.Nodes {
		if assignee.Login != "" && !slices.Contains(assignees, assignee.Login) {
			assignees = append(assignees, assignee.Login)
		}
	}
	reviewers := []string{}
	statusByReviewer := map[string]string{}
	addReviewer := func(name string) {
		if name != "" && !slices.Contains(reviewers, name) {
			reviewers = append(reviewers, name)
		}
	}
	for _, request := range pr.ReviewRequests.Nodes {
		reviewer := request.RequestedReviewer
		name := cmp.Or(reviewer.Login, reviewer.Name)
		addReviewer(name)
		if name != "" {
			statusByReviewer[name] = "PENDING"
		}
	}
	conversation := make([]PRConversationEntry, 0, len(pr.Comments.Nodes)+len(pr.SubmittedReviews.Nodes))
	for _, comment := range prComments(pr.Comments) {
		conversation = append(conversation, PRConversationEntry{PRComment: comment})
	}
	for _, review := range pr.SubmittedReviews.Nodes {
		login := review.Author.Login
		addReviewer(login)
		if login != "" && statusByReviewer[login] != "PENDING" {
			prev := statusByReviewer[login]
			if review.State == "APPROVED" || review.State == "CHANGES_REQUESTED" || prev == "" || prev == "DISMISSED" {
				statusByReviewer[login] = review.State
			}
		}
		conversation = append(conversation, PRConversationEntry{
			PRComment:   PRComment{NodeID: review.ID, Author: login, Body: rewritePrivateGitHubImages(review.Body, review.BodyHTML), URL: review.URL, CreatedAt: review.SubmittedAt},
			ReviewState: review.State,
		})
	}
	reviewerStatuses := make([]PRReviewerStatus, 0, len(reviewers))
	for _, name := range reviewers {
		reviewerStatuses = append(reviewerStatuses, PRReviewerStatus{
			Login: name,
			State: cmp.Or(statusByReviewer[name], "COMMENTED"),
		})
	}
	slices.SortStableFunc(conversation, func(a, b PRConversationEntry) int {
		return strings.Compare(a.CreatedAt, b.CreatedAt)
	})
	return prOverviewData{
		labels:           labels,
		labelItems:       labelItems,
		assignees:        assignees,
		reviewers:        reviewers,
		reviewerStatuses: reviewerStatuses,
		conversation:     conversation,
	}
}

func (pr *prDetailResponse) commitsAndChecks() ([]PRCommit, string, []PRCheckRun) {
	commits := make([]PRCommit, 0, len(pr.Commits.Nodes))
	for _, node := range pr.Commits.Nodes {
		c := node.Commit
		if c.Oid == "" && c.MessageHeadline == "" {
			continue
		}
		shortOid := c.AbbreviatedOid
		if shortOid == "" && len(c.Oid) >= 7 {
			shortOid = c.Oid[:7]
		}
		commits = append(commits, PRCommit{
			Oid:             c.Oid,
			ShortOid:        shortOid,
			MessageHeadline: c.MessageHeadline,
			Author:          cmp.Or(c.Author.User.Login, c.Author.Name),
			CommittedDate:   c.CommittedDate,
			URL:             c.URL,
		})
	}
	checks := []PRCheckRun{}
	checkStatus := ""
	if len(pr.Commits.Nodes) > 0 {
		rollup := pr.Commits.Nodes[len(pr.Commits.Nodes)-1].Commit.StatusCheckRollup
		checkStatus = rollup.State
		for _, check := range rollup.Contexts.Nodes {
			run := check.PRCheckRun
			if check.Context != "" {
				run = PRCheckRun{Name: check.Context, Status: check.State, DetailsURL: check.TargetURL, StartedAt: check.CreatedAt}
			}
			checks = append(checks, run)
		}
	}
	return commits, checkStatus, checks
}
