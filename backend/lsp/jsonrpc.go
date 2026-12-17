package lsp

import (
	"bufio"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"strconv"
	"strings"
	"sync"
	"time"
)

// maxMessageBytes bounds a single incoming LSP message to protect RAM.
const maxMessageBytes = 64 << 20

// NotifyFunc receives server-to-client notifications (for example
// textDocument/publishDiagnostics). It runs on the read loop goroutine and
// must not block.
type NotifyFunc func(method string, params json.RawMessage)

// RPCError is a JSON-RPC 2.0 error object returned by the server.
type RPCError struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
}

func (e *RPCError) Error() string {
	return fmt.Sprintf("lsp: server error %d: %s", e.Code, e.Message)
}

// wireMessage covers requests, responses, and notifications in both directions.
type wireMessage struct {
	JSONRPC string           `json:"jsonrpc"`
	ID      *json.RawMessage `json:"id,omitempty"`
	Method  string           `json:"method,omitempty"`
	Params  json.RawMessage  `json:"params,omitempty"`
	Result  json.RawMessage  `json:"result,omitempty"`
	Error   *RPCError        `json:"error,omitempty"`
}

type rpcResponse struct {
	result json.RawMessage
	err    *RPCError
}

// Client is a race-safe JSON-RPC 2.0 client using LSP Content-Length framing.
type Client struct {
	reader   io.ReadCloser
	writer   io.WriteCloser
	onNotify NotifyFunc
	timeout  time.Duration

	writeMu sync.Mutex

	mu      sync.Mutex
	nextID  int64
	pending map[int64]chan rpcResponse
	closed  bool
	readErr error

	done      chan struct{}
	closeOnce sync.Once
}

// NewClient starts reading from r and returns a client that writes to w.
// timeout bounds every Call (0 disables the per-request bound; ctx still applies).
func NewClient(r io.ReadCloser, w io.WriteCloser, timeout time.Duration, onNotify NotifyFunc) *Client {
	c := &Client{
		reader:   r,
		writer:   w,
		onNotify: onNotify,
		timeout:  timeout,
		pending:  make(map[int64]chan rpcResponse),
		done:     make(chan struct{}),
	}
	go c.readLoop()
	return c
}

// Done is closed once the connection is no longer usable.
func (c *Client) Done() <-chan struct{} { return c.done }

// Err returns the error that terminated the read loop, if any.
func (c *Client) Err() error {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.readErr
}

// Call sends a request and decodes the result into out (which may be nil).
func (c *Client) Call(ctx context.Context, method string, params any, out any) error {
	if c.timeout > 0 {
		var cancel context.CancelFunc
		ctx, cancel = context.WithTimeout(ctx, c.timeout)
		defer cancel()
	}

	c.mu.Lock()
	if c.closed {
		c.mu.Unlock()
		return ErrClientClosed
	}
	c.nextID++
	id := c.nextID
	ch := make(chan rpcResponse, 1)
	c.pending[id] = ch
	c.mu.Unlock()

	defer func() {
		c.mu.Lock()
		delete(c.pending, id)
		c.mu.Unlock()
	}()

	raw, err := marshalParams(params)
	if err != nil {
		return err
	}
	rawID := json.RawMessage(strconv.FormatInt(id, 10))
	if err := c.send(wireMessage{ID: &rawID, Method: method, Params: raw}); err != nil {
		return err
	}

	select {
	case resp := <-ch:
		if resp.err != nil {
			return resp.err
		}
		if out == nil || len(resp.result) == 0 {
			return nil
		}
		if err := json.Unmarshal(resp.result, out); err != nil {
			return fmt.Errorf("lsp: decode %s result: %w", method, err)
		}
		return nil
	case <-ctx.Done():
		return fmt.Errorf("lsp: %s: %w", method, ctx.Err())
	case <-c.done:
		return ErrClientClosed
	}
}

// Notify sends a notification (no response expected).
func (c *Client) Notify(method string, params any) error {
	raw, err := marshalParams(params)
	if err != nil {
		return err
	}
	return c.send(wireMessage{Method: method, Params: raw})
}

