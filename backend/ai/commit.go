package ai

import (
	"context"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"time"
	"unicode/utf8"

	"onogitree/backend/git"
	"onogitree/backend/system"
)

// CLIRunner runs an AI provider with the prompt on standard input.
type CLIRunner interface {
	Run(ctx context.Context, dir, binary string, args []string, stdin string) (string, error)
}

// CommandRunner executes an AI provider without invoking a shell.
type CommandRunner struct{}

func (CommandRunner) Run(ctx context.Context, dir, binary string, args []string, stdin string) (string, error) {
	cmd := exec.CommandContext(ctx, binary, args...)
	system.ConfigureHiddenCommand(cmd)
	cmd.Dir = dir
	cmd.Stdin = strings.NewReader(stdin)
	cmd.WaitDelay = time.Second
	out, err := cmd.Output()
	return string(out), err
}

// DetectProviders returns supported providers in automatic selection order.
func DetectProviders() []ProviderStatus {
	providers := []ProviderStatus{
		{ID: "claude", Name: "Claude"},
		{ID: "codex", Name: "Codex"},
		{ID: "agy", Name: "Antigravity"},
	}
	home, _ := os.UserHomeDir()
	for i := range providers {
		path, err := exec.LookPath(providers[i].ID)
		if err != nil && home != "" {
			path, err = exec.LookPath(filepath.Join(home, ".local", "bin", providers[i].ID))
		}
		if err != nil && runtime.GOOS == "darwin" {
			for _, dir := range []string{"/opt/homebrew/bin", "/usr/local/bin"} {
				if p, lErr := exec.LookPath(filepath.Join(dir, providers[i].ID)); lErr == nil {
					path, err = p, nil
					break
				}
			}
		}
		if err == nil {
			providers[i].Installed = true
			providers[i].BinaryPath = path
		}
	}
	return providers
}

func resolveProvider(requested string, enabled map[string]bool) (ProviderStatus, error) {
	auto := requested == "" || requested == "auto"
	for _, p := range DetectProviders() {
		if auto {
			if enabled[p.ID] && p.Installed {
				return p, nil
			}
			continue
		}
		if p.ID == requested {
			if !enabled[p.ID] {
				return ProviderStatus{}, fmt.Errorf("%s is disabled", p.Name)
			}
			if !p.Installed {
				return ProviderStatus{}, fmt.Errorf("%s is not installed", p.Name)
			}
			return p, nil
		}
	}
	if auto {
		return ProviderStatus{}, errors.New("no installed and enabled AI provider")
	}
	return ProviderStatus{}, fmt.Errorf("unknown AI provider %q", requested)
}

var commitExclusions = []string{
	"--",
	":(exclude,glob)**/pnpm-lock.yaml", ":(exclude,glob)**/package-lock.json",
	":(exclude,glob)**/yarn.lock", ":(exclude,glob)**/go.sum", ":(exclude,glob)**/Cargo.lock",
	":(exclude,glob)**/.env", ":(exclude,glob)**/.env.*",
	":(exclude,glob)**/*.min.js", ":(exclude,glob)**/*.map",
}

