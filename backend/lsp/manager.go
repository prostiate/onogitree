package lsp

import (
	"context"
	"fmt"
	"os/exec"
	"path/filepath"
	"sync"
	"time"
)

// Default tuning values for the production manager.
const (
	DefaultIdleTimeout     = 5 * time.Minute
	DefaultRequestTimeout  = 10 * time.Second
	DefaultStartTimeout    = 60 * time.Second
	DefaultShutdownTimeout = 3 * time.Second
	DefaultDiagnosticsWait = 1500 * time.Millisecond
)

// Options configures a Manager. Zero values fall back to the defaults above.
type Options struct {
	LookPath        LookPathFunc
	Spawn           SpawnFunc
	IdleTimeout     time.Duration
	RequestTimeout  time.Duration
	StartTimeout    time.Duration
	ShutdownTimeout time.Duration
	DiagnosticsWait time.Duration
}

func (o Options) withDefaults() Options {
	if o.LookPath == nil {
		o.LookPath = exec.LookPath
	}
	if o.Spawn == nil {
		o.Spawn = spawnProcess
	}
	if o.IdleTimeout <= 0 {
		o.IdleTimeout = DefaultIdleTimeout
	}
	if o.RequestTimeout <= 0 {
		o.RequestTimeout = DefaultRequestTimeout
	}
	if o.StartTimeout <= 0 {
		o.StartTimeout = DefaultStartTimeout
	}
	if o.ShutdownTimeout <= 0 {
		o.ShutdownTimeout = DefaultShutdownTimeout
	}
	if o.DiagnosticsWait <= 0 {
		o.DiagnosticsWait = DefaultDiagnosticsWait
	}
	return o
}

// Manager keeps at most ONE language server process alive at a time to bound
// RAM. Starting a session for a different (repo, language) pair shuts down
// the previous one, and an idle session is stopped automatically.
type Manager struct {
	opts Options

	// lifecycleMu serializes start/stop so two servers never overlap.
	lifecycleMu sync.Mutex

	// mu guards the fields below; it is never held across process I/O.
	mu           sync.Mutex
	active       *session
	lastErr      string
	lastActivity time.Time
	idleTimer    *time.Timer
	closed       bool
}

// NewManager returns a manager that spawns real server processes.
func NewManager() *Manager {
	return NewManagerWithOptions(Options{})
}

// NewManagerWithOptions returns a manager with injectable dependencies.
func NewManagerWithOptions(opts Options) *Manager {
	return &Manager{opts: opts.withDefaults()}
}

// Probe reports which server would handle relPath and whether it is installed.
// It never spawns a process.
func (m *Manager) Probe(repoPath, relPath string) ServerStatus {
	repoPath = filepath.Clean(repoPath)
	spec, _, status := probeSpec(m.opts.LookPath, relPath)
	status.RepoPath = repoPath
	m.mu.Lock()
	defer m.mu.Unlock()
	if s := m.active; s != nil && s.repoPath == repoPath && s.language == spec.Language {
		status.Running = true
	}
	return status
}

// StartSession ensures the server for relPath's language is running for
// repoPath, replacing any other active session.
func (m *Manager) StartSession(ctx context.Context, repoPath, relPath string) (ServerStatus, error) {
	_, status, err := m.ensureSession(ctx, filepath.Clean(repoPath), relPath)
	return status, err
}

func (m *Manager) ensureSession(ctx context.Context, repoPath, relPath string) (*session, ServerStatus, error) {
	spec, binPath, status := probeSpec(m.opts.LookPath, relPath)
	status.RepoPath = repoPath
	if !status.Available {
		if spec.Language == "" {
			return nil, status, ErrUnsupportedFile
		}
		return nil, status, fmt.Errorf("%w: %s (install with: %s)", ErrServerNotFound, spec.Command, spec.InstallHint)
	}

	m.lifecycleMu.Lock()
	defer m.lifecycleMu.Unlock()

	m.mu.Lock()
	if m.closed {
		m.mu.Unlock()
		return nil, status, ErrManagerClosed
	}
	current := m.active
	if current != nil && current.repoPath == repoPath && current.language == spec.Language {
		m.touchLocked()
		m.mu.Unlock()
		status.Running = true
		return current, status, nil
	}
	m.active = nil
	m.mu.Unlock()

	if current != nil {
		current.stop(m.opts.ShutdownTimeout)
	}

	startCtx, cancel := context.WithTimeout(ctx, m.opts.StartTimeout)
	defer cancel()
	s, err := startSession(startCtx, m.opts, spec, binPath, repoPath)

	m.mu.Lock()
	defer m.mu.Unlock()
	if err != nil {
		m.lastErr = err.Error()
		status.Error = m.lastErr
		return nil, status, err
	}
	m.active = s
	m.lastErr = ""
	m.touchLocked()
	go m.watchExit(s)
	status.Running = true
	return s, status, nil
}

