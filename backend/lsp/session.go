package lsp

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"time"
)

// session is one running language server bound to one repository.
type session struct {
	repoPath   string
	language   string
	serverName string
	client     *Client
	transport  *Transport

	mu       sync.Mutex
	diags    map[string][]Diagnostic
	waiters  map[string][]chan struct{}
	versions map[string]int // open document URI -> last sent version

	stopOnce sync.Once
}

// startSession spawns the server, wires the JSON-RPC client, and performs
// the initialize handshake.
func startSession(ctx context.Context, opts Options, spec ServerSpec, binPath, repoPath string) (*session, error) {
	transport, err := opts.Spawn(binPath, spec.Args, repoPath)
	if err != nil {
		return nil, err
	}
	s := &session{
		repoPath:   repoPath,
		language:   spec.Language,
		serverName: spec.Command,
		transport:  transport,
		diags:      make(map[string][]Diagnostic),
		waiters:    make(map[string][]chan struct{}),
		versions:   make(map[string]int),
	}
	s.client = NewClient(transport.Reader, transport.Writer, opts.RequestTimeout, s.handleNotification)

	if err := s.initialize(ctx); err != nil {
		s.stop(opts.ShutdownTimeout)
		if tail := s.stderrTail(); tail != "" {
			return nil, fmt.Errorf("lsp: initialize %s: %w (stderr: %s)", spec.Command, err, tail)
		}
		return nil, fmt.Errorf("lsp: initialize %s: %w", spec.Command, err)
	}
	return s, nil
}

func (s *session) initialize(ctx context.Context) error {
	rootURI := pathToURI(s.repoPath)
	params := map[string]any{
		"processId": os.Getpid(),
		"clientInfo": map[string]string{
			"name": "OnoGitTree",
		},
		"rootUri":  rootURI,
		"rootPath": s.repoPath,
		"workspaceFolders": []map[string]string{
			{"uri": rootURI, "name": filepath.Base(s.repoPath)},
		},
		"capabilities": map[string]any{
			"workspace": map[string]any{"workspaceFolders": true},
			"textDocument": map[string]any{
				"synchronization":    map[string]any{"didSave": false, "dynamicRegistration": false},
				"hover":              map[string]any{"contentFormat": []string{"markdown", "plaintext"}},
				"completion":         map[string]any{"completionItem": map[string]any{"snippetSupport": false}},
				"definition":         map[string]any{"linkSupport": true},
				"publishDiagnostics": map[string]any{"relatedInformation": false},
			},
		},
	}
	var result json.RawMessage
	if err := s.client.Call(ctx, "initialize", params, &result); err != nil {
		return err
	}
	return s.client.Notify("initialized", map[string]any{})
}

// stop performs a graceful shutdown + exit, then kills the process if it has
// not exited within timeout. Safe to call multiple times.
func (s *session) stop(timeout time.Duration) {
	s.stopOnce.Do(func() {
		ctx, cancel := context.WithTimeout(context.Background(), timeout)
		defer cancel()
		if err := s.client.Call(ctx, "shutdown", nil, nil); err == nil {
			_ = s.client.Notify("exit", nil)
		}
		select {
		case <-s.transport.Exited:
		case <-ctx.Done():
		}
		s.transport.Kill()
		_ = s.client.Close()
		s.wakeAllWaiters()
	})
}

// exited is closed when the server process or its connection dies.
func (s *session) exited() <-chan struct{} {
	done := make(chan struct{})
	go func() {
		select {
		case <-s.transport.Exited:
		case <-s.client.Done():
		}
		close(done)
	}()
	return done
}

func (s *session) stderrTail() string {
	if s.transport.StderrTail == nil {
		return ""
	}
	return s.transport.StderrTail()
}

func (s *session) handleNotification(method string, params json.RawMessage) {
	if method != "textDocument/publishDiagnostics" {
		return
	}
	var p publishDiagnosticsParams
	if err := json.Unmarshal(params, &p); err != nil {
		return
	}
	diags := convertDiagnostics(p.Diagnostics)
	s.mu.Lock()
	s.diags[p.URI] = diags
	waiters := s.waiters[p.URI]
	delete(s.waiters, p.URI)
	s.mu.Unlock()
	for _, w := range waiters {
		close(w)
	}
}

func (s *session) wakeAllWaiters() {
	s.mu.Lock()
	all := s.waiters
	s.waiters = make(map[string][]chan struct{})
	s.mu.Unlock()
	for _, list := range all {
		for _, w := range list {
			close(w)
		}
	}
}

// syncDocument sends didOpen (first time) or a full-text didChange, then
// waits up to wait for the next publishDiagnostics for the document.
func (s *session) syncDocument(ctx context.Context, uri, languageID, text string, version int, wait time.Duration) ([]Diagnostic, error) {
	waiter := make(chan struct{})
	s.mu.Lock()
	prev, isOpen := s.versions[uri]
	if version <= prev {
		version = prev + 1
	}
	s.versions[uri] = version
	s.waiters[uri] = append(s.waiters[uri], waiter)
	s.mu.Unlock()

	var err error
	if !isOpen {
		err = s.client.Notify("textDocument/didOpen", map[string]any{
			"textDocument": map[string]any{
				"uri": uri, "languageId": languageID, "version": version, "text": text,
			},
		})
	} else {
		err = s.client.Notify("textDocument/didChange", map[string]any{
			"textDocument":   map[string]any{"uri": uri, "version": version},
			"contentChanges": []map[string]string{{"text": text}},
		})
	}
	if err != nil {
		s.removeWaiter(uri, waiter)
		if !isOpen {
			s.mu.Lock()
			delete(s.versions, uri)
			s.mu.Unlock()
		}
		return nil, err
	}

	timer := time.NewTimer(wait)
	defer timer.Stop()
	select {
	case <-waiter:
	case <-timer.C:
		s.removeWaiter(uri, waiter)
	case <-ctx.Done():
		s.removeWaiter(uri, waiter)
		return nil, ctx.Err()
	}
	return s.diagnosticsFor(uri), nil
}

func (s *session) removeWaiter(uri string, target chan struct{}) {
	s.mu.Lock()
	defer s.mu.Unlock()
	list := s.waiters[uri]
	for i, w := range list {
		if w == target {
			s.waiters[uri] = append(list[:i], list[i+1:]...)
			break
		}
	}
	if len(s.waiters[uri]) == 0 {
		delete(s.waiters, uri)
	}
}

func (s *session) diagnosticsFor(uri string) []Diagnostic {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := make([]Diagnostic, len(s.diags[uri]))
	copy(out, s.diags[uri])
	return out
}

func (s *session) closeDocument(uri string) {
	s.mu.Lock()
	_, ok := s.versions[uri]
	delete(s.versions, uri)
	delete(s.diags, uri)
	s.mu.Unlock()
	if ok {
		_ = s.client.Notify("textDocument/didClose", map[string]any{
			"textDocument": map[string]string{"uri": uri},
		})
	}
}
