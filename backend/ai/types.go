package ai

// ProviderStatus describes a supported local AI CLI.
type ProviderStatus struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	Installed  bool   `json:"installed"`
	BinaryPath string `json:"binaryPath"`
}

// GenerateCommitRequest configures a single commit message generation.
type GenerateCommitRequest struct {
	RepoPath         string            `json:"repoPath"`
	Provider         string            `json:"provider"`
	EnabledProviders map[string]bool   `json:"enabledProviders"`
	Models           map[string]string `json:"models"`
	Mode             string            `json:"mode"`
	CustomPrompt     string            `json:"customPrompt"`
	MaxDiffBytes     int               `json:"maxDiffBytes"`
}

// GenerateCommitResult contains the message and the inputs selected for generation.
type GenerateCommitResult struct {
	Message      string `json:"message"`
	ProviderUsed string `json:"providerUsed"`
	ModelUsed    string `json:"modelUsed"`
	Scope        string `json:"scope"`
}

const (
	// DefaultQuickPrompt requests a single Conventional Commit subject.
	DefaultQuickPrompt = "Write a one-line Conventional Commit message of at most 72 characters. Use imperative mood and no trailing period. Output only the message, without Markdown fences or co-author lines."

	// DefaultInDepthPrompt requests a Conventional Commit subject and body.
	DefaultInDepthPrompt = "Write a Conventional Commit subject in imperative mood, followed by a blank line and a concise bullet list explaining what changed and why. Base the explanation on the supplied changes. Output only the message, without Markdown fences or co-author lines."
)
