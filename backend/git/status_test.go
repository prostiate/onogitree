package git

import (
	"context"
	"os"
	"path/filepath"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

type statusMockRunner struct {
	mu           sync.Mutex
	commands     [][]string
	inFlight     atomic.Int32
	maxInFlight  atomic.Int32
	delay        time.Duration
	quietCalls   atomic.Int32
}

func (m *statusMockRunner) record(args []string) {
	m.mu.Lock()
	cp := append([]string(nil), args...)
	m.commands = append(m.commands, cp)
	m.mu.Unlock()
}

func (m *statusMockRunner) runCommon(ctx context.Context, args []string) (string, error) {
	m.record(args)
	cur := m.inFlight.Add(1)
	for {
		prev := m.maxInFlight.Load()
		if cur <= prev || m.maxInFlight.CompareAndSwap(prev, cur) {
			break
		}
	}
	defer m.inFlight.Add(-1)

	if m.delay > 0 {
		select {
		case <-time.After(m.delay):
		case <-ctx.Done():
			return "", ctx.Err()
		}
	}

	if len(args) > 0 && args[0] == "status" {
		return "# branch.oid abc123\n# branch.head main\n", nil
	}
	if len(args) > 0 && args[0] == "log" {
		return "1700000000", nil
	}
	return "", nil
}

func (m *statusMockRunner) Run(ctx context.Context, _ string, args ...string) (string, error) {
	return m.runCommon(ctx, args)
}

func (m *statusMockRunner) RunBatch(ctx context.Context, _ string, args ...string) (string, error) {
	return m.runCommon(ctx, args)
}

func (m *statusMockRunner) RunQuiet(ctx context.Context, _ string, args ...string) (string, error) {
	m.quietCalls.Add(1)
	return m.runCommon(ctx, args)
}

func TestGetRepoStatus_UsesFetchHeadStatInsteadOfGitLog(t *testing.T) {
	repoDir := t.TempDir()
	gitDir := filepath.Join(repoDir, ".git")
	if err := os.MkdirAll(gitDir, 0o755); err != nil {
		t.Fatal(err)
	}
	fetchHead := filepath.Join(gitDir, "FETCH_HEAD")
	if err := os.WriteFile(fetchHead, []byte("abc\tbranch 'main'\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	fiveMinsAgo := time.Now().Add(-5 * time.Minute)
	if err := os.Chtimes(fetchHead, fiveMinsAgo, fiveMinsAgo); err != nil {
		t.Fatal(err)
	}

	runner := &statusMockRunner{}
	parser := NewPorcelainParser()
	status, err := GetRepoStatus(context.Background(), runner, parser, repoDir, false)
	if err != nil {
		t.Fatalf("GetRepoStatus failed: %v", err)
	}
	if status.LastFetchedAt != "5 minutes ago" {
		t.Fatalf("LastFetchedAt = %q, want %q", status.LastFetchedAt, "5 minutes ago")
	}
	for _, cmd := range runner.commands {
		for _, arg := range cmd {
			if arg == "FETCH_HEAD" {
				t.Fatalf("unexpected git command referencing FETCH_HEAD: %v", cmd)
			}
		}
	}
}

func TestRefreshAllStatuses_RunsConcurrentlyAndPreservesOrder(t *testing.T) {
	repos := make([]string, 6)
	for i := range repos {
		repos[i] = t.TempDir()
	}

	runner := &statusMockRunner{delay: 25 * time.Millisecond}
	parser := NewPorcelainParser()
	statuses := RefreshAllStatuses(context.Background(), runner, parser, repos, 4)

	if len(statuses) != len(repos) {
		t.Fatalf("got %d statuses, want %d", len(statuses), len(repos))
	}
	for i, s := range statuses {
		if s == nil || s.Path != repos[i] {
			t.Fatalf("status[%d] = %+v, want path %q", i, s, repos[i])
		}
	}
	if runner.maxInFlight.Load() < 2 {
		t.Fatalf("expected concurrent execution across repos, maxInFlight = %d", runner.maxInFlight.Load())
	}
	if runner.quietCalls.Load() == 0 {
		t.Fatalf("expected background refresh to use RunQuiet when available")
	}
}
