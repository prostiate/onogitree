// Package lsp runs at most one on-demand Language Server Protocol server for a
// single repository and exposes a small, typed feature surface (diagnostics,
// hover, completion, definition) to the Wails IPC layer.
//
// All line and column values are 0-based and columns are UTF-16 code units,
// matching the LSP specification and JavaScript string offsets.
package lsp

import "errors"

// ServerStatus describes the language server that serves a file or the
// currently running session.
type ServerStatus struct {
	Running     bool   `json:"running"`
	Language    string `json:"language"`
	ServerName  string `json:"serverName"`
	RepoPath    string `json:"repoPath"`
	Available   bool   `json:"available"`
	InstallHint string `json:"installHint"`
	Error       string `json:"error"`
}

// Diagnostic is a single problem reported by the language server.
type Diagnostic struct {
	Line     int    `json:"line"`
	Col      int    `json:"col"`
	EndLine  int    `json:"endLine"`
	EndCol   int    `json:"endCol"`
	Severity string `json:"severity"` // "error" | "warning" | "info" | "hint"
	Message  string `json:"message"`
	Source   string `json:"source"`
}

// CompletionItem is a single completion candidate.
type CompletionItem struct {
	Label      string `json:"label"`
	Kind       string `json:"kind"`
	Detail     string `json:"detail"`
	InsertText string `json:"insertText"`
}

// HoverResult holds hover documentation rendered as Markdown.
type HoverResult struct {
	Contents string `json:"contents"`
}

// Location is a position inside a repository file.
type Location struct {
	RepoPath string `json:"repoPath"`
	RelPath  string `json:"relPath"`
	Line     int    `json:"line"`
	Col      int    `json:"col"`
}

// Sentinel errors returned by the manager.
var (
	ErrUnsupportedFile  = errors.New("lsp: no language server is registered for this file type")
	ErrServerNotFound   = errors.New("lsp: language server binary is not installed")
	ErrNoSession        = errors.New("lsp: no running language server session for this file")
	ErrManagerClosed    = errors.New("lsp: manager is shut down")
	ErrInvalidPath      = errors.New("lsp: file path must be relative and stay inside the repository")
	ErrInvalidPosition  = errors.New("lsp: line and column must be non-negative")
	ErrOutsideRepo      = errors.New("lsp: definition is outside this repository")
	ErrClientClosed     = errors.New("lsp: connection to language server is closed")
	ErrResponseTooLarge = errors.New("lsp: message exceeds the maximum allowed size")
)