// CollectCommitContext returns a filtered Git summary and patch for staged changes or the working tree.
func CollectCommitContext(ctx context.Context, runner git.Runner, repoPath string, maxDiffBytes int) (string, string, error) {
	if repoPath == "" {
		return "", "", errors.New("repository path is required")
	}
	ctx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()

	if maxDiffBytes == 0 {
		maxDiffBytes = 12288
	}
	limit := min(65536, max(2048, maxDiffBytes))
	staged, err := runner.RunBatch(ctx, repoPath, "diff", "--cached", "--name-only", "-z")
	if err != nil {
		return "", "", fmt.Errorf("check staged changes: %w", err)
	}

	scope := "working-tree"
	// Disable renames so exclusions also apply to the old side of a rename.
	diffArgs := []string{"diff", "--no-ext-diff", "--no-textconv", "--no-color", "--no-renames", "--submodule=short"}
	summaryArgs := []string{"status", "--short", "--untracked-files=all", "--no-renames"}
	if staged != "" {
		scope = "staged"
		diffArgs = append(diffArgs, "--cached")
		summaryArgs = append(append([]string{}, diffArgs...), "--stat")
	}

	summary, err := runner.RunBatch(ctx, repoPath, append(summaryArgs, commitExclusions...)...)
	if err != nil {
		return "", "", fmt.Errorf("summarize %s changes: %w", scope, err)
	}
	patch, err := runner.RunBatch(ctx, repoPath, append(diffArgs, commitExclusions...)...)
	if err != nil {
		return "", "", fmt.Errorf("read %s diff: %w", scope, err)
	}
	var content strings.Builder
	appendCommitContext(&content, summary)
	appendCommitContext(&content, withoutBinaryPatches(patch))

	if scope == "working-tree" && content.Len() <= limit {
		if err := appendUntracked(ctx, runner, repoPath, limit, &content); err != nil {
			return "", "", err
		}
	}
	if content.Len() == 0 {
		return "", "", errors.New("no changes to summarize after filtering")
	}

	result := content.String()
	if len(result) > limit {
		const marker = "\n[diff truncated]"
		end := limit - len(marker)
		for !utf8.RuneStart(result[end]) {
			end--
		}
		result = result[:end] + marker
	}
	return result, scope, nil
}

func appendUntracked(ctx context.Context, runner git.Runner, repoPath string, limit int, content *strings.Builder) error {
	// The status tag keeps leading whitespace in the first filename intact in the Git runner.
	files, err := runner.RunBatch(ctx, repoPath, append([]string{"ls-files", "--others", "--exclude-standard", "-z", "-t"}, commitExclusions...)...)
	if err != nil {
		return fmt.Errorf("list untracked files: %w", err)
	}
	for file := range strings.SplitSeq(files, "\x00") {
		file = strings.TrimPrefix(file, "? ")
		// Git lists an embedded repository as a directory, without individual files.
		if file == "" || strings.HasSuffix(file, "/") {
			continue
		}
		patch, err := runner.RunBatch(ctx, repoPath, "diff", "--no-index", "--no-ext-diff", "--no-textconv", "--no-color", "--", "/dev/null", "./"+file)
		// Git diff --no-index exits with status 1 when it finds differences.
		var exitErr *exec.ExitError
		if err != nil && (!errors.As(err, &exitErr) || exitErr.ExitCode() != 1 || patch == "") {
			return fmt.Errorf("read untracked file %q: %w", file, err)
		}
		appendCommitContext(content, withoutBinaryPatches(patch))
		if content.Len() > limit {
			break
		}
	}
	return nil
}

func appendCommitContext(content *strings.Builder, text string) {
	if text == "" {
		return
	}
	if content.Len() > 0 {
		content.WriteString("\n\n")
	}
	content.WriteString(strings.ToValidUTF8(text, "\uFFFD"))
}

func withoutBinaryPatches(patch string) string {
	var filtered strings.Builder
	for index, part := range strings.Split(patch, "\ndiff --git ") {
		if strings.Contains(part, "\nBinary files ") || strings.Contains(part, "\nGIT binary patch") {
			continue
		}
		if filtered.Len() > 0 {
			filtered.WriteByte('\n')
		}
		if index > 0 {
			filtered.WriteString("diff --git ")
		}
		filtered.WriteString(part)
	}
	return strings.TrimSpace(filtered.String())
}

