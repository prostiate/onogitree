package github

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"
	"testing"

	"onogitree/backend/git"
)

type prReadGHFunc func(context.Context, string, ...string) (string, error)

func (run prReadGHFunc) RunGH(ctx context.Context, dir string, args ...string) (string, error) {
	return run(ctx, dir, args...)
}

func prReadRepo(t *testing.T, remote string) string {
	t.Helper()
	dir := t.TempDir()
	runner := git.NewCommandRunner("")
	runGit(t, runner, dir, "init")
	runGit(t, runner, dir, "remote", "add", "origin", remote)
	return dir
}

func TestListPullRequestsAcrossRepos(t *testing.T) {
	alpha := prReadRepo(t, "https://github.com/octo/alpha.git")
	beta := prReadRepo(t, "git@github.com:other/beta.git")
	gitlab := prReadRepo(t, "https://gitlab.com/octo/gamma.git")

	client := NewClient(git.NewCommandRunner(""), prReadGHFunc(func(_ context.Context, dir string, args ...string) (string, error) {
		if len(args) < 2 || !slices.Equal(args[:2], []string{"pr", "list"}) || !slices.Contains(args, "open") {
			return "", fmt.Errorf("unexpected list arguments: %v", args)
		}
		switch dir {
		case alpha:
			if !slices.Contains(args, "github.com/octo/alpha") {
				return "", errors.New("list did not target alpha")
			}
			return `[{"number":1,"title":"Alpha","url":"https://github.com/octo/alpha/pull/1","author":{"login":"octocat"},"state":"OPEN","isDraft":true,"reviewDecision":"REVIEW_REQUIRED","updatedAt":"2026-12-14T11:00:00+02:00","statusCheckRollup":[{"__typename":"CheckRun","status":"COMPLETED","conclusion":"SUCCESS"}]}]`, nil
		case beta:
			if !slices.Contains(args, "github.com/other/beta") {
				return "", errors.New("list did not target beta")
			}
			return `[{"number":2,"title":"Beta","url":"https://github.com/other/beta/pull/2","author":null,"state":"OPEN","updatedAt":"2026-12-14T10:00:00Z","statusCheckRollup":[{"__typename":"CheckRun","status":"IN_PROGRESS"},{"__typename":"StatusContext","state":"FAILURE"}]}]`, nil
		default:
			return "", fmt.Errorf("unexpected repository: %s", dir)
		}
	}))

	got, repoErrors, err := client.ListPullRequestsAcrossRepos(context.Background(), []string{alpha, gitlab, beta}, "open")
	want := []PullRequestSummary{
		{RepoPath: beta, Owner: "other", Repo: "beta", Number: 2, Title: "Beta", URL: "https://github.com/other/beta/pull/2", State: "OPEN", CheckStatus: "FAILURE", UpdatedAt: "2026-12-14T10:00:00Z"},
		{RepoPath: alpha, Owner: "octo", Repo: "alpha", Number: 1, Title: "Alpha", URL: "https://github.com/octo/alpha/pull/1", Author: "octocat", State: "OPEN", IsDraft: true, ReviewDecision: "REVIEW_REQUIRED", CheckStatus: "SUCCESS", UpdatedAt: "2026-12-14T11:00:00+02:00"},
	}
	if err != nil || len(repoErrors) != 0 || !slices.Equal(got, want) {
		t.Fatalf("ListPullRequestsAcrossRepos() = (%+v, %+v, %v), want %+v", got, repoErrors, err, want)
	}
}

