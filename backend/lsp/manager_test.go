package lsp

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"
)

// fakeServer is an in-memory LSP server speaking over io.Pipe.
type fakeServer struct {
	language     string
	in           *bufio.Reader
	out          *io.PipeWriter
	closers      []io.Closer
	defURI       string
	hangShutdown bool

	writeMu  sync.Mutex
	mu       sync.Mutex
	methods  []string
	killed   bool
	exited   chan struct{}
	exitOnce sync.Once
}

func (f *fakeServer) Methods() []string {
	f.mu.Lock()
	defer f.mu.Unlock()
	return append([]string(nil), f.methods...)
}

func (f *fakeServer) WasKilled() bool {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.killed
}

func (f *fakeServer) terminate(killed bool) {
	f.exitOnce.Do(func() {
		f.mu.Lock()
		f.killed = killed
		f.mu.Unlock()
		for _, c := range f.closers {
			_ = c.Close()
		}
		close(f.exited)
	})
}

func (f *fakeServer) send(v any) {
	body, _ := json.Marshal(v)
	f.writeMu.Lock()
	defer f.writeMu.Unlock()
	_, _ = fmt.Fprintf(f.out, "Content-Length: %d\r\n\r\n%s", len(body), body)
}

func (f *fakeServer) respond(id *json.RawMessage, result any) {
	f.send(map[string]any{"jsonrpc": "2.0", "id": id, "result": result})
}

func (f *fakeServer) serve() {
	for {
		body, err := readFrame(f.in)
		if err != nil {
			return
		}
		var msg wireMessage
		if json.Unmarshal(body, &msg) != nil {
			continue
		}
		f.mu.Lock()
		f.methods = append(f.methods, msg.Method)
		f.mu.Unlock()
		f.handle(msg)
	}
}

func (f *fakeServer) handle(msg wireMessage) {
	switch msg.Method {
	case "initialize":
		f.respond(msg.ID, map[string]any{"capabilities": map[string]any{}})
	case "textDocument/didOpen", "textDocument/didChange":
		var p struct {
			TextDocument struct {
				URI     string `json:"uri"`
				Version int    `json:"version"`
			} `json:"textDocument"`
		}
		_ = json.Unmarshal(msg.Params, &p)
		f.send(map[string]any{"jsonrpc": "2.0", "method": "textDocument/publishDiagnostics", "params": map[string]any{
			"uri": p.TextDocument.URI,
			"diagnostics": []any{map[string]any{
				"range":    map[string]any{"start": map[string]int{"line": 1, "character": 2}, "end": map[string]int{"line": 1, "character": 6}},
				"severity": 2, "source": f.language, "message": fmt.Sprintf("problem v%d", p.TextDocument.Version),
			}},
		}})
	case "textDocument/hover":
		f.respond(msg.ID, map[string]any{"contents": map[string]string{"kind": "markdown", "value": "**fmt.Println**"}})
	case "textDocument/completion":
		f.respond(msg.ID, map[string]any{"isIncomplete": false, "items": []any{
			map[string]any{"label": "Println", "kind": 3, "detail": "func(a ...any)"},
			map[string]any{"label": "Printf", "kind": 3, "textEdit": map[string]any{"newText": "Printf"}},
		}})
	case "textDocument/definition":
		f.respond(msg.ID, []any{map[string]any{
			"uri":   f.defURI,
			"range": map[string]any{"start": map[string]int{"line": 4, "character": 5}, "end": map[string]int{"line": 4, "character": 9}},
		}})
	case "shutdown":
		if !f.hangShutdown {
			f.respond(msg.ID, nil)
		}
	case "exit":
		f.terminate(false)
	}
}

// fakeEnv wires a Manager to in-memory fake servers.
type fakeEnv struct {
	repo    string
	mu      sync.Mutex
	servers []*fakeServer
	tweak   func(*fakeServer)
}

func (e *fakeEnv) spawn(binPath string, _ []string, dir string) (*Transport, error) {
	c2sR, c2sW := io.Pipe()
	s2cR, s2cW := io.Pipe()
	srv := &fakeServer{
		language: filepath.Base(binPath),
		in:       bufio.NewReader(c2sR),
		out:      s2cW,
		closers:  []io.Closer{c2sR, c2sW, s2cR, s2cW},
		defURI:   pathToURI(filepath.Join(dir, "pkg", "other.go")),
		exited:   make(chan struct{}),
	}
	if e.tweak != nil {
		e.tweak(srv)
	}
	e.mu.Lock()
	e.servers = append(e.servers, srv)
	e.mu.Unlock()
	go srv.serve()
	return &Transport{
		Reader: s2cR, Writer: c2sW, Exited: srv.exited,
		Kill:       func() { srv.terminate(true) },
		StderrTail: func() string { return "fake stderr" },
	}, nil
}