// watchExit clears the active session if its server dies unexpectedly.
func (m *Manager) watchExit(s *session) {
	<-s.exited()
	m.mu.Lock()
	crashed := m.active == s
	if crashed {
		m.active = nil
		m.lastErr = "language server exited unexpectedly"
		if tail := s.stderrTail(); tail != "" {
			m.lastErr += ": " + tail
		}
	}
	m.mu.Unlock()
	if crashed {
		s.stop(m.opts.ShutdownTimeout)
	}
}

// StopSession gracefully stops the active server, if any.
func (m *Manager) StopSession() {
	m.lifecycleMu.Lock()
	defer m.lifecycleMu.Unlock()
	m.stopActiveLocked()
}

// StopAll stops the active server and refuses new sessions. Call on app shutdown.
func (m *Manager) StopAll() {
	m.lifecycleMu.Lock()
	defer m.lifecycleMu.Unlock()
	m.mu.Lock()
	m.closed = true
	m.mu.Unlock()
	m.stopActiveLocked()
}

// stopActiveLocked requires lifecycleMu.
func (m *Manager) stopActiveLocked() {
	m.mu.Lock()
	s := m.active
	m.active = nil
	if m.idleTimer != nil {
		m.idleTimer.Stop()
		m.idleTimer = nil
	}
	m.mu.Unlock()
	if s != nil {
		s.stop(m.opts.ShutdownTimeout)
	}
}

// Status reports the active session, or the last error when none is running.
func (m *Manager) Status() ServerStatus {
	m.mu.Lock()
	defer m.mu.Unlock()
	if s := m.active; s != nil {
		spec := serverSpecs[s.language]
		return ServerStatus{
			Running: true, Available: true, Language: s.language, ServerName: s.serverName,
			RepoPath: s.repoPath, InstallHint: spec.InstallHint,
		}
	}
	return ServerStatus{Error: m.lastErr}
}

// activeFor returns the running session serving relPath in repoPath and
// records activity, or ErrNoSession.
func (m *Manager) activeFor(repoPath, relPath string) (*session, error) {
	spec, _, ok := ResolveServer(relPath)
	if !ok {
		return nil, ErrUnsupportedFile
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	s := m.active
	if s == nil || s.repoPath != repoPath || s.language != spec.Language {
		return nil, ErrNoSession
	}
	m.touchLocked()
	return s, nil
}

// touchLocked records activity and arms the idle timer. Requires m.mu.
func (m *Manager) touchLocked() {
	m.lastActivity = time.Now()
	if m.idleTimer == nil {
		m.idleTimer = time.AfterFunc(m.opts.IdleTimeout, m.checkIdle)
	}
}

// checkIdle stops the active session once it has been idle for IdleTimeout,
// otherwise re-arms the timer for the remaining time.
func (m *Manager) checkIdle() {
	m.lifecycleMu.Lock()
	defer m.lifecycleMu.Unlock()

	m.mu.Lock()
	if m.active == nil {
		m.idleTimer = nil
		m.mu.Unlock()
		return
	}
	remaining := m.opts.IdleTimeout - time.Since(m.lastActivity)
	if remaining > 0 {
		m.idleTimer = time.AfterFunc(remaining, m.checkIdle)
		m.mu.Unlock()
		return
	}
	m.idleTimer = nil
	m.mu.Unlock()
	m.stopActiveLocked()
}
