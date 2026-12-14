package git

import (
	"context"
	"errors"
	"fmt"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

type historyRunner func(context.Context, string, ...string) (string, error)

func (r historyRunner) Run(ctx context.Context, path string, args ...string) (string, error) {
	return r(ctx, path, args...)
}

func (r historyRunner) RunBatch(ctx context.Context, path string, args ...string) (string, error) {
	return r(ctx, path, args...)
}

func historyRecord(hash string, timestamp int64) string {
	return historyRecordWithSource(hash, timestamp, "")
}

func historyRecordWithSource(hash string, timestamp int64, sourceRef string) string {
	return strings.Join([]string{
		hash, hash[:7], "Author", "author@example.test", "2024-01-01T00:00:00+00:00",
		"yesterday", "Fix parser | preserve tabs\there", "HEAD -> main", "parent-a parent-b",
		strconv.FormatInt(timestamp, 10), sourceRef, "",
	}, "\x00")
}

func TestGetMultiRepoHistoryMergesThreeRepos(t *testing.T) {
	alpha := filepath.Join("workspace", "alpha")
	beta := filepath.Join("workspace", "beta")
	gamma := filepath.Join("workspace", "gamma")
	output := map[string]string{
		alpha: historyRecord("alpha-new", 1700000400) + historyRecord("alpha-old", 1700000100),
		beta:  historyRecord("beta-new", 1700000300),
		gamma: historyRecord("gamma-new", 1700000200),
	}
	runner := historyRunner(func(_ context.Context, path string, _ ...string) (string, error) {
		return output[path], nil
	})

	result, err := GetMultiRepoHistory(t.Context(), runner, []string{beta, gamma, alpha}, 2, false)
	if err != nil {
		t.Fatal(err)
	}
	want := []struct {
		hash, path, name string
		timestamp        int64
	}{
		{"alpha-new", alpha, "alpha", 1700000400},
		{"beta-new", beta, "beta", 1700000300},
		{"gamma-new", gamma, "gamma", 1700000200},
		{"alpha-old", alpha, "alpha", 1700000100},
	}
	if len(result.Commits) != len(want) || len(result.Errors) != 0 {
		t.Fatalf("unexpected result: %+v", result)
	}
	for i, commit := range result.Commits {
		expected := want[i]
		if commit.Hash != expected.hash || commit.RepoPath != expected.path ||
			commit.RepoName != expected.name || commit.TimestampUnix != expected.timestamp {
			t.Errorf("commit %d = %+v, want %+v", i, commit, expected)
		}
	}
	commit := result.Commits[0]
	if commit.ShortHash != "alpha-n" || commit.AuthorName != "Author" || commit.AuthorEmail != "author@example.test" ||
		commit.Date != "2024-01-01T00:00:00+00:00" || commit.RelativeDate != "yesterday" || commit.Refs != "HEAD -> main" ||
		commit.Subject != "Fix parser | preserve tabs\there" || !slices.Equal(commit.Parents, []string{"parent-a", "parent-b"}) {
		t.Errorf("commit metadata = %+v", commit)
	}
}

func TestGetMultiRepoHistoryPassesBranchScopeAndLimit(t *testing.T) {
	for _, allBranches := range []bool{false, true} {
		t.Run(fmt.Sprint(allBranches), func(t *testing.T) {
			var args []string
			runner := historyRunner(func(_ context.Context, _ string, command ...string) (string, error) {
				args = command
				sourceRef := ""
				if allBranches {
					sourceRef = "feat/demo"
				}
				return historyRecordWithSource("scope-commit", 1700000000, sourceRef), nil
			})
			result, err := GetMultiRepoHistory(t.Context(), runner, []string{"repo"}, 12, allBranches)
			if err != nil {
				t.Fatal(err)
			}
			if !slices.Contains(args, "log") || !slices.Contains(args, "-n12") {
				t.Errorf("git arguments = %q, want log limit 12", args)
			}
			if slices.Contains(args, "--all") {
				t.Errorf("git arguments = %q, must not include --all (leaks hidden refs)", args)
			}
			hasBranches := slices.Contains(args, "--branches") &&
				slices.Contains(args, "--remotes") &&
				slices.Contains(args, "--tags") &&
				slices.Contains(args, "--source")
			if hasBranches != allBranches {
				t.Errorf("git arguments = %q, want --branches --remotes --tags --source=%v", args, allBranches)
			}
			wantSource := ""
			if allBranches {
				wantSource = "feat/demo"
			}
			if len(result.Commits) != 1 || result.Commits[0].SourceRef != wantSource {
				t.Errorf("sourceRef = %q, want %q", result.Commits[0].SourceRef, wantSource)
			}
		})
	}
}

func TestGetMultiRepoHistoryKeepsHealthyReposOnFailure(t *testing.T) {
	failure := errors.New("fatal: your current branch 'main' does not have any commits yet")
	runner := historyRunner(func(_ context.Context, path string, _ ...string) (string, error) {
		switch path {
		case "repos/older":
			return historyRecord("older-commit", 1700000000), nil
		case "repos/newer":
			return historyRecord("newer-commit", 1700000100), nil
		default:
			return "", failure
		}
	})
	result, err := GetMultiRepoHistory(t.Context(), runner, []string{"repos/older", "repos/unborn", "repos/newer"}, 1, false)
	if err != nil {
		t.Fatal(err)
	}
	if len(result.Commits) != 2 || result.Commits[0].Hash != "newer-commit" || result.Commits[1].Hash != "older-commit" {
		t.Errorf("healthy commits = %+v", result.Commits)
	}
	if len(result.Errors) != 1 || result.Errors[0].RepoPath != "repos/unborn" || result.Errors[0].RepoName != "unborn" ||
		!strings.Contains(result.Errors[0].Error, failure.Error()) {
		t.Errorf("repo errors = %+v", result.Errors)
	}
}

func TestGetMultiRepoHistoryBoundsConcurrentCommands(t *testing.T) {
	ctx, cancel := context.WithTimeout(t.Context(), 5*time.Second)
	defer cancel()
	var active, peak atomic.Int32
	started := make(chan struct{}, 12)
	release := make(chan struct{})
	runner := historyRunner(func(ctx context.Context, _ string, _ ...string) (string, error) {
		count := active.Add(1)
		defer active.Add(-1)
		for previous := peak.Load(); count > previous && !peak.CompareAndSwap(previous, count); previous = peak.Load() {
		}
		started <- struct{}{}
		select {
		case <-release:
			return historyRecord("worker-commit", 1700000000), nil
		case <-ctx.Done():
			return "", ctx.Err()
		}
	})
	paths := make([]string, 12)
	for i := range paths {
		paths[i] = fmt.Sprintf("repo-%d", i)
	}
	done := make(chan error, 1)
	go func() {
		result, err := GetMultiRepoHistory(ctx, runner, paths, 1, false)
		if err == nil && (len(result.Commits) != len(paths) || len(result.Errors) != 0) {
			err = fmt.Errorf("unexpected history: %+v", result)
		}
		done <- err
	}()
	for range 6 {
		select {
		case <-started:
		case <-ctx.Done():
			t.Fatal("six commands did not start concurrently")
		}
	}
	close(release)
	select {
	case err := <-done:
		if err != nil || peak.Load() != 6 {
			t.Fatalf("peak concurrency = %d, error = %v", peak.Load(), err)
		}
	case <-ctx.Done():
		t.Fatal("history did not complete")
	}
}

func TestGetMultiRepoHistoryCancelsInFlightCommands(t *testing.T) {
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	started := make(chan struct{}, 1)
	runner := historyRunner(func(ctx context.Context, _ string, _ ...string) (string, error) {
		started <- struct{}{}
		<-ctx.Done()
		return "", ctx.Err()
	})
	done := make(chan error, 1)
	go func() {
		_, err := GetMultiRepoHistory(ctx, runner, []string{"repo"}, 1, false)
		done <- err
	}()
	select {
	case <-started:
	case <-time.After(5 * time.Second):
		t.Fatal("history command did not start")
	}
	cancel()
	select {
	case err := <-done:
		if !errors.Is(err, context.Canceled) {
			t.Fatalf("history error = %v, want context.Canceled", err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("history did not stop after cancellation")
	}
}

func TestGetMultiRepoHistoryWithRealGit(t *testing.T) {
	runner := NewCommandRunner("git")
	healthy := t.TempDir()
	unborn := t.TempDir()
	run := func(path string, args ...string) {
		t.Helper()
		if _, err := runner.RunBatch(t.Context(), path, args...); err != nil {
			t.Fatal(err)
		}
	}
	run(healthy, "init", "--initial-branch=main")
	run(unborn, "init", "--initial-branch=main")
	t.Setenv("GIT_COMMITTER_DATE", "2024-01-01T00:00:00+00:00")
	t.Setenv("GIT_AUTHOR_DATE", "2023-01-01T00:00:00+00:00")
	run(healthy, "-c", "user.name=Test Author", "-c", "user.email=author@example.test", "-c", "commit.gpgsign=false",
		"commit", "--allow-empty", "-m", "Initial commit")
	run(healthy, "checkout", "-b", "other")
	t.Setenv("GIT_COMMITTER_DATE", "2024-01-02T00:00:00+00:00")
	run(healthy, "-c", "user.name=Test Author", "-c", "user.email=author@example.test", "-c", "commit.gpgsign=false",
		"commit", "--allow-empty", "-m", "Other branch commit")
	run(healthy, "checkout", "main")
	// Create a hidden tool ref (like refs/t3/...) that must NOT appear in All branches.
	run(healthy, "checkout", "--detach", "main")
	t.Setenv("GIT_COMMITTER_DATE", "2024-01-03T00:00:00+00:00")
	run(healthy, "-c", "user.name=T3 Code", "-c", "user.email=t3@example.test", "-c", "commit.gpgsign=false",
		"commit", "--allow-empty", "-m", "t3 checkpoint ref=refs/t3/checkpoints/0")
	run(healthy, "update-ref", "refs/t3/orchestration-v2/checkpoints/test/ordinal/0", "HEAD")
	run(healthy, "checkout", "main")

	currentRes, err := GetMultiRepoHistory(t.Context(), runner, []string{unborn, healthy}, 5, false)
	if err != nil {
		t.Fatal(err)
	}
	if len(currentRes.Commits) != 1 || currentRes.Commits[0].TimestampUnix != 1704067200 || currentRes.Commits[0].Subject != "Initial commit" ||
		len(currentRes.Errors) != 1 || currentRes.Errors[0].RepoPath != unborn {
		t.Errorf("allBranches=false, history = %+v", currentRes)
	}

	allRes, err := GetMultiRepoHistory(t.Context(), runner, []string{unborn, healthy}, 5, true)
	if err != nil {
		t.Fatal(err)
	}
	if len(allRes.Commits) != 2 || len(allRes.Errors) != 1 || allRes.Errors[0].RepoPath != unborn {
		t.Fatalf("allBranches=true, want 2 commits (no hidden refs), got %+v", allRes)
	}
	if allRes.Commits[0].Subject != "Other branch commit" || allRes.Commits[0].SourceRef != "other" {
		t.Errorf("newest commit = %+v, want Other branch commit with SourceRef=other", allRes.Commits[0])
	}
	for _, c := range allRes.Commits {
		if c.AuthorName == "T3 Code" {
			t.Errorf("hidden ref commit leaked into All branches history: %+v", c)
		}
	}
}