func (e *fakeEnv) Servers() []*fakeServer {
	e.mu.Lock()
	defer e.mu.Unlock()
	return append([]*fakeServer(nil), e.servers...)
}

func newTestManager(t *testing.T, mutate func(*Options), tweak func(*fakeServer)) (*Manager, *fakeEnv) {
	t.Helper()
	env := &fakeEnv{repo: t.TempDir(), tweak: tweak}
	opts := Options{
		LookPath:        func(name string) (string, error) { return "/fake/bin/" + name, nil },
		Spawn:           env.spawn,
		RequestTimeout:  2 * time.Second,
		ShutdownTimeout: 500 * time.Millisecond,
		DiagnosticsWait: time.Second,
	}
	if mutate != nil {
		mutate(&opts)
	}
	m := NewManagerWithOptions(opts)
	t.Cleanup(m.StopAll)
	return m, env
}

func waitFor(t *testing.T, what string, cond func() bool) {
	t.Helper()
	deadline := time.Now().Add(3 * time.Second)
	for time.Now().Before(deadline) {
		if cond() {
			return
		}
		time.Sleep(10 * time.Millisecond)
	}
	t.Fatalf("timed out waiting for %s", what)
}

func contains(list []string, want string) bool {
	for _, v := range list {
		if v == want {
			return true
		}
	}
	return false
}

func TestProbeNeverSpawns(t *testing.T) {
	m, env := newTestManager(t, func(o *Options) {
		o.LookPath = func(name string) (string, error) {
			if name == "gopls" {
				return "/fake/gopls", nil
			}
			return "", errors.New("not found")
		}
	}, nil)

	if st := m.Probe(env.repo, "main.go"); !st.Available || st.ServerName != "gopls" || st.Language != "go" || st.Running {
		t.Fatalf("go probe = %+v", st)
	}
	st := m.Probe(env.repo, "src/app.tsx")
	if st.Available || st.InstallHint == "" || st.Error == "" || st.Language != "typescript" {
		t.Fatalf("missing ts probe = %+v", st)
	}
	if st := m.Probe(env.repo, "README.md"); st.Available || st.Error == "" {
		t.Fatalf("unsupported probe = %+v", st)
	}
	if len(env.Servers()) != 0 {
		t.Fatal("Probe spawned a server")
	}
	if _, err := m.StartSession(context.Background(), env.repo, "src/app.tsx"); !errors.Is(err, ErrServerNotFound) {
		t.Fatalf("StartSession missing binary = %v", err)
	}
}

func TestDidOpenInitializesAndReturnsDiagnostics(t *testing.T) {
	m, env := newTestManager(t, nil, nil)
	diags, err := m.DidOpen(context.Background(), env.repo, "cmd/main.go", "package main\n")
	if err != nil {
		t.Fatal(err)
	}
	want := Diagnostic{Line: 1, Col: 2, EndLine: 1, EndCol: 6, Severity: "warning", Message: "problem v1", Source: "gopls"}
	if len(diags) != 1 || diags[0] != want {
		t.Fatalf("diags = %+v", diags)
	}
	methods := env.Servers()[0].Methods()
	if strings.Join(methods[:3], ",") != "initialize,initialized,textDocument/didOpen" {
		t.Fatalf("method order = %v", methods)
	}
	st := m.Status()
	if !st.Running || st.Language != "go" || st.RepoPath != filepath.Clean(env.repo) {
		t.Fatalf("status = %+v", st)
	}

	diags, err = m.DidChange(context.Background(), env.repo, "cmd/main.go", "package main\n\n", 1)
	if err != nil || len(diags) != 1 || diags[0].Message != "problem v2" {
		t.Fatalf("DidChange diags = %+v err = %v", diags, err)
	}
	if !contains(env.Servers()[0].Methods(), "textDocument/didChange") {
		t.Fatal("didChange not sent")
	}

	m.DidClose(env.repo, "cmd/main.go")
	waitFor(t, "didClose", func() bool { return contains(env.Servers()[0].Methods(), "textDocument/didClose") })
	if len(env.Servers()) != 1 {
		t.Fatalf("expected a single spawn, got %d", len(env.Servers()))
	}
}