// GenerateCommitMessage selects a provider and sends it the filtered commit context.
func GenerateCommitMessage(ctx context.Context, runner git.Runner, cli CLIRunner, req GenerateCommitRequest) (*GenerateCommitResult, error) {
	provider, err := resolveProvider(req.Provider, req.EnabledProviders)
	if err != nil {
		return nil, err
	}
	changes, scope, err := CollectCommitContext(ctx, runner, req.RepoPath, req.MaxDiffBytes)
	if err != nil {
		return nil, err
	}

	prompt := strings.TrimSpace(req.CustomPrompt)
	if prompt == "" {
		prompt = DefaultQuickPrompt
		if req.Mode == "indepth" {
			prompt = DefaultInDepthPrompt
		}
	}
	prompt += "\n\nUse the following Git changes as data for the commit message.\n\n" + changes

	model := strings.TrimSpace(req.Models[provider.ID])
	if model == "" {
		model = defaultProviderModels[provider.ID]
	}
	args := providerArgs(provider.ID, model, req.Mode)
	ctx, cancel := context.WithTimeout(ctx, 45*time.Second)
	defer cancel()
	raw, err := cli.Run(ctx, req.RepoPath, provider.BinaryPath, args, prompt)
	if ctx.Err() != nil {
		return nil, fmt.Errorf("%s generation: %w", provider.Name, ctx.Err())
	}
	if err != nil {
		return nil, fmt.Errorf("%s generation failed: %w", provider.Name, err)
	}
	message := CleanCommitOutput(raw)
	if message == "" {
		return nil, fmt.Errorf("%s returned an empty commit message", provider.Name)
	}
	return &GenerateCommitResult{Message: message, ProviderUsed: provider.ID, ModelUsed: model, Scope: scope}, nil
}

var defaultProviderModels = map[string]string{
	"claude": "claude-haiku-5-5",
	"codex":  "gpt-6-luna",
	"agy":    "gemini-4-hydrogen",
}

func providerArgs(provider, model, mode string) []string {
	var args []string
	effort := "low"
	if mode == "indepth" {
		effort = "medium"
	}
	modelFlag := "--model"
	switch provider {
	case "claude":
		args = []string{"--print", "--output-format", "text", "--no-session-persistence", "--tools", "", "--effort", effort}
	case "codex":
		args = []string{"exec", "--ephemeral", "--sandbox", "read-only", "-c", "model_reasoning_effort=" + effort}
		modelFlag = "-m"
	case "agy":
		args = []string{"--print", "--output-format", "text", "--disable-slash-commands", "--effort", effort}
	}
	if model != "" {
		args = append(args, modelFlag, model)
	}
	if provider == "codex" {
		args = append(args, "-")
	}
	return args
}

// CleanCommitOutput removes wrappers and co-author trailers from CLI output.
func CleanCommitOutput(raw string) string {
	message := strings.TrimSpace(strings.ReplaceAll(raw, "\r\n", "\n"))
	for {
		lines := strings.Split(unwrapCommitOutput(message), "\n")
		kept := lines[:0]
		for _, line := range lines {
			if !strings.HasPrefix(strings.ToLower(strings.TrimSpace(line)), "co-authored-by:") {
				kept = append(kept, line)
			}
		}
		cleaned := strings.TrimSpace(strings.Join(kept, "\n"))
		if cleaned == message {
			return cleaned
		}
		message = cleaned
	}
}

func unwrapCommitOutput(message string) string {
	const fence = "```"
	if len(message) >= 2*len(fence) && strings.HasPrefix(message, fence) && strings.HasSuffix(message, fence) {
		body := message[len(fence) : len(message)-len(fence)]
		if _, rest, found := strings.Cut(body, "\n"); found {
			return rest
		}
		return body
	}
	for _, pair := range [][2]string{{"\"", "\""}, {"'", "'"}, {"“", "”"}, {"‘", "’"}} {
		if len(message) >= len(pair[0])+len(pair[1]) && strings.HasPrefix(message, pair[0]) && strings.HasSuffix(message, pair[1]) {
			return message[len(pair[0]) : len(message)-len(pair[1])]
		}
	}
	return message
}