func TestListPullRequestsAcrossReposKeepsPartialResults(t *testing.T) {
	alpha := prReadRepo(t, "https://github.com/octo/alpha.git")
	beta := prReadRepo(t, "https://github.com/octo/beta.git")
	client := NewClient(git.NewCommandRunner(""), prReadGHFunc(func(_ context.Context, dir string, _ ...string) (string, error) {
		if dir == alpha {
			return "", errors.New("unavailable")
		}
		return `[{"number":2,"updatedAt":"2026-12-14T10:00:00Z"}]`, nil
	}))

	got, repoErrors, err := client.ListPullRequestsAcrossRepos(context.Background(), []string{alpha, beta}, "")
	if err != nil || len(got) != 1 || got[0].RepoPath != beta || len(repoErrors) != 1 || repoErrors[0].RepoPath != alpha || repoErrors[0].Error == "" {
		t.Fatalf("ListPullRequestsAcrossRepos() = (%+v, %+v, %v), want one PR from beta and one error for alpha", got, repoErrors, err)
	}
}

func TestListPullRequestsAcrossReposHonorsCancellation(t *testing.T) {
	dir := prReadRepo(t, "https://github.com/octo/tree.git")
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	client := NewClient(git.NewCommandRunner(""), prReadGHFunc(func(ctx context.Context, _ string, _ ...string) (string, error) {
		cancel()
		return "", ctx.Err()
	}))

	_, _, err := client.ListPullRequestsAcrossRepos(ctx, []string{dir}, "open")
	if !errors.Is(err, context.Canceled) {
		t.Fatalf("ListPullRequestsAcrossRepos() error = %v, want context.Canceled", err)
	}
}