// Close closes both pipes and fails all pending calls.
func (c *Client) Close() error {
	c.shutdown(ErrClientClosed)
	werr := c.writer.Close()
	rerr := c.reader.Close()
	if werr != nil {
		return werr
	}
	return rerr
}

func (c *Client) shutdown(cause error) {
	c.closeOnce.Do(func() {
		c.mu.Lock()
		c.closed = true
		if c.readErr == nil {
			c.readErr = cause
		}
		c.mu.Unlock()
		close(c.done)
	})
}

func (c *Client) send(msg wireMessage) error {
	msg.JSONRPC = "2.0"
	body, err := json.Marshal(msg)
	if err != nil {
		return fmt.Errorf("lsp: encode message: %w", err)
	}
	select {
	case <-c.done:
		return ErrClientClosed
	default:
	}
	c.writeMu.Lock()
	defer c.writeMu.Unlock()
	if _, err := fmt.Fprintf(c.writer, "Content-Length: %d\r\n\r\n", len(body)); err != nil {
		return fmt.Errorf("lsp: write header: %w", err)
	}
	if _, err := c.writer.Write(body); err != nil {
		return fmt.Errorf("lsp: write body: %w", err)
	}
	return nil
}

func (c *Client) readLoop() {
	br := bufio.NewReader(c.reader)
	for {
		body, err := readFrame(br)
		if err != nil {
			c.shutdown(err)
			return
		}
		var msg wireMessage
		if err := json.Unmarshal(body, &msg); err != nil {
			continue // Skip malformed frames rather than killing the session.
		}
		c.dispatch(msg)
	}
}

func (c *Client) dispatch(msg wireMessage) {
	switch {
	case msg.ID != nil && msg.Method != "":
		c.replyToServerRequest(msg)
	case msg.ID != nil:
		id, err := strconv.ParseInt(strings.TrimSpace(string(*msg.ID)), 10, 64)
		if err != nil {
			return
		}
		c.mu.Lock()
		ch, ok := c.pending[id]
		c.mu.Unlock()
		if ok {
			ch <- rpcResponse{result: msg.Result, err: msg.Error}
		}
	case msg.Method != "" && c.onNotify != nil:
		c.onNotify(msg.Method, msg.Params)
	}
}

// replyToServerRequest answers server-initiated requests (configuration,
// progress tokens, capability registration) so servers never stall waiting.
func (c *Client) replyToServerRequest(msg wireMessage) {
	result := json.RawMessage("null")
	if msg.Method == "workspace/configuration" {
		var params struct {
			Items []json.RawMessage `json:"items"`
		}
		_ = json.Unmarshal(msg.Params, &params)
		if raw, err := json.Marshal(make([]any, len(params.Items))); err == nil {
			result = raw
		}
	}
	go func() { _ = c.send(wireMessage{ID: msg.ID, Result: result}) }()
}

func readFrame(br *bufio.Reader) ([]byte, error) {
	length := -1
	for {
		line, err := br.ReadString('\n')
		if err != nil {
			return nil, err
		}
		line = strings.TrimRight(line, "\r\n")
		if line == "" {
			break
		}
		name, value, ok := strings.Cut(line, ":")
		if ok && strings.EqualFold(strings.TrimSpace(name), "Content-Length") {
			n, err := strconv.Atoi(strings.TrimSpace(value))
			if err != nil || n < 0 {
				return nil, fmt.Errorf("lsp: invalid Content-Length %q", value)
			}
			length = n
		}
	}
	if length < 0 {
		return nil, fmt.Errorf("lsp: missing Content-Length header")
	}
	if length > maxMessageBytes {
		return nil, ErrResponseTooLarge
	}
	body := make([]byte, length)
	if _, err := io.ReadFull(br, body); err != nil {
		return nil, err
	}
	return body, nil
}

func marshalParams(v any) (json.RawMessage, error) {
	if v == nil {
		return nil, nil
	}
	b, err := json.Marshal(v)
	if err != nil {
		return nil, fmt.Errorf("lsp: encode params: %w", err)
	}
	return b, nil
}
