package main

import "onogitree/backend/ai"

// DetectAIProviders reports which supported AI CLIs are installed.
func (a *App) DetectAIProviders() []ai.ProviderStatus {
	return ai.DetectProviders()
}

// GenerateCommitMessage generates a message from the selected repository's changes.
func (a *App) GenerateCommitMessage(req ai.GenerateCommitRequest) (*ai.GenerateCommitResult, error) {
	return ai.GenerateCommitMessage(a.ctx, a.runner, ai.CommandRunner{}, req)
}

// GetDefaultAIPrompts returns the default quick and in-depth prompt templates.
func (a *App) GetDefaultAIPrompts() map[string]string {
	return map[string]string{"quick": ai.DefaultQuickPrompt, "indepth": ai.DefaultInDepthPrompt}
}
