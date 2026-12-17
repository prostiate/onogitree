package git

import (
	"context"
	"testing"
	"time"
)

func TestCommandRunner_Version(t *testing.T) {
	runner := NewCommandRunner("git")
	ctx := context.Background()

	out, err := runner.Run(ctx, "", "--version")
	if err != nil {
		t.Fatalf("expected git version to succeed, got: %v", err)
	}
	if len(out) == 0 {
		t.Fatal("expected non-empty git version output")
	}
}

func TestCommandRunner_Timeout(t *testing.T) {
	runner := NewCommandRunner("git")
	// Very short timeout
	ctx, cancel := context.WithTimeout(context.Background(), 1*time.Millisecond)
	defer cancel()

	time.Sleep(2 * time.Millisecond)
	_, err := runner.Run(ctx, "", "version")
	if err == nil {
		t.Fatal("expected timeout error, got nil")
	}
}

func TestCommandRunner_RunQuietSkipsSuccessLogsAndRingBufferOrder(t *testing.T) {
	runner := NewCommandRunner("git")
	ctx := context.Background()

	if _, err := runner.RunQuiet(ctx, "", "--version"); err != nil {
		t.Fatalf("RunQuiet failed: %v", err)
	}
	if logs := runner.GetLogs(10); len(logs) != 0 {
		t.Fatalf("expected RunQuiet success to skip log buffer, got %d logs", len(logs))
	}

	if _, err := runner.Run(ctx, "", "--version"); err != nil {
		t.Fatalf("Run failed: %v", err)
	}
	if _, err := runner.Run(ctx, "", "version"); err != nil {
		t.Fatalf("Run failed: %v", err)
	}
	logs := runner.GetLogs(10)
	if len(logs) != 2 {
		t.Fatalf("got %d logs, want 2", len(logs))
	}
	if logs[0].Command != "git version" || logs[1].Command != "git --version" {
		t.Fatalf("unexpected log order: %+v", logs)
	}
}

func TestIsReadOnlyGitCommand(t *testing.T) {
	if !isReadOnlyGitCommand([]string{"status", "--porcelain=v2", "--branch"}) {
		t.Fatal("expected git status to be read-only")
	}
	if !isReadOnlyGitCommand([]string{"branch", "-a", "-vv"}) {
		t.Fatal("expected git branch -a -vv to be read-only")
	}
	if isReadOnlyGitCommand([]string{"branch", "feature/new"}) {
		t.Fatal("expected git branch create to be write-locked")
	}
	if !isReadOnlyGitCommand([]string{"worktree", "list", "--porcelain"}) {
		t.Fatal("expected git worktree list to be read-only")
	}
	if isReadOnlyGitCommand([]string{"worktree", "add", "/tmp/wt", "main"}) {
		t.Fatal("expected git worktree add to be write-locked")
	}
	if isReadOnlyGitCommand([]string{"commit", "-m", "msg"}) {
		t.Fatal("expected git commit to be write-locked")
	}
}
