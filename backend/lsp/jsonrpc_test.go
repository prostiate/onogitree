package lsp

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"strings"
	"sync"
	"testing"
	"time"
)

// pipeServer is the server half of an io.Pipe connection used by tests.
type pipeServer struct {
	in      *bufio.Reader
	out     io.WriteCloser
	writeMu sync.Mutex
}

func newPipePair(t *testing.T, timeout time.Duration, onNotify NotifyFunc) (*Client, *pipeServer) {
	t.Helper()
	c2sR, c2sW := io.Pipe()
	s2cR, s2cW := io.Pipe()
	client := NewClient(s2cR, c2sW, timeout, onNotify)
	srv := &pipeServer{in: bufio.NewReader(c2sR), out: s2cW}
	t.Cleanup(func() {
		_ = client.Close()
		_ = c2sR.Close()
		_ = s2cW.Close()
	})
	return client, srv
}

func (p *pipeServer) read(t *testing.T) wireMessage {
	t.Helper()
	body, err := readFrame(p.in)
	if err != nil {
		t.Errorf("server read: %v", err)
		return wireMessage{}
	}
	var msg wireMessage
	if err := json.Unmarshal(body, &msg); err != nil {
		t.Errorf("server decode: %v", err)
	}
	return msg
}

func (p *pipeServer) write(v any) {
	body, _ := json.Marshal(v)
	p.writeMu.Lock()
	defer p.writeMu.Unlock()
	_, _ = fmt.Fprintf(p.out, "Content-Length: %d\r\n\r\n%s", len(body), body)
}

func TestClientCallCorrelatesOutOfOrderResponses(t *testing.T) {
	client, srv := newPipePair(t, 2*time.Second, nil)
	const n = 8

	go func() {
		ids := make([]json.RawMessage, 0, n)
		for range n {
			msg := srv.read(t)
			ids = append(ids, *msg.ID)
		}
		for i := len(ids) - 1; i >= 0; i-- { // Respond in reverse order.
			srv.write(map[string]any{"jsonrpc": "2.0", "id": ids[i], "result": map[string]any{"echo": string(ids[i])}})
		}
	}()

	var wg sync.WaitGroup
	errs := make(chan error, n)
	for range n {
		wg.Add(1)
		go func() {
			defer wg.Done()
			var out struct {
				Echo string `json:"echo"`
			}
			if err := client.Call(context.Background(), "test/echo", map[string]int{"x": 1}, &out); err != nil {
				errs <- err
				return
			}
			if out.Echo == "" {
				errs <- errors.New("empty echo")
			}
		}()
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		t.Fatal(err)
	}
}

func TestClientCallReturnsRPCError(t *testing.T) {
	client, srv := newPipePair(t, 2*time.Second, nil)
	go func() {
		msg := srv.read(t)
		srv.write(map[string]any{"jsonrpc": "2.0", "id": msg.ID, "error": map[string]any{"code": -32601, "message": "nope"}})
	}()
	err := client.Call(context.Background(), "missing", nil, nil)
	var rpcErr *RPCError
	if !errors.As(err, &rpcErr) || rpcErr.Code != -32601 {
		t.Fatalf("expected RPCError -32601, got %v", err)
	}
}

func TestClientCallTimesOut(t *testing.T) {
	client, srv := newPipePair(t, 50*time.Millisecond, nil)
	go srv.read(t) // Consume but never answer.
	start := time.Now()
	err := client.Call(context.Background(), "slow", nil, nil)
	if !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("expected deadline exceeded, got %v", err)
	}
	if time.Since(start) > time.Second {
		t.Fatalf("timeout was not bounded")
	}
}

func TestClientDeliversNotifications(t *testing.T) {
	got := make(chan string, 1)
	_, srv := newPipePair(t, time.Second, func(method string, params json.RawMessage) {
		got <- method + " " + string(params)
	})
	srv.write(map[string]any{"jsonrpc": "2.0", "method": "textDocument/publishDiagnostics", "params": map[string]any{"uri": "file:///a"}})
	select {
	case msg := <-got:
		if !strings.HasPrefix(msg, "textDocument/publishDiagnostics ") || !strings.Contains(msg, "file:///a") {
			t.Fatalf("unexpected notification %q", msg)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("notification not delivered")
	}
}

func TestClientAnswersServerRequests(t *testing.T) {
	_, srv := newPipePair(t, time.Second, nil)
	srv.write(map[string]any{
		"jsonrpc": "2.0", "id": 77, "method": "workspace/configuration",
		"params": map[string]any{"items": []any{map[string]any{}, map[string]any{}}},
	})
	reply := srv.read(t)
	if reply.ID == nil || string(*reply.ID) != "77" {
		t.Fatalf("reply id = %v", reply.ID)
	}
	if string(reply.Result) != "[null,null]" {
		t.Fatalf("configuration reply = %s", reply.Result)
	}

	srv.write(map[string]any{"jsonrpc": "2.0", "id": "tok", "method": "window/workDoneProgress/create", "params": map[string]any{}})
	reply = srv.read(t)
	if string(*reply.ID) != `"tok"` {
		t.Fatalf("progress reply id = %s", *reply.ID)
	}
}

func TestClientCloseUnblocksPendingCalls(t *testing.T) {
	client, srv := newPipePair(t, 0, nil)
	go srv.read(t)
	done := make(chan error, 1)
	go func() { done <- client.Call(context.Background(), "hang", nil, nil) }()
	time.Sleep(20 * time.Millisecond)
	_ = client.Close()
	select {
	case err := <-done:
		if !errors.Is(err, ErrClientClosed) {
			t.Fatalf("expected ErrClientClosed, got %v", err)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("pending call not released by Close")
	}
	if err := client.Notify("after", nil); !errors.Is(err, ErrClientClosed) {
		t.Fatalf("Notify after close = %v", err)
	}
}

func TestReadFrameRejectsBadHeaders(t *testing.T) {
	cases := map[string]string{
		"missing length": "X-Other: 1\r\n\r\n{}",
		"bad length":     "Content-Length: abc\r\n\r\n{}",
		"too large":      fmt.Sprintf("Content-Length: %d\r\n\r\n", maxMessageBytes+1),
	}
	for name, input := range cases {
		t.Run(name, func(t *testing.T) {
			if _, err := readFrame(bufio.NewReader(strings.NewReader(input))); err == nil {
				t.Fatal("expected error")
			}
		})
	}
	body, err := readFrame(bufio.NewReader(strings.NewReader("content-length: 2\r\nContent-Type: x\r\n\r\n{}")))
	if err != nil || string(body) != "{}" {
		t.Fatalf("valid frame: %q %v", body, err)
	}
}
