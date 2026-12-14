package github

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"onogitree/backend/git"
)

type prActionGitFunc func(context.Context, string, ...string) (string, error)

func (run prActionGitFunc) Run(ctx context.Context, dir string, args ...string) (string, error) {
	return run(ctx, dir, args...)
}

func (run prActionGitFunc) RunBatch(ctx context.Context, dir string, args ...string) (string, error) {
	return run(ctx, dir, args...)
}

func expectActionMutation(t *testing.T, operation, payload string, fields ...string) *Client {
	t.Helper()
	calls := 0
	t.Cleanup(func() {
		if calls != 1 {
			t.Errorf("expected one %s mutation, got %d calls", operation, calls)
		}
	})
	return NewClient(nil, prReadGHFunc(func(ctx context.Context, dir string, args ...string) (string, error) {
		calls++
		if _, ok := ctx.Deadline(); !ok {
			t.Error("gh action has no deadline")
		}
		if len(args) < 6 || !slices.Equal(args[:5], []string{"api", "graphql", "--hostname", "github.com", "-f"}) ||
			!strings.Contains(args[5], "{ "+operation+"(") {
			t.Fatalf("wrong mutation command: %q", args)
		}
		if !slices.Equal(args[6:], fields) {
			t.Fatalf("mutation fields = %q, want %q", args[6:], fields)
		}
		return `{"data":{"` + operation + `":` + payload + `}}`, nil
	}))
}

func TestSetFileViewed(t *testing.T) {
	for _, tc := range []struct {
		operation string
		viewed    bool
	}{{"markFileAsViewed", true}, {"unmarkFileAsViewed", false}} {
		t.Run(tc.operation, func(t *testing.T) {
			client := expectActionMutation(t, tc.operation, `{"pullRequest":{"id":"PR_1"}}`,
				"-f", "pr=PR_1", "-f", "path=@a b.go")
			if err := client.SetFileViewed(context.Background(), "PR_1", "@a b.go", tc.viewed); err != nil {
				t.Fatal(err)
			}
		})
	}
}

func TestSetReviewThreadResolved(t *testing.T) {
	for _, tc := range []struct {
		operation string
		resolved  bool
	}{{"resolveReviewThread", true}, {"unresolveReviewThread", false}} {
		t.Run(tc.operation, func(t *testing.T) {
			client := expectActionMutation(t, tc.operation, `{"thread":{"id":"PRT_1"}}`, "-f", "thread=PRT_1")
			if err := client.SetReviewThreadResolved(context.Background(), "PRT_1", tc.resolved); err != nil {
				t.Fatal(err)
			}
		})
	}
}

func TestSubmitReview(t *testing.T) {
	for _, tc := range []struct {
		operation, pendingID, idField string
		event                         ReviewEvent
	}{
		{"submitPullRequestReview", "PRR_1", "id=PRR_1", ReviewEventRequestChanges},
		{"addPullRequestReview", "", "id=PR_1", ReviewEventApprove},
	} {
		t.Run(tc.operation, func(t *testing.T) {
			client := expectActionMutation(t, tc.operation, `{"pullRequestReview":{"id":"PRR_1"}}`,
				"-f", tc.idField, "-f", "event="+string(tc.event), "-f", "body=Review\ntext")
			if err := client.SubmitReview(context.Background(), "PR_1", tc.pendingID, tc.event, "Review\ntext"); err != nil {
				t.Fatal(err)
			}
		})
	}
}

func TestStartPendingReview(t *testing.T) {
	client := expectActionMutation(t, "addPullRequestReview", `{"pullRequestReview":{"id":"PRR_1"}}`, "-f", "pr=PR_1")
	id, err := client.StartPendingReview(context.Background(), "PR_1")
	if err != nil || id != "PRR_1" {
		t.Fatalf("StartPendingReview = %q, %v", id, err)
	}
}

func TestDeletePendingComment(t *testing.T) {
	client := expectActionMutation(t, "deletePullRequestReviewComment", `{"pullRequestReviewComment":{"id":"PRRC_1"}}`,
		"-f", "comment=PRRC_1")
	if err := client.DeletePendingComment(context.Background(), "PRRC_1"); err != nil {
		t.Fatal(err)
	}
}

func TestAddInlineReviewComment(t *testing.T) {
	comment := `{"id":"PRRC_1","author":{"login":"octocat"},"body":"@literal","url":"https://github.com/example/project/pull/7#discussion_r1","createdAt":"2026-12-14T00:00:00Z"}`
	for _, tc := range []struct {
		name, operation, pendingID, threadID, payload string
		fields                                        []string
	}{
		{"single", "addPullRequestReview", "", "", `{"pullRequestReview":{"comments":{"nodes":[` + comment + `]}}}`,
			[]string{"-f", "pr=PR_1", "-f", "body=@literal", "-f", "path=src/a.go", "-F", "line=12", "-f", "side=RIGHT"}},
		{"draft", "addPullRequestReviewThread", "PRR_1", "", `{"thread":{"comments":{"nodes":[` + comment + `]}}}`,
			[]string{"-f", "review=PRR_1", "-f", "body=@literal", "-f", "path=src/a.go", "-F", "line=12", "-f", "side=RIGHT"}},
		{"reply", "addPullRequestReviewThreadReply", "", "PRT_1", `{"comment":` + comment + `}`,
			[]string{"-f", "thread=PRT_1", "-f", "body=@literal"}},
		{"draft reply", "addPullRequestReviewThreadReply", "PRR_1", "PRT_1", `{"comment":` + comment + `}`,
			[]string{"-f", "thread=PRT_1", "-f", "body=@literal", "-f", "review=PRR_1"}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			client := expectActionMutation(t, tc.operation, tc.payload, tc.fields...)
			got, err := client.AddInlineReviewComment(context.Background(), InlineCommentInput{
				PRNodeID: "PR_1", PendingReviewID: tc.pendingID, ThreadNodeID: tc.threadID,
				Body: "@literal", Path: "src/a.go", Line: 12, Side: "RIGHT",
			})
			if err != nil || got == nil || got.NodeID != "PRRC_1" || got.Author != "octocat" || got.Body != "@literal" || got.URL == "" || got.CreatedAt == "" {
				t.Fatalf("AddInlineReviewComment = %+v, %v", got, err)
			}
		})
	}
}

