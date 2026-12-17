package git

import (
	"context"
	"os"
	"path/filepath"
	"strings"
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

type recordingWorktreeRunner struct {
	calls     [][]string
	batch     []bool
	output    string
	deadlines []bool
}

func (r *recordingWorktreeRunner) record(ctx context.Context, isBatch bool, args []string) (string, error) {
	r.calls = append(r.calls, append([]string(nil), args...))
	r.batch = append(r.batch, isBatch)
	_, hasDeadline := ctx.Deadline()
	r.deadlines = append(r.deadlines, hasDeadline)
	return r.output, nil
}

func (r *recordingWorktreeRunner) Run(ctx context.Context, _ string, args ...string) (string, error) {
	return r.record(ctx, false, args)
}

func (r *recordingWorktreeRunner) RunBatch(ctx context.Context, _ string, args ...string) (string, error) {
	return r.record(ctx, true, args)
}

func TestWorktreeLifecycleArgs(t *testing.T) {
	tests := []struct {
		name string
		call func(*BranchService) error
		want []string
	}{
		{
			name: "create new branch without base",
			call: func(s *BranchService) error {
				return s.CreateWorktree(context.Background(), "/repo", "/wt/feat", "feat/x", "", true)
			},
			want: []string{"worktree", "add", "-b", "feat/x", "/wt/feat"},
		},
		{
			name: "create new branch from base ref",
			call: func(s *BranchService) error {
				return s.CreateWorktree(context.Background(), "/repo", "/wt/feat", "feat/x", "origin/main", true)
			},
			want: []string{"worktree", "add", "-b", "feat/x", "/wt/feat", "origin/main"},
		},
		{
			name: "checkout existing branch ignores base ref",
			call: func(s *BranchService) error {
				return s.CreateWorktree(context.Background(), "/repo", "/wt/feat", "feat/x", "origin/main", false)
			},
			want: []string{"worktree", "add", "/wt/feat", "feat/x"},
		},
		{
			name: "remove",
			call: func(s *BranchService) error {
				return s.RemoveWorktree(context.Background(), "/repo", "/wt/feat", false)
			},
			want: []string{"worktree", "remove", "/wt/feat"},
		},
		{
			name: "force remove",
			call: func(s *BranchService) error {
				return s.RemoveWorktree(context.Background(), "/repo", "/wt/feat", true)
			},
			want: []string{"worktree", "remove", "--force", "/wt/feat"},
		},
		{
			name: "prune",
			call: func(s *BranchService) error { return s.PruneWorktrees(context.Background(), "/repo") },
			want: []string{"worktree", "prune"},
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			runner := &recordingWorktreeRunner{}
			if err := tt.call(NewBranchService(runner, NewPorcelainParser())); err != nil {
				t.Fatalf("unexpected error: %v", err)
			}
			if len(runner.calls) != 1 {
				t.Fatalf("expected 1 git call, got %d: %v", len(runner.calls), runner.calls)
			}
			if got := strings.Join(runner.calls[0], " "); got != strings.Join(tt.want, " ") {
				t.Errorf("args = %q, want %q", got, strings.Join(tt.want, " "))
			}
			if !runner.batch[0] || !runner.deadlines[0] {
				t.Errorf("expected non-interactive batch call with bounded deadline")
			}
		})
	}
}

func TestWorktreeLifecycleValidation(t *testing.T) {
	tests := []struct {
		name string
		call func(*BranchService) error
	}{
		{"create empty path", func(s *BranchService) error {
			return s.CreateWorktree(context.Background(), "/repo", " ", "feat/x", "", true)
		}},
		{"create empty branch", func(s *BranchService) error {
			return s.CreateWorktree(context.Background(), "/repo", "/wt", "", "", false)
		}},
		{"create option-like path", func(s *BranchService) error {
			return s.CreateWorktree(context.Background(), "/repo", "--detach", "feat/x", "", true)
		}},
		{"create option-like branch", func(s *BranchService) error {
			return s.CreateWorktree(context.Background(), "/repo", "/wt", "-f", "", false)
		}},
		{"create option-like base", func(s *BranchService) error {
			return s.CreateWorktree(context.Background(), "/repo", "/wt", "feat/x", "--orphan", true)
		}},
		{"remove empty path", func(s *BranchService) error {
			return s.RemoveWorktree(context.Background(), "/repo", "", true)
		}},
		{"remove option-like path", func(s *BranchService) error {
			return s.RemoveWorktree(context.Background(), "/repo", "--force", false)
		}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			runner := &recordingWorktreeRunner{}
			if err := tt.call(NewBranchService(runner, NewPorcelainParser())); err == nil {
				t.Fatal("expected validation error, got nil")
			}
			if len(runner.calls) != 0 {
				t.Fatalf("expected no git calls on invalid input, got %v", runner.calls)
			}
		})
	}
}

