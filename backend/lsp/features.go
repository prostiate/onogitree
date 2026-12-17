package lsp

import (
	"context"
	"encoding/json"
	"path/filepath"
)

// DidOpen starts (or reuses) the server for relPath, opens the document, and
// returns the first diagnostics published for it within the wait window.
func (m *Manager) DidOpen(ctx context.Context, repoPath, relPath, text string) ([]Diagnostic, error) {
	return m.syncDocument(ctx, repoPath, relPath, text, 0)
}

// DidChange sends the full document text. If the document is not open yet
// (for example after an idle shutdown) it is reopened transparently.
func (m *Manager) DidChange(ctx context.Context, repoPath, relPath, text string, version int) ([]Diagnostic, error) {
	return m.syncDocument(ctx, repoPath, relPath, text, version)
}

func (m *Manager) syncDocument(ctx context.Context, repoPath, relPath, text string, version int) ([]Diagnostic, error) {
	repoPath = filepath.Clean(repoPath)
	absPath, err := resolveDocPath(repoPath, relPath)
	if err != nil {
		return nil, err
	}
	s, _, err := m.ensureSession(ctx, repoPath, relPath)
	if err != nil {
		return nil, err
	}
	_, languageID, _ := ResolveServer(relPath)
	return s.syncDocument(ctx, pathToURI(absPath), languageID, text, version, m.opts.DiagnosticsWait)
}

// DidClose tells the active server the document is closed. It is a no-op
// when no matching session is running.
func (m *Manager) DidClose(repoPath, relPath string) {
	repoPath = filepath.Clean(repoPath)
	absPath, err := resolveDocPath(repoPath, relPath)
	if err != nil {
		return
	}
	s, err := m.activeFor(repoPath, relPath)
	if err != nil {
		return
	}
	s.closeDocument(pathToURI(absPath))
}

// Hover returns documentation at the 0-based position, or nil when empty.
func (m *Manager) Hover(ctx context.Context, repoPath, relPath string, line, col int) (*HoverResult, error) {
	raw, err := m.positionRequest(ctx, "textDocument/hover", repoPath, relPath, line, col)
	if err != nil {
		return nil, err
	}
	return parseHover(raw)
}

// Completions returns completion candidates at the 0-based position.
func (m *Manager) Completions(ctx context.Context, repoPath, relPath string, line, col int) ([]CompletionItem, error) {
	raw, err := m.positionRequest(ctx, "textDocument/completion", repoPath, relPath, line, col)
	if err != nil {
		return nil, err
	}
	return parseCompletions(raw)
}

// Definition returns the first definition target inside repoPath, nil when
// the server found none, or ErrOutsideRepo for targets outside the repo.
func (m *Manager) Definition(ctx context.Context, repoPath, relPath string, line, col int) (*Location, error) {
	repoPath = filepath.Clean(repoPath)
	raw, err := m.positionRequest(ctx, "textDocument/definition", repoPath, relPath, line, col)
	if err != nil {
		return nil, err
	}
	loc, err := parseDefinition(raw)
	if err != nil || loc == nil {
		return nil, err
	}
	absPath, err := uriToPath(loc.URI)
	if err != nil {
		return nil, err
	}
	rel, err := relInsideRepo(repoPath, absPath)
	if err != nil {
		return nil, err
	}
	return &Location{
		RepoPath: repoPath,
		RelPath:  rel,
		Line:     loc.Range.Start.Line,
		Col:      loc.Range.Start.Character,
	}, nil
}

func (m *Manager) positionRequest(ctx context.Context, method, repoPath, relPath string, line, col int) (json.RawMessage, error) {
	repoPath = filepath.Clean(repoPath)
	absPath, err := resolveDocPath(repoPath, relPath)
	if err != nil {
		return nil, err
	}
	if line < 0 || col < 0 {
		return nil, ErrInvalidPosition
	}
	s, err := m.activeFor(repoPath, relPath)
	if err != nil {
		return nil, err
	}
	var raw json.RawMessage
	if err := s.client.Call(ctx, method, newPositionParams(pathToURI(absPath), line, col), &raw); err != nil {
		return nil, err
	}
	return raw, nil
}