func TestPRActionsRejectGraphQLErrors(t *testing.T) {
	client := NewClient(nil, prReadGHFunc(func(context.Context, string, ...string) (string, error) {
		return `{"data":{"markFileAsViewed":null},"errors":[{"message":"private value"}]}`, nil
	}))
	if err := client.SetFileViewed(context.Background(), "PR_1", "a.go", true); err == nil || strings.Contains(err.Error(), "private value") {
		t.Fatalf("expected a safe GraphQL error, got %v", err)
	}
}

func TestPRRepoActionCommands(t *testing.T) {
	for _, tc := range []struct {
		name string
		run  func(*Client) error
		args []string
	}{
		{"issue comment", func(c *Client) error { return c.AddIssueComment(context.Background(), "/repo", 7, "--flag\ntext") },
			[]string{"pr", "comment", "7", "--repo", "github.com/example/project", "--body=--flag\ntext"}},
		{"squash and delete branch", func(c *Client) error { return c.MergePR(context.Background(), "/repo", 7, MergeMethodSquash, true) },
			[]string{"pr", "merge", "7", "--repo", "github.com/example/project", "--squash", "--delete-branch"}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			gitRunner := prActionGitFunc(func(ctx context.Context, dir string, args ...string) (string, error) {
				if dir != "/repo" || !slices.Equal(args, []string{"remote", "get-url", "origin"}) {
					t.Fatalf("unexpected git command: %q %q", dir, args)
				}
				return "https://github.com/example/project.git", nil
			})
			called := false
			client := NewClient(gitRunner, prReadGHFunc(func(ctx context.Context, dir string, args ...string) (string, error) {
				called = true
				if _, ok := ctx.Deadline(); !ok {
					t.Error("gh action has no deadline")
				}
				if dir != "/repo" || !slices.Equal(args, tc.args) {
					t.Fatalf("gh got %q %q, want /repo %q", dir, args, tc.args)
				}
				return "", nil
			}))
			if err := tc.run(client); err != nil || !called {
				t.Fatalf("action returned %v, gh called: %t", err, called)
			}
		})
	}
}

func TestCheckoutPRLocallyChecksStatusBeforeGH(t *testing.T) {
	statusError := errors.New("status failed")
	for _, tc := range []struct {
		name, status, wantError string
		statusError             error
	}{
		{name: "dirty", status: " M tracked.go\n?? new.go", wantError: "working tree has uncommitted changes"},
		{name: "status failed", statusError: statusError, wantError: "check working tree"},
		{name: "clean"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var checked, checkout bool
			gitRunner := prActionGitFunc(func(ctx context.Context, dir string, args ...string) (string, error) {
				if dir != "/repo" {
					t.Fatalf("unexpected git directory: %q", dir)
				}
				if slices.Equal(args, []string{"status", "--porcelain", "--untracked-files=all", "--ignore-submodules=none"}) {
					checked = true
					return tc.status, tc.statusError
				}
				if checked && tc.wantError == "" && slices.Equal(args, []string{"remote", "get-url", "origin"}) {
					return "git@github.com:example/project.git", nil
				}
				t.Fatalf("unexpected git command: %q", args)
				return "", nil
			})
			client := NewClient(gitRunner, prReadGHFunc(func(ctx context.Context, dir string, args ...string) (string, error) {
				checkout = true
				if !checked || tc.wantError != "" {
					t.Fatal("gh ran before a successful clean status check")
				}
				if dir != "/repo" || !slices.Equal(args, []string{"pr", "checkout", "https://github.com/example/project/pull/7"}) {
					t.Fatalf("unexpected checkout command: %q %q", dir, args)
				}
				return "", nil
			}))
			err := client.CheckoutPRLocally(context.Background(), "/repo", 7)
			if tc.wantError != "" {
				if err == nil || !strings.Contains(err.Error(), tc.wantError) || checkout || !checked {
					t.Fatalf("checkout error = %v, status checked: %t, gh called: %t", err, checked, checkout)
				}
			} else if err != nil || !checkout {
				t.Fatalf("checkout error = %v, gh called: %t", err, checkout)
			}
		})
	}
}

func TestCheckoutPRLocallyRejectsUntrackedFilesHiddenByGitConfig(t *testing.T) {
	dir := prReadRepo(t, "https://github.com/example/project.git")
	runner := git.NewCommandRunner("")
	runGit(t, runner, dir, "config", "status.showUntrackedFiles", "no")
	if err := os.WriteFile(filepath.Join(dir, "untracked.go"), []byte("package example"), 0600); err != nil {
		t.Fatal(err)
	}
	client := NewClient(runner, prReadGHFunc(func(context.Context, string, ...string) (string, error) {
		t.Fatal("gh ran with an untracked file in the working tree")
		return "", nil
	}))
	err := client.CheckoutPRLocally(context.Background(), dir, 7)
	if err == nil || !strings.Contains(err.Error(), "uncommitted changes") {
		t.Fatalf("expected a dirty working tree error, got %v", err)
	}
}
