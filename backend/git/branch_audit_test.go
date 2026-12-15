package git

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
)

func TestParseReflogCreationLine(t *testing.T) {
	line := "0000000000000000000000000000000000000000 abc1234567890abcdef1234567890abcdef12345 Dev <dev@example.com> 1700000000 +0700\tbranch: Created from origin/staging"
	unixTs, createdFrom := parseReflogCreationLine(line)
	if unixTs != 1700000000 {
		t.Fatalf("unixTs = %d, want 1700000000", unixTs)
	}
	if createdFrom != "origin/staging" {
		t.Fatalf("createdFrom = %q, want %q", createdFrom, "origin/staging")
	}
}

func TestAuditBranches_DetectsMergedMainAndStagingAndCreationInfo(t *testing.T) {
	repoDir := createTestGitRepo(t)
	defer os.RemoveAll(repoDir)

	runGit := func(args ...string) {
		t.Helper()
		cmd := exec.Command("git", append([]string{"-C", repoDir}, args...)...)
		if out, err := cmd.CombinedOutput(); err != nil {
			t.Fatalf("git %v failed: %v\n%s", args, err, string(out))
		}
	}

	// Create staging branch from main
	runGit("checkout", "-b", "staging")
	if err := os.WriteFile(filepath.Join(repoDir, "staging.txt"), []byte("staging\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	runGit("add", ".")
	runGit("commit", "-m", "staging commit")

	// Create feature-merged-staging from staging, commit, and merge into staging (NOT main)
	runGit("checkout", "-b", "feature/in-staging", "staging")
	if err := os.WriteFile(filepath.Join(repoDir, "feat1.txt"), []byte("feat1\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	runGit("add", ".")
	runGit("commit", "-m", "feat1")
	runGit("checkout", "staging")
	runGit("merge", "--no-ff", "feature/in-staging", "-m", "merge feat1 to staging")

	// Create feature-unmerged from staging, commit, leave unmerged
	runGit("checkout", "-b", "feature/unmerged", "staging")
	if err := os.WriteFile(filepath.Join(repoDir, "feat2.txt"), []byte("feat2\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	runGit("add", ".")
	runGit("commit", "-m", "feat2")

	// Create feature-merged-main from main, commit, merge into main
	runGit("checkout", "main")
	runGit("checkout", "-b", "feature/in-main", "main")
	if err := os.WriteFile(filepath.Join(repoDir, "feat3.txt"), []byte("feat3\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	runGit("add", ".")
	runGit("commit", "-m", "feat3")
	runGit("checkout", "main")
	runGit("merge", "--no-ff", "feature/in-main", "-m", "merge feat3 to main")

	runner := NewCommandRunner("git")
	res, err := AuditBranches(context.Background(), runner, repoDir)
	if err != nil {
		t.Fatalf("AuditBranches failed: %v", err)
	}
	if res.MainTarget != "main" {
		t.Fatalf("MainTarget = %q, want %q", res.MainTarget, "main")
	}
	if res.StagingTarget != "staging" {
		t.Fatalf("StagingTarget = %q, want %q", res.StagingTarget, "staging")
	}

	byName := make(map[string]BranchAuditEntry, len(res.Branches))
	for _, b := range res.Branches {
		byName[b.Name] = b
	}

	inStaging := byName["feature/in-staging"]
	if !inStaging.MergedIntoStaging || inStaging.MergedIntoMain {
		t.Fatalf("feature/in-staging = %+v, want MergedIntoStaging=true, MergedIntoMain=false", inStaging)
	}
	if inStaging.CreatedFrom != "staging" || inStaging.CreatedUnix == 0 {
		t.Fatalf("feature/in-staging creation info = from=%q unix=%d, want from=staging and non-zero unix", inStaging.CreatedFrom, inStaging.CreatedUnix)
	}

	inMain := byName["feature/in-main"]
	if !inMain.MergedIntoMain {
		t.Fatalf("feature/in-main = %+v, want MergedIntoMain=true", inMain)
	}

	unmerged := byName["feature/unmerged"]
	if unmerged.MergedIntoMain || unmerged.MergedIntoStaging {
		t.Fatalf("feature/unmerged = %+v, want both merged flags false", unmerged)
	}
}