func TestGetPullRequestDetailMapsReviewAndChecks(t *testing.T) {
	dir := prReadRepo(t, "https://github.com/octo/tree.git")
	calls := 0
	client := NewClient(git.NewCommandRunner(""), prReadGHFunc(func(_ context.Context, gotDir string, args ...string) (string, error) {
		calls++
		if gotDir != dir || len(args) < 2 || !slices.Equal(args[:2], []string{"api", "graphql"}) ||
			!slices.Contains(args, "owner=octo") || !slices.Contains(args, "repo=tree") || !slices.Contains(args, "number=42") {
			return "", fmt.Errorf("unexpected GraphQL arguments: %v", args)
		}
		return `{"data":{"repository":{"pullRequest":{
			"id":"PR_id","number":42,"title":"Tree","body":"PR body","author":{"login":"octocat"},
			"url":"https://github.com/octo/tree/pull/42","state":"OPEN","isDraft":false,"reviewDecision":"REVIEW_REQUIRED",
			"updatedAt":"2026-12-14T10:00:00Z","baseRefName":"main","headRefName":"topic","mergeable":"MERGEABLE",
			"labels":{"nodes":[{"name":"bug"}]},
            "reviewRequests":{"nodes":[{"requestedReviewer":{"login":"reviewer"}},{"requestedReviewer":{"name":"Core","slug":"core"}}]},
            "comments":{"nodes":[{"id":"issue","author":{"login":"octocat"},"body":"Ready to review","createdAt":"2026-12-14T07:00:00Z"}]},
            "files":{"nodes":[
				{"path":"a.go","additions":3,"deletions":1,"changeType":"MODIFIED","viewerViewedState":"VIEWED"},
				{"path":"b.go","changeType":"ADDED","viewerViewedState":"UNVIEWED"},
				{"path":"c.go","changeType":"MODIFIED","viewerViewedState":"DISMISSED"}
			]},
			"reviewThreads":{"nodes":[
				{"id":"thread","path":"a.go","line":8,"startLine":6,"originalLine":7,"diffSide":"RIGHT","startDiffSide":"LEFT","isResolved":true,"isOutdated":false,
				"comments":{"nodes":[{"id":"comment","author":{"login":"reviewer"},"body":"Done","url":"https://github.com/octo/tree/pull/42#discussion_r1","createdAt":"2026-12-14T08:00:00Z"}]}},
				{"id":"outdated","path":"b.go","line":null,"startLine":null,"originalLine":3,"diffSide":"LEFT","startDiffSide":null,"isResolved":false,"isOutdated":true,"comments":{"nodes":[]}}
			]},
			"submittedReviews":{"nodes":[{"id":"submitted","state":"COMMENTED","author":{"login":"me"},"body":"Reviewed","submittedAt":"2026-12-14T08:30:00Z"}]},
			"reviews":{"nodes":[
				{"id":"pending","state":"PENDING","viewerDidAuthor":true,"body":"Draft body",
				"comments":{"nodes":[{"id":"draft","author":{"login":"me"},"body":"Draft comment","url":"https://github.com/octo/tree/pull/42#discussion_r2","createdAt":"2026-12-14T09:00:00Z"}]}},
				{"id":"other","state":"PENDING","viewerDidAuthor":false,"comments":{"nodes":[]}}
			]},
			"commits":{"nodes":[{"commit":{"statusCheckRollup":{"state":"FAILURE","contexts":{"nodes":[
				{"__typename":"CheckRun","name":"tests","status":"COMPLETED","conclusion":"SUCCESS","detailsUrl":"https://example.com/tests","startedAt":"2026-12-14T08:00:00Z","completedAt":"2026-12-14T08:01:00Z"},
				{"__typename":"StatusContext","context":"legacy","state":"FAILURE","targetUrl":"https://example.com/legacy","createdAt":"2026-12-14T08:00:00Z"}
			]}}}}]}
		}}}}`, nil
	}))

	got, err := client.GetPullRequestDetail(context.Background(), dir, 42)
	if err != nil || got == nil || calls != 1 {
		t.Fatalf("GetPullRequestDetail() = (%+v, %v) after %d calls, want detail after one call", got, err, calls)
	}
	wantSummary := PullRequestSummary{
		RepoPath: dir, Owner: "octo", Repo: "tree", Number: 42, Title: "Tree", URL: "https://github.com/octo/tree/pull/42",
		Author: "octocat", State: "OPEN", ReviewDecision: "REVIEW_REQUIRED", UpdatedAt: "2026-12-14T10:00:00Z", CheckStatus: "FAILURE",
	}
	if got.PullRequestSummary != wantSummary || got.NodeID != "PR_id" || got.Body != "PR body" ||
		got.BaseRefName != "main" || got.HeadRefName != "topic" || got.Mergeable != "MERGEABLE" {
		t.Fatalf("unexpected detail metadata: %+v", got)
	}

	if !slices.Equal(got.Labels, []string{"bug"}) || !slices.Equal(got.Reviewers, []string{"reviewer", "Core", "me"}) {
		t.Fatalf("unexpected labels and reviewers: %v, %v", got.Labels, got.Reviewers)
	}
	if len(got.Conversation) != 2 || got.Conversation[0].NodeID != "issue" || got.Conversation[1].Body != "Reviewed" || got.Conversation[1].ReviewState != "COMMENTED" {
		t.Fatalf("unexpected conversation: %+v", got.Conversation)
	}

	wantFiles := []PRFile{
		{Path: "a.go", Additions: 3, Deletions: 1, ChangeType: "MODIFIED", ViewerViewedState: "VIEWED"},
		{Path: "b.go", ChangeType: "ADDED", ViewerViewedState: "UNVIEWED"},
		{Path: "c.go", ChangeType: "MODIFIED", ViewerViewedState: "DISMISSED"},
	}
	if !slices.Equal(got.Files, wantFiles) {
		t.Errorf("Files = %+v, want %+v", got.Files, wantFiles)
	}
	if len(got.ReviewThreads) != 2 {
		t.Fatalf("ReviewThreads = %+v, want two threads", got.ReviewThreads)
	}
	thread, outdated := got.ReviewThreads[0], got.ReviewThreads[1]
	wantComments := []PRComment{{NodeID: "comment", Author: "reviewer", Body: "Done", URL: "https://github.com/octo/tree/pull/42#discussion_r1", CreatedAt: "2026-12-14T08:00:00Z"}}
	if thread.NodeID != "thread" || thread.Path != "a.go" || !thread.IsResolved || thread.IsOutdated ||
		thread.Line == nil || *thread.Line != 8 || thread.StartLine == nil || *thread.StartLine != 6 ||
		thread.OriginalLine == nil || *thread.OriginalLine != 7 || thread.DiffSide != "RIGHT" || thread.StartDiffSide != "LEFT" ||
		!slices.Equal(thread.Comments, wantComments) {
		t.Errorf("unexpected resolved thread: %+v", thread)
	}
	if outdated.IsResolved || !outdated.IsOutdated || outdated.Line != nil || outdated.StartLine != nil || outdated.DiffSide != "LEFT" || outdated.StartDiffSide != "" {
		t.Errorf("unexpected outdated thread: %+v", outdated)
	}
	wantDrafts := []PRComment{{NodeID: "draft", Author: "me", Body: "Draft comment", URL: "https://github.com/octo/tree/pull/42#discussion_r2", CreatedAt: "2026-12-14T09:00:00Z"}}
	if got.PendingReview == nil || got.PendingReview.NodeID != "pending" || got.PendingReview.Body != "Draft body" ||
		!slices.Equal(got.PendingReview.Comments, wantDrafts) {
		t.Errorf("unexpected pending review: %+v", got.PendingReview)
	}
	wantChecks := []PRCheckRun{
		{Name: "tests", Status: "COMPLETED", Conclusion: "SUCCESS", DetailsURL: "https://example.com/tests", StartedAt: "2026-12-14T08:00:00Z", CompletedAt: "2026-12-14T08:01:00Z"},
		{Name: "legacy", Status: "FAILURE", DetailsURL: "https://example.com/legacy", StartedAt: "2026-12-14T08:00:00Z"},
	}
	if !slices.Equal(got.Checks, wantChecks) {
		t.Errorf("Checks = %+v, want %+v", got.Checks, wantChecks)
	}
}

