package main

import (
	"context"

	"onogitree/backend/lsp"
)

// LSPProbe reports which language server handles a file and whether it is installed.
func (a *App) LSPProbe(repoPath, relPath string) lsp.ServerStatus {
	return a.lspMgr.Probe(repoPath, relPath)
}

// LSPStart starts (or reuses) the single active language server for a file's language.
func (a *App) LSPStart(repoPath, relPath string) (lsp.ServerStatus, error) {
	return a.lspMgr.StartSession(a.ctx, repoPath, relPath)
}

// LSPStop stops the active language server.
func (a *App) LSPStop() {
	a.lspMgr.StopSession()
}

// LSPStatus reports the active language server session.
func (a *App) LSPStatus() lsp.ServerStatus {
	return a.lspMgr.Status()
}

// LSPDidOpen opens a document and returns its first diagnostics.
func (a *App) LSPDidOpen(repoPath, relPath, text string) ([]lsp.Diagnostic, error) {
	return a.lspMgr.DidOpen(a.ctx, repoPath, relPath, text)
}

// LSPDidChange sends the full document text and returns refreshed diagnostics.
func (a *App) LSPDidChange(repoPath, relPath, text string, version int) ([]lsp.Diagnostic, error) {
	return a.lspMgr.DidChange(a.ctx, repoPath, relPath, text, version)
}

// LSPDidClose closes a document on the active language server.
func (a *App) LSPDidClose(repoPath, relPath string) {
	a.lspMgr.DidClose(repoPath, relPath)
}

// LSPHover returns hover documentation at a 0-based line and UTF-16 column.
func (a *App) LSPHover(repoPath, relPath string, line, col int) (*lsp.HoverResult, error) {
	return a.lspMgr.Hover(a.ctx, repoPath, relPath, line, col)
}

// LSPCompletions returns completion items at a 0-based line and UTF-16 column.
func (a *App) LSPCompletions(repoPath, relPath string, line, col int) ([]lsp.CompletionItem, error) {
	return a.lspMgr.Completions(a.ctx, repoPath, relPath, line, col)
}

// LSPDefinition resolves the definition target inside the same repository.
func (a *App) LSPDefinition(repoPath, relPath string, line, col int) (*lsp.Location, error) {
	return a.lspMgr.Definition(a.ctx, repoPath, relPath, line, col)
}

// shutdown is called by Wails when the app is closing; it reclaims the language server.
func (a *App) shutdown(_ context.Context) {
	a.lspMgr.StopAll()
}