func TestHoverCompletionsDefinition(t *testing.T) {
	m, env := newTestManager(t, nil, nil)
	ctx := context.Background()
	if _, err := m.Hover(ctx, env.repo, "main.go", 0, 0); !errors.Is(err, ErrNoSession) {
		t.Fatalf("hover without session = %v", err)
	}
	if _, err := m.DidOpen(ctx, env.repo, "main.go", "package main"); err != nil {
		t.Fatal(err)
	}

	hover, err := m.Hover(ctx, env.repo, "main.go", 3, 4)
	if err != nil || hover == nil || hover.Contents != "**fmt.Println**" {
		t.Fatalf("hover = %+v err = %v", hover, err)
	}

	items, err := m.Completions(ctx, env.repo, "main.go", 3, 4)
	if err != nil || len(items) != 2 {
		t.Fatalf("completions = %+v err = %v", items, err)
	}
	if items[0] != (CompletionItem{Label: "Println", Kind: "function", Detail: "func(a ...any)", InsertText: "Println"}) {
		t.Fatalf("item0 = %+v", items[0])
	}
	if items[1].InsertText != "Printf" {
		t.Fatalf("item1 = %+v", items[1])
	}

	loc, err := m.Definition(ctx, env.repo, "main.go", 3, 4)
	if err != nil {
		t.Fatal(err)
	}
	if *loc != (Location{RepoPath: filepath.Clean(env.repo), RelPath: "pkg/other.go", Line: 4, Col: 5}) {
		t.Fatalf("definition = %+v", loc)
	}

	if _, err := m.Hover(ctx, env.repo, "../escape.go", 0, 0); !errors.Is(err, ErrInvalidPath) {
		t.Fatalf("escape path = %v", err)
	}
	if _, err := m.Hover(ctx, env.repo, "main.go", -1, 0); !errors.Is(err, ErrInvalidPosition) {
		t.Fatalf("negative position = %v", err)
	}
}

func TestDefinitionOutsideRepo(t *testing.T) {
	outside := pathToURI(filepath.Join(os.TempDir(), "goroot", "src", "fmt", "print.go"))
	m, env := newTestManager(t, nil, func(f *fakeServer) { f.defURI = outside })
	ctx := context.Background()
	if _, err := m.DidOpen(ctx, env.repo, "main.go", "package main"); err != nil {
		t.Fatal(err)
	}
	if _, err := m.Definition(ctx, env.repo, "main.go", 0, 0); !errors.Is(err, ErrOutsideRepo) {
		t.Fatalf("expected ErrOutsideRepo, got %v", err)
	}
}

func TestSingleSessionReplacement(t *testing.T) {
	m, env := newTestManager(t, nil, nil)
	ctx := context.Background()
	if _, err := m.StartSession(ctx, env.repo, "main.go"); err != nil {
		t.Fatal(err)
	}
	if _, err := m.StartSession(ctx, env.repo, "util.go"); err != nil {
		t.Fatal(err)
	}
	if n := len(env.Servers()); n != 1 {
		t.Fatalf("same language reused? spawns = %d", n)
	}

	st, err := m.StartSession(ctx, env.repo, "web/app.ts")
	if err != nil || !st.Running || st.Language != "typescript" {
		t.Fatalf("ts start = %+v err = %v", st, err)
	}
	servers := env.Servers()
	if len(servers) != 2 {
		t.Fatalf("spawns = %d", len(servers))
	}
	first := servers[0]
	select {
	case <-first.exited:
	default:
		t.Fatal("previous server still running after replacement")
	}
	if m := first.Methods(); !contains(m, "shutdown") || !contains(m, "exit") || first.WasKilled() {
		t.Fatalf("previous server not shut down gracefully: %v killed=%v", m, first.WasKilled())
	}
	if _, err := m.Hover(ctx, env.repo, "main.go", 0, 0); !errors.Is(err, ErrNoSession) {
		t.Fatalf("go hover after replacement = %v", err)
	}
	other := t.TempDir()
	if _, err := m.StartSession(ctx, other, "web/app.ts"); err != nil {
		t.Fatal(err)
	}
	if len(env.Servers()) != 3 || m.Status().RepoPath != filepath.Clean(other) {
		t.Fatalf("repo switch did not replace session: %+v", m.Status())
	}
}