func TestGetPullRequestDetailRejectsGraphQLErrors(t *testing.T) {
	dir := prReadRepo(t, "https://github.com/octo/tree.git")
	client := NewClient(git.NewCommandRunner(""), prReadGHFunc(func(context.Context, string, ...string) (string, error) {
		return `{"data":{"repository":{"pullRequest":{"id":"PR_id","number":42}}},"errors":[{"message":"partial data"}]}`, nil
	}))
	if got, err := client.GetPullRequestDetail(context.Background(), dir, 42); got != nil || err == nil {
		t.Fatalf("GetPullRequestDetail() = (%+v, %v), want an error for the partial response", got, err)
	}
}

func TestGetPullRequestDiffReturnsUnifiedDiff(t *testing.T) {
	dir := prReadRepo(t, "https://github.com/octo/tree.git")
	const diff = "diff --git a/a.go b/a.go\n--- a/a.go\n+++ b/a.go\n@@ -1 +1 @@\n-old\n+new\n"
	client := NewClient(git.NewCommandRunner(""), prReadGHFunc(func(_ context.Context, gotDir string, args ...string) (string, error) {
		if gotDir != dir || len(args) < 3 || strings.Join(args[:3], " ") != "pr diff 42" ||
			!slices.Contains(args, "github.com/octo/tree") || !slices.Contains(args, "never") {
			return "", fmt.Errorf("unexpected diff arguments: %v", args)
		}
		return diff, nil
	}))

	got, err := client.GetPullRequestDiff(context.Background(), dir, 42)
	if err != nil || got != diff {
		t.Fatalf("GetPullRequestDiff() = (%q, %v), want %q", got, err, diff)
	}
}