func TestListLinkedWorktreesIfPresent_SkipsGitWithoutWorktreesDir(t *testing.T) {
	repo := t.TempDir()
	if err := os.MkdirAll(filepath.Join(repo, ".git"), 0o755); err != nil {
		t.Fatal(err)
	}
	runner := &recordingWorktreeRunner{}
	if got := ListLinkedWorktreesIfPresent(context.Background(), runner, repo); got != nil {
		t.Fatalf("expected nil, got %+v", got)
	}

	// An empty .git/worktrees directory is also treated as "no linked worktrees".
	if err := os.MkdirAll(filepath.Join(repo, ".git", "worktrees"), 0o755); err != nil {
		t.Fatal(err)
	}
	if got := ListLinkedWorktreesIfPresent(context.Background(), runner, repo); got != nil {
		t.Fatalf("expected nil for empty worktrees dir, got %+v", got)
	}
	if len(runner.calls) != 0 {
		t.Fatalf("expected zero git calls, got %v", runner.calls)
	}
}

func TestListLinkedWorktreesIfPresent_ReturnsOnlyLinked(t *testing.T) {
	repo := t.TempDir()
	if err := os.MkdirAll(filepath.Join(repo, ".git", "worktrees", "feat"), 0o755); err != nil {
		t.Fatal(err)
	}
	runner := &recordingWorktreeRunner{output: "" +
		"worktree /repos/app\nHEAD 1111\nbranch refs/heads/main\n\n" +
		"worktree /repos/app-feat\nHEAD 2222\nbranch refs/heads/feat/x\n"}

	got := ListLinkedWorktreesIfPresent(context.Background(), runner, repo)
	if len(got) != 1 || got[0].Path != "/repos/app-feat" || got[0].Branch != "feat/x" || got[0].IsMain {
		t.Fatalf("expected only linked worktree, got %+v", got)
	}
	if len(runner.calls) != 1 || strings.Join(runner.calls[0], " ") != "worktree list --porcelain" {
		t.Fatalf("unexpected git calls: %v", runner.calls)
	}
}

func TestWorktreeLifecycleRealRepo(t *testing.T) {
	runner := NewCommandRunner("")
	parser := NewPorcelainParser()
	svc := NewBranchService(runner, parser)
	ctx := context.Background()

	mainDir := createTestGitRepo(t)
	t.Cleanup(func() { _ = os.RemoveAll(mainDir) })

	status, err := GetRepoStatus(ctx, runner, parser, mainDir, true)
	if err != nil {
		t.Fatalf("GetRepoStatus() error = %v", err)
	}
	if status.Worktrees != nil {
		t.Fatalf("expected no worktrees before create, got %+v", status.Worktrees)
	}

	linkedDir := filepath.Join(t.TempDir(), "linked-wt")
	if err := svc.CreateWorktree(ctx, mainDir, linkedDir, "feat/wt", "main", true); err != nil {
		t.Fatalf("CreateWorktree() error = %v", err)
	}

	status, err = GetRepoStatus(ctx, runner, parser, mainDir, true)
	if err != nil {
		t.Fatalf("GetRepoStatus() error = %v", err)
	}
	if len(status.Worktrees) != 1 || status.Worktrees[0].Branch != "feat/wt" {
		t.Fatalf("expected one linked worktree on feat/wt, got %+v", status.Worktrees)
	}

	if err := os.WriteFile(filepath.Join(linkedDir, "dirty.txt"), []byte("x\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := svc.RemoveWorktree(ctx, mainDir, linkedDir, false); err == nil {
		t.Fatal("expected non-force remove of dirty worktree to fail")
	}
	if err := svc.RemoveWorktree(ctx, mainDir, linkedDir, true); err != nil {
		t.Fatalf("RemoveWorktree(force) error = %v", err)
	}
	if err := svc.PruneWorktrees(ctx, mainDir); err != nil {
		t.Fatalf("PruneWorktrees() error = %v", err)
	}

	status, err = GetRepoStatus(ctx, runner, parser, mainDir, true)
	if err != nil {
		t.Fatalf("GetRepoStatus() error = %v", err)
	}
	if status.Worktrees != nil {
		t.Fatalf("expected no worktrees after remove, got %+v", status.Worktrees)
	}
}
