package lsp

import (
	"context"
	"fmt"
	"io"
	"os/exec"
	"strings"
	"sync"

	"onogitree/backend/system"
)

// stderrTailBytes bounds how much server stderr is kept for error reports.
const stderrTailBytes = 4096

// Transport is a live connection to a spawned language server.
type Transport struct {
	Reader io.ReadCloser  // server stdout
	Writer io.WriteCloser // server stdin
	// Kill force-terminates the server. It must be safe to call repeatedly.
	Kill func()
	// Exited is closed once the server process has terminated.
	Exited <-chan struct{}
	// StderrTail returns the last bytes the server wrote to stderr.
	StderrTail func() string
}

// SpawnFunc starts a language server binary with args in dir.
type SpawnFunc func(binPath string, args []string, dir string) (*Transport, error)

// spawnProcess launches a real server process. The process is bound to its
// own cancellable context so Kill always terminates it.
func spawnProcess(binPath string, args []string, dir string) (*Transport, error) {
	ctx, cancel := context.WithCancel(context.Background())
	cmd := exec.CommandContext(ctx, binPath, args...)
	cmd.Dir = dir
	system.ConfigureHiddenCommand(cmd)

	stdin, err := cmd.StdinPipe()
	if err != nil {
		cancel()
		return nil, fmt.Errorf("lsp: stdin pipe: %w", err)
	}
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		cancel()
		return nil, fmt.Errorf("lsp: stdout pipe: %w", err)
	}
	tail := &tailBuffer{limit: stderrTailBytes}
	cmd.Stderr = tail

	if err := cmd.Start(); err != nil {
		cancel()
		return nil, fmt.Errorf("lsp: start %s: %w", binPath, err)
	}

	exited := make(chan struct{})
	go func() {
		_ = cmd.Wait()
		cancel()
		close(exited)
	}()

	return &Transport{
		Reader:     stdout,
		Writer:     stdin,
		Kill:       cancel,
		Exited:     exited,
		StderrTail: tail.String,
	}, nil
}

// tailBuffer is a race-safe writer that keeps only the last limit bytes.
type tailBuffer struct {
	mu    sync.Mutex
	limit int
	buf   []byte
}

func (t *tailBuffer) Write(p []byte) (int, error) {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.buf = append(t.buf, p...)
	if over := len(t.buf) - t.limit; over > 0 {
		t.buf = append(t.buf[:0], t.buf[over:]...)
	}
	return len(p), nil
}

func (t *tailBuffer) String() string {
	t.mu.Lock()
	defer t.mu.Unlock()
	return strings.TrimSpace(string(t.buf))
}