func TestGetPullRequestDiffFallsBackToFilesAPIOnLargePR(t *testing.T) {
	dir := prReadRepo(t, "https://github.com/octo/tree.git")
	calls := 0
	client := NewClient(git.NewCommandRunner(""), prReadGHFunc(func(_ context.Context, gotDir string, args ...string) (string, error) {
		calls++
		if gotDir != dir {
			return "", fmt.Errorf("unexpected dir: %s", gotDir)
		}
		if len(args) >= 2 && args[0] == "pr" && args[1] == "diff" {
			return "", errors.New("gh command failed: exit status 1 (HTTP 406: diff exceeded maximum number of lines)")
		}
		if len(args) >= 3 && args[0] == "api" && args[1] == "--paginate" && args[2] == "repos/octo/tree/pulls/42/files" {
			// Simulate two paginated JSON arrays concatenated by gh api --paginate.
			return `[{"filename":"a.go","status":"modified","patch":"@@ -1,2 +1,2 @@\n-old\n+new"},{"filename":"added.go","status":"added","patch":"@@ -0,0 +1 @@\n+hello"}]` +
				`[{"filename":"new.go","previous_filename":"old.go","status":"renamed","patch":"@@ -1 +1 @@\n-a\n+b"},{"filename":"removed.go","status":"removed","patch":"@@ -1 +0,0 @@\n-gone"},{"filename":"image.png","status":"added","patch":""}]`, nil
		}
		return "", fmt.Errorf("unexpected arguments: %v", args)
	}))

	got, err := client.GetPullRequestDiff(context.Background(), dir, 42)
	if err != nil {
		t.Fatalf("GetPullRequestDiff() unexpected error: %v", err)
	}
	if calls != 2 {
		t.Fatalf("expected 2 gh calls (diff + api fallback), got %d", calls)
	}
	for _, wantSubstr := range []string{
		"diff --git a/a.go b/a.go\n--- a/a.go\n+++ b/a.go\n@@ -1,2 +1,2 @@\n-old\n+new\n",
		"diff --git a/added.go b/added.go\n--- /dev/null\n+++ b/added.go\n@@ -0,0 +1 @@\n+hello\n",
		"diff --git a/old.go b/new.go\n--- a/old.go\n+++ b/new.go\n@@ -1 +1 @@\n-a\n+b\n",
		"diff --git a/removed.go b/removed.go\n--- a/removed.go\n+++ /dev/null\n@@ -1 +0,0 @@\n-gone\n",
	} {
		if !strings.Contains(got, wantSubstr) {
			t.Errorf("fallback diff missing expected section:\nwant:\n%s\ngot:\n%s", wantSubstr, got)
		}
	}
	if strings.Contains(got, "image.png") {
		t.Errorf("expected binary/empty-patch file to be omitted from reconstructed unified diff, got:\n%s", got)
	}
}

func TestGetPullRequestDetailLoadsAllFilePages(t *testing.T) {
	dir := prReadRepo(t, "https://github.com/octo/tree.git")
	calls := 0
	client := NewClient(git.NewCommandRunner(""), prReadGHFunc(func(_ context.Context, _ string, args ...string) (string, error) {
		calls++
		if calls == 1 {
			return `{"data":{"repository":{"pullRequest":{"id":"PR_id","files":{"nodes":[{"path":"first.go","viewerViewedState":"VIEWED"}],"pageInfo":{"hasNextPage":true,"endCursor":"next"}}}}}}`, nil
		}
		if !slices.Contains(args, "cursor=next") || !slices.Contains(args, "number=42") {
			return "", fmt.Errorf("missing pagination arguments: %v", args)
		}
		return `{"data":{"repository":{"pullRequest":{"files":{"nodes":[{"path":"second.go","viewerViewedState":"UNVIEWED"}],"pageInfo":{"hasNextPage":false}}}}}}`, nil
	}))
	got, err := client.GetPullRequestDetail(context.Background(), dir, 42)
	if err != nil {
		t.Fatal(err)
	}
	want := []PRFile{{Path: "first.go", ViewerViewedState: "VIEWED"}, {Path: "second.go", ViewerViewedState: "UNVIEWED"}}
	if !slices.Equal(got.Files, want) || calls != 2 {
		t.Fatalf("got files %v in %d calls, want %v in two calls", got.Files, calls, want)
	}
}

