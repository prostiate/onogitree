package github

import (
	"context"
	"errors"
	"slices"
	"strings"
	"testing"

	"onogitree/backend/git"
)

func TestIsMissingLocalCommitError(t *testing.T) {
	if IsMissingLocalCommitError(nil) {
		t.Fatal("nil error should not match")
	}
	for _, msg := range []string{
		"fatal: bad object 1111111",
		"fatal: ambiguous argument 'abc1234': unknown revision",
		"fatal: not a valid object name abc1234",
	} {
		if !IsMissingLocalCommitError(errors.New(msg)) {
			t.Errorf("expected true for %q", msg)
		}
	}
	if IsMissingLocalCommitError(errors.New("permission denied")) {
		t.Error("unrelated error should not match")
	}
}

func TestGetCommitDetailsFallback(t *testing.T) {
	dir := prReadRepo(t, "https://github.com/octo/tree.git")
	client := NewClient(git.NewCommandRunner(""), prReadGHFunc(func(_ context.Context, _ string, args ...string) (string, error) {
		if !slices.Contains(args, "repos/octo/tree/commits/deadbeef1234") {
			return "", errors.New("unexpected endpoint")
		}
		return `{
			"sha":"deadbeef1234567890",
			"commit":{"message":"feat: demo\n\nLonger body","author":{"name":"Octo","email":"octo@example.com","date":"2026-12-20T10:00:00Z"}},
			"parents":[{"sha":"0000001"}],
			"stats":{"additions":5,"deletions":2},
			"files":[
				{"filename":"a.go","status":"added","additions":4,"deletions":0},
				{"filename":"b.go","status":"removed","additions":0,"deletions":2}
			]
		}`, nil
	}))

	detail, err := client.GetCommitDetails(context.Background(), dir, "deadbeef1234")
	if err != nil {
		t.Fatalf("GetCommitDetails() error = %v", err)
	}
	if detail.ShortHash != "deadbee" || detail.Subject != "feat: demo" || detail.Body != "Longer body" {
		t.Fatalf("unexpected detail: %+v", detail)
	}
	if len(detail.Files) != 2 || detail.Files[0].Status != "A" || detail.Files[1].Status != "D" {
		t.Fatalf("unexpected files: %+v", detail.Files)
	}
}

func TestGetCommitFileDiffFiltersSingleFile(t *testing.T) {
	dir := prReadRepo(t, "https://github.com/octo/tree.git")
	full := strings.Join([]string{
		"diff --git a/a.go b/a.go",
		"--- a/a.go",
		"+++ b/a.go",
		"@@ -1 +1 @@",
		"-oldA",
		"+newA",
		"diff --git a/b.go b/b.go",
		"--- a/b.go",
		"+++ b/b.go",
		"@@ -1 +1 @@",
		"-oldB",
		"+newB",
	}, "\n")
	client := NewClient(git.NewCommandRunner(""), prReadGHFunc(func(_ context.Context, _ string, args ...string) (string, error) {
		if !slices.Contains(args, "Accept: application/vnd.github.v3.diff") {
			return "", errors.New("missing diff header")
		}
		return full, nil
	}))

	allDiff, err := client.GetCommitFileDiff(context.Background(), dir, "deadbeef", "__ALL__")
	if err != nil || allDiff != full {
		t.Fatalf("GetCommitFileDiff(__ALL__) = (%q, %v)", allDiff, err)
	}
	single, err := client.GetCommitFileDiff(context.Background(), dir, "deadbeef", "b.go")
	if err != nil || !strings.Contains(single, "+newB") || strings.Contains(single, "+newA") {
		t.Fatalf("GetCommitFileDiff(b.go) = (%q, %v)", single, err)
	}
	if _, err := client.GetCommitFileDiff(context.Background(), dir, "../bad", "__ALL__"); err == nil {
		t.Fatal("expected invalid SHA error")
	}
}
