package git

import (
	"context"
	"reflect"
	"testing"
)

func TestCommitGraphActions_Commands(t *testing.T) {
	t.Run("CompareCommitsDiff", func(t *testing.T) {
		runner := &repoActionMockRunner{out: "diff --git a/a.go b/a.go\n"}
		out, err := CompareCommitsDiff(context.Background(), runner, "/tmp/repo", "aaa111", "bbb222")
		if err != nil || out == "" {
			t.Fatalf("CompareCommitsDiff = %q, %v", out, err)
		}
		want := [][]string{{"diff", "aaa111..bbb222"}}
		if !reflect.DeepEqual(runner.calls, want) {
			t.Fatalf("calls = %v, want %v", runner.calls, want)
		}
	})

	t.Run("CompareCommitsFiles", func(t *testing.T) {
		runner := &repoActionMockRunner{out: "5\t2\tsrc/app.ts\n10\t0\tsrc/new.ts\n0\t4\tsrc/old.ts\n"}
		files, err := CompareCommitsFiles(context.Background(), runner, "/tmp/repo", "aaa111", "bbb222")
		if err != nil || len(files) != 3 {
			t.Fatalf("CompareCommitsFiles = %+v, %v", files, err)
		}
		if files[0].Status != "modified" || files[1].Status != "added" || files[2].Status != "deleted" {
			t.Fatalf("unexpected statuses: %+v", files)
		}
	})

	t.Run("CheckoutCommit", func(t *testing.T) {
		runner := &repoActionMockRunner{}
		if err := CheckoutCommit(context.Background(), runner, "/tmp/repo", "abc123"); err != nil {
			t.Fatal(err)
		}
		if !reflect.DeepEqual(runner.calls, [][]string{{"checkout", "abc123"}}) {
			t.Fatalf("calls = %v", runner.calls)
		}
	})

	t.Run("CherryPickCommit", func(t *testing.T) {
		runner := &repoActionMockRunner{}
		if err := CherryPickCommit(context.Background(), runner, "/tmp/repo", "abc123"); err != nil {
			t.Fatal(err)
		}
		if !reflect.DeepEqual(runner.calls, [][]string{{"cherry-pick", "abc123"}}) {
			t.Fatalf("calls = %v", runner.calls)
		}
	})

	t.Run("RevertCommit", func(t *testing.T) {
		runner := &repoActionMockRunner{}
		if err := RevertCommit(context.Background(), runner, "/tmp/repo", "abc123"); err != nil {
			t.Fatal(err)
		}
		if !reflect.DeepEqual(runner.calls, [][]string{{"revert", "--no-edit", "abc123"}}) {
			t.Fatalf("calls = %v", runner.calls)
		}
	})

	t.Run("ResetToCommit validates mode", func(t *testing.T) {
		runner := &repoActionMockRunner{}
		if err := ResetToCommit(context.Background(), runner, "/tmp/repo", "abc123", "invalid"); err == nil {
			t.Fatal("expected error for invalid reset mode")
		}
		if err := ResetToCommit(context.Background(), runner, "/tmp/repo", "abc123", "hard"); err != nil {
			t.Fatal(err)
		}
		if !reflect.DeepEqual(runner.calls, [][]string{{"reset", "--hard", "abc123"}}) {
			t.Fatalf("calls = %v", runner.calls)
		}
	})
}
