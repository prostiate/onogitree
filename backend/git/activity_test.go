package git

import (
	"context"
	"os"
	"path/filepath"
	"testing"
	"time"
)

type stubActivityRunner struct {
	output string
	err    error
}

func (s *stubActivityRunner) Run(_ context.Context, _ string, _ ...string) (string, error) {
	return s.output, s.err
}

func (s *stubActivityRunner) RunRaw(_ context.Context, _ string, _ ...string) (string, error) {
	return s.output, s.err
}

func TestComputeLastActivityUnix_PrefersNewerDirtyFileOverCommit(t *testing.T) {
	dir := t.TempDir()
	filePath := filepath.Join(dir, "changed.go")
	if err := os.WriteFile(filePath, []byte("package main\n"), 0o600); err != nil {
		t.Fatalf("write temp file: %v", err)
	}
	newer := time.Unix(1_800_000_000, 0)
	if err := os.Chtimes(filePath, newer, newer); err != nil {
		t.Fatalf("chtimes: %v", err)
	}

	runner := &stubActivityRunner{output: "1700000000\n"}
	got := ComputeLastActivityUnix(context.Background(), runner, dir, []FileStatus{{Path: "changed.go"}})
	if got != 1_800_000_000 {
		t.Fatalf("expected 1800000000 (dirty file mtime), got %d", got)
	}
}

func TestComputeLastActivityUnix_FallsBackToCommitTimestampWhenClean(t *testing.T) {
	runner := &stubActivityRunner{output: "1750000123"}
	got := ComputeLastActivityUnix(context.Background(), runner, t.TempDir(), nil)
	if got != 1_750_000_123 {
		t.Fatalf("expected 1750000123 (commit timestamp), got %d", got)
	}
}