func TestGetPullRequestDetailMapsExtendedMetadata(t *testing.T) {
	dir := prReadRepo(t, "https://github.com/octo/tree.git")
	client := NewClient(git.NewCommandRunner(""), prReadGHFunc(func(_ context.Context, _ string, _ ...string) (string, error) {
		return `{"data":{"repository":{"pullRequest":{
			"id":"PR_ext","number":7,"title":"Extended","url":"https://github.com/octo/tree/pull/7",
			"author":{"login":"octocat"},"state":"MERGED","createdAt":"2026-12-10T08:00:00Z",
			"updatedAt":"2026-12-11T09:00:00Z","mergedAt":"2026-12-11T09:00:00Z",
			"labels":{"nodes":[{"name":"bug","color":"d73a4a"},{"name":"ui","color":"0075ca"}]},
			"assignees":{"nodes":[{"login":"octocat"}]},
			"reviewRequests":{"nodes":[{"requestedReviewer":{"login":"pending-dev"}}]},
			"submittedReviews":{"nodes":[
				{"id":"r1","author":{"login":"approver"},"state":"APPROVED","submittedAt":"2026-12-10T10:00:00Z"},
				{"id":"r2","author":{"login":"approver"},"state":"COMMENTED","submittedAt":"2026-12-10T11:00:00Z"},
				{"id":"r3","author":{"login":"blocker"},"state":"CHANGES_REQUESTED","submittedAt":"2026-12-10T12:00:00Z"}
			]},
			"commits":{"nodes":[
				{"commit":{"oid":"1111111aaaa","abbreviatedOid":"1111111","messageHeadline":"first commit","committedDate":"2026-12-10T08:01:00Z","url":"https://github.com/octo/tree/commit/1111111","author":{"name":"Octo","user":{"login":"octocat"}}}},
				{"commit":{"oid":"2222222bbbb","abbreviatedOid":"2222222","messageHeadline":"second commit","committedDate":"2026-12-10T09:00:00Z","url":"https://github.com/octo/tree/commit/2222222","author":{"name":"Fallback Author"},
					"statusCheckRollup":{"state":"SUCCESS","contexts":{"nodes":[{"name":"ci","status":"COMPLETED","conclusion":"SUCCESS","detailsUrl":"https://ci.example/1"}]}}}}
			]}
		}}}}`, nil
	}))
	got, err := client.GetPullRequestDetail(context.Background(), dir, 7)
	if err != nil {
		t.Fatalf("GetPullRequestDetail() error = %v", err)
	}
	if got.CreatedAt != "2026-12-10T08:00:00Z" || got.MergedAt != "2026-12-11T09:00:00Z" {
		t.Fatalf("timestamps = (%q, %q)", got.CreatedAt, got.MergedAt)
	}
	wantLabels := []PRLabel{{Name: "bug", Color: "d73a4a"}, {Name: "ui", Color: "0075ca"}}
	if !slices.Equal(got.LabelItems, wantLabels) {
		t.Fatalf("LabelItems = %+v, want %+v", got.LabelItems, wantLabels)
	}
	if !slices.Equal(got.Assignees, []string{"octocat"}) {
		t.Fatalf("Assignees = %v", got.Assignees)
	}
	wantReviewers := []PRReviewerStatus{
		{Login: "pending-dev", State: "PENDING"},
		{Login: "approver", State: "APPROVED"},
		{Login: "blocker", State: "CHANGES_REQUESTED"},
	}
	if !slices.Equal(got.ReviewerStatuses, wantReviewers) {
		t.Fatalf("ReviewerStatuses = %+v, want %+v", got.ReviewerStatuses, wantReviewers)
	}
	if len(got.Commits) != 2 || got.Commits[0].Author != "octocat" || got.Commits[1].Author != "Fallback Author" {
		t.Fatalf("Commits = %+v", got.Commits)
	}
	if got.CheckStatus != "SUCCESS" || len(got.Checks) != 1 || got.Checks[0].DetailsURL != "https://ci.example/1" {
		t.Fatalf("Checks = (%q, %+v)", got.CheckStatus, got.Checks)
	}
}
