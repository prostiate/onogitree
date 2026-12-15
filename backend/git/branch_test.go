package git

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

func createTestGitRepo(t *testing.T) string {
	tempDir, err := os.MkdirTemp("", "onogitree-branch-test-*")
	if err != nil {
		t.Fatalf("failed to create temp dir: %v", err)
	}

	cmd := exec.Command("git", "init", "-b", "main")
	cmd.Dir = tempDir
	if err := cmd.Run(); err != nil {
		t.Fatalf("failed to git init: %v", err)
	}

	_ = exec.Command("git", "-C", tempDir, "config", "user.name", "Test User").Run()
	_ = exec.Command("git", "-C", tempDir, "config", "user.email", "test@example.com").Run()

	// Initial commit
	testFile := filepath.Join(tempDir, "README.md")
	_ = os.WriteFile(testFile, []byte("# Test Repo\n"), 0644)
	_ = exec.Command("git", "-C", tempDir, "add", ".").Run()
	_ = exec.Command("git", "-C", tempDir, "commit", "-m", "Initial commit").Run()

	return tempDir
}

func TestBranchService_Lifecycle(t *testing.T) {
	repoDir := createTestGitRepo(t)
	defer os.RemoveAll(repoDir)

	runner := NewCommandRunner("git")
	parser := NewPorcelainParser()
	svc := NewBranchService(runner, parser)
	ctx := context.Background()

	// 1. List branches
	branches, err := svc.ListBranches(ctx, repoDir)
	if err != nil {
		t.Fatalf("failed to list branches: %v", err)
	}
	if len(branches) == 0 {
		t.Fatal("expected at least 1 branch")
	}

	// 2. Create new branch
	if err := svc.CreateBranch(ctx, repoDir, "feature/test-branch", "main", true); err != nil {
		t.Fatalf("failed to create branch: %v", err)
	}

	// 3. Stage and commit new file
	newFile := filepath.Join(repoDir, "test.txt")
	_ = os.WriteFile(newFile, []byte("hello world"), 0644)

	if err := svc.StageFiles(ctx, repoDir, "test.txt"); err != nil {
		t.Fatalf("failed to stage file: %v", err)
	}

	if err := svc.Commit(ctx, repoDir, "feat: add test file", false); err != nil {
		t.Fatalf("failed to commit: %v", err)
	}

	// 4. Switch back to main
	if err := svc.Checkout(ctx, repoDir, "main"); err != nil {
		t.Fatalf("failed to checkout main: %v", err)
	}
}

func TestGetFileDiffDistinguishesCleanAndUntrackedFiles(t *testing.T) {
	repoDir := createTestGitRepo(t)
	defer os.RemoveAll(repoDir)
	svc := NewBranchService(NewCommandRunner("git"), NewPorcelainParser())
	ctx := context.Background()

	if err := os.WriteFile(filepath.Join(repoDir, "new.txt"), []byte("new file\n"), 0644); err != nil {
		t.Fatal(err)
	}

	t.Run("clean tracked file", func(t *testing.T) {
		diff, err := svc.GetFileDiff(ctx, repoDir, "README.md", false)
		if err != nil || diff != "" {
			t.Fatalf("GetFileDiff() = %q, %v; want an empty diff", diff, err)
		}
	})
	t.Run("untracked file", func(t *testing.T) {
		diff, err := svc.GetFileDiff(ctx, repoDir, "new.txt", false)
		if err != nil || !strings.Contains(diff, "+new file") {
			t.Fatalf("GetFileDiff() = %q, %v; want the added file contents", diff, err)
		}
	})
	t.Run("all working tree changes includes untracked files", func(t *testing.T) {
		diff, err := svc.GetFileDiff(ctx, repoDir, "__ALL__", false)
		if err != nil || !strings.Contains(diff, "+new file") {
			t.Fatalf("GetFileDiff(__ALL__) = %q, %v; want untracked file contents included", diff, err)
		}
	})
}

type recordingBranchRunner struct {
	calls [][]string
}

func (r *recordingBranchRunner) Run(_ context.Context, _ string, args ...string) (string, error) {
	r.calls = append(r.calls, append([]string(nil), args...))
	return "", nil
}

func (r *recordingBranchRunner) RunBatch(ctx context.Context, repoPath string, args ...string) (string, error) {
	return r.Run(ctx, repoPath, args...)
}

func TestDiscardFiles_BatchesGitInvocations(t *testing.T) {
	runner := &recordingBranchRunner{}
	svc := NewBranchService(runner, NewPorcelainParser())

	files := []string{"a.txt", "b.txt", "c.txt", "d.txt", "e.txt"}
	if err := svc.DiscardFiles(context.Background(), "/tmp/repo", files...); err != nil {
		t.Fatalf("DiscardFiles failed: %v", err)
	}
	if len(runner.calls) != 2 {
		t.Fatalf("expected 2 batched git calls (restore + clean), got %d: %v", len(runner.calls), runner.calls)
	}
}

func TestChunkFilePaths_RespectsWindowsArgByteBudget(t *testing.T) {
	longPath := strings.Repeat("dir/", 25) + "file.txt" // ~108 bytes
	files := make([]string, 100)
	for i := range files {
		files[i] = longPath
	}
	chunks := chunkFilePaths(files, 100, 1000)
	if len(chunks) < 10 {
		t.Fatalf("expected >= 10 chunks under 1000-byte budget, got %d", len(chunks))
	}
}