func TestIdleTimeoutStopsServer(t *testing.T) {
	m, env := newTestManager(t, func(o *Options) { o.IdleTimeout = 80 * time.Millisecond }, nil)
	if _, err := m.StartSession(context.Background(), env.repo, "main.go"); err != nil {
		t.Fatal(err)
	}
	waitFor(t, "idle shutdown", func() bool { return !m.Status().Running })
	srv := env.Servers()[0]
	<-srv.exited
	if !contains(srv.Methods(), "shutdown") {
		t.Fatalf("idle stop skipped shutdown: %v", srv.Methods())
	}
	// The next request transparently restarts the server.
	if _, err := m.DidChange(context.Background(), env.repo, "main.go", "package main", 5); err != nil {
		t.Fatal(err)
	}
	if len(env.Servers()) != 2 || !contains(env.Servers()[1].Methods(), "textDocument/didOpen") {
		t.Fatal("DidChange after idle shutdown did not reopen the document")
	}
}

func TestStopKillsUnresponsiveServer(t *testing.T) {
	m, env := newTestManager(t, func(o *Options) { o.ShutdownTimeout = 60 * time.Millisecond },
		func(f *fakeServer) { f.hangShutdown = true })
	if _, err := m.StartSession(context.Background(), env.repo, "main.go"); err != nil {
		t.Fatal(err)
	}
	m.StopSession()
	srv := env.Servers()[0]
	if !srv.WasKilled() {
		t.Fatal("unresponsive server was not killed")
	}
	if m.Status().Running {
		t.Fatal("status still running")
	}
}

func TestCrashedServerClearsSession(t *testing.T) {
	m, env := newTestManager(t, nil, nil)
	if _, err := m.StartSession(context.Background(), env.repo, "main.go"); err != nil {
		t.Fatal(err)
	}
	env.Servers()[0].terminate(true)
	waitFor(t, "crash detection", func() bool { return !m.Status().Running })
	if st := m.Status(); !strings.Contains(st.Error, "exited unexpectedly") || !strings.Contains(st.Error, "fake stderr") {
		t.Fatalf("status error = %q", st.Error)
	}
}

func TestStopAllRefusesNewSessions(t *testing.T) {
	m, env := newTestManager(t, nil, nil)
	if _, err := m.StartSession(context.Background(), env.repo, "main.go"); err != nil {
		t.Fatal(err)
	}
	m.StopAll()
	if _, err := m.StartSession(context.Background(), env.repo, "main.go"); !errors.Is(err, ErrManagerClosed) {
		t.Fatalf("start after StopAll = %v", err)
	}
	if _, err := m.StartSession(context.Background(), env.repo, "notes.txt"); !errors.Is(err, ErrUnsupportedFile) {
		t.Fatalf("unsupported = %v", err)
	}
}

func TestConcurrentRequestsAreRaceFree(t *testing.T) {
	m, env := newTestManager(t, nil, nil)
	ctx := context.Background()
	if _, err := m.DidOpen(ctx, env.repo, "main.go", "package main"); err != nil {
		t.Fatal(err)
	}
	var wg sync.WaitGroup
	for i := range 10 {
		wg.Add(3)
		go func() { defer wg.Done(); _, _ = m.Hover(ctx, env.repo, "main.go", i, 0) }()
		go func() { defer wg.Done(); _, _ = m.DidChange(ctx, env.repo, "main.go", "x", i) }()
		go func() { defer wg.Done(); _ = m.Status(); _ = m.Probe(env.repo, "main.go") }()
	}
	wg.Wait()
}

func TestURIRoundTrip(t *testing.T) {
	abs := filepath.Join(t.TempDir(), "dir with space", "ü.go")
	uri := pathToURI(abs)
	if !strings.HasPrefix(uri, "file:///") || strings.Contains(uri, " ") {
		t.Fatalf("uri = %q", uri)
	}
	back, err := uriToPath(uri)
	if err != nil || back != abs {
		t.Fatalf("round trip = %q err = %v", back, err)
	}
	if _, err := uriToPath("https://example.com/x.go"); err == nil {
		t.Fatal("expected non-file scheme error")
	}
}
