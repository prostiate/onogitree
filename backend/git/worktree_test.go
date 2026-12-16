package git

import (
	"context"
	"os"
	"path/filepath"
	"testing"
)

func TestParseWorktreeListPorcelain(t *testing.T) {
	raw := "" +
		"worktree /repos/app\n" +
		"HEAD 1111111111111111111111111111111111111111\n" +
		"branch refs/heads/main\n" +
		"\n" +
		"worktree /repos/app-feat\n" +
		"HEAD 2222222222222222222222222222222222222222\n" +
		"branch refs/heads/feat/payments\n" +
		"locked reason here\n" +
		"\n" +
		"worktree /repos/app-detached\n" +
		"HEAD 3333333333333333333333333333333333333333\n" +
		"detached\n" +
		"prunable gitdir file points to non-existent location\n"

	got := ParseWorktreeListPorcelain(raw)
	if len(got) != 3 {
		t.Fatalf("expected 3 worktrees, got %d: %+v", len(got), got)
	}
	if !got[0].IsMain || got[0].Path != "/repos/app" || got[0].Branch != "main" {
		t.Errorf("unexpected main worktree: %+v", got[0])
	}
	if got[1].IsMain || got[1].Branch != "feat/payments" || !got[1].IsLocked {
		t.Errorf("unexpected linked locked worktree: %+v", got[1])
	}
	if !got[2].IsDetached || !got[2].IsPrunable || got[2].Branch != "" {
		t.Errorf("unexpected detached prunable worktree: %+v", got[2])
	}
}

func TestListWorktreesRealRepo(t *testing.T) {
	runner := NewCommandRunner("")
	svc := NewBranchService(runner, NewPorcelainParser())
	ctx := context.Background()

	root := t.TempDir()
	mainDir := filepath.Join(root, "main-repo")
	if err := os.MkdirAll(mainDir, 0o755); err != nil {
		t.Fatal(err)
	}
	runGitCmd := func(dir string, args ...string) {
		t.Helper()
		if _, err := runner.Run(ctx, dir, args...); err != nil {
			t.Fatalf("git %v failed: %v", args, err)
		}
	}
	runGitCmd(mainDir, "init", "-b", "main")
	runGitCmd(mainDir, "config", "user.email", "test@example.com")
	runGitCmd(mainDir, "config", "user.name", "Test")
	if err := os.WriteFile(filepath.Join(mainDir, "README.md"), []byte("hi\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	runGitCmd(mainDir, "add", ".")
	runGitCmd(mainDir, "commit", "-m", "init")

	linkedDir := filepath.Join(root, "linked-wt")
	runGitCmd(mainDir, "worktree", "add", "-b", "feat/wt", linkedDir)

	wts, err := svc.ListWorktrees(ctx, mainDir)
	if err != nil {
		t.Fatalf("ListWorktrees() error = %v", err)
	}
	if len(wts) != 2 {
		t.Fatalf("expected 2 worktrees, got %d: %+v", len(wts), wts)
	}
	if !wts[0].IsMain || wts[0].Branch != "main" {
		t.Errorf("expected first worktree to be main, got %+v", wts[0])
	}
	if wts[1].IsMain || wts[1].Branch != "feat/wt" {
		t.Errorf("expected second worktree to be feat/wt, got %+v", wts[1])
	}
}
