package github

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"time"

	"onogitree/backend/git"
	"onogitree/backend/system"
)

const (
	githubHost     = "github.com"
	commandTimeout = 30 * time.Second
)

var gitHubRemotePattern = regexp.MustCompile(`^(?i:https://github\.com/|git@github\.com:)([A-Za-z0-9_-]+)/([A-Za-z0-9_.-]+)$`)

// GHRunner executes GitHub CLI commands with the given working directory and arguments.
type GHRunner interface {
	RunGH(ctx context.Context, dir string, args ...string) (string, error)
}

// GHCommandRunner executes the system GitHub CLI.
type GHCommandRunner struct {
	ghPath  string
	timeout time.Duration
}

// NewGHCommandRunner defaults to ~/.local/bin/gh (if present) before falling back to gh on PATH.
// Desktop taskbar launchers often omit ~/.local/bin from PATH, which would otherwise pick up an older system gh.
func NewGHCommandRunner(ghPath string) *GHCommandRunner {
	if ghPath == "" {
		ghPath = resolveGHBinary()
	}
	return &GHCommandRunner{ghPath: ghPath, timeout: commandTimeout}
}

func resolveGHBinary() string {
	if runtime.GOOS == "windows" {
		if path, err := exec.LookPath("gh"); err == nil {
			return path
		}
		if pf := os.Getenv("ProgramFiles"); pf != "" {
			candidate := filepath.Join(pf, "GitHub CLI", "gh.exe")
			if info, err := os.Stat(candidate); err == nil && !info.IsDir() {
				return candidate
			}
		}
		return "gh"
	}

	if home, err := os.UserHomeDir(); err == nil && home != "" {
		localBin := filepath.Join(home, ".local", "bin", "gh")
		if info, statErr := os.Stat(localBin); statErr == nil && !info.IsDir() {
			return localBin
		}
	}
	if runtime.GOOS == "darwin" {
		for _, candidate := range []string{"/opt/homebrew/bin/gh", "/usr/local/bin/gh"} {
			if info, err := os.Stat(candidate); err == nil && !info.IsDir() {
				return candidate
			}
		}
	}
	return "gh"
}

// RunGH returns stdout verbatim so callers can consume JSON or diffs.
func (r *GHCommandRunner) RunGH(ctx context.Context, dir string, args ...string) (string, error) {
	ctx, cancel := context.WithTimeout(ctx, r.timeout)
	defer cancel()

	cmd := exec.CommandContext(ctx, r.ghPath, args...)
	system.ConfigureHiddenCommand(cmd)
	cmd.Dir = dir
	cmd.WaitDelay = time.Second
	cmd.Env = append(cmd.Environ(),
		"GH_PROMPT_DISABLED=1",
		"GH_PAGER=cat",
		"GIT_TERMINAL_PROMPT=0",
		"GIT_SSH_COMMAND=ssh -o BatchMode=yes",
	)
	var stdout bytes.Buffer
	cmd.Stdout = &stdout

	if err := cmd.Run(); err != nil {
		if ctx.Err() != nil {
			return "", fmt.Errorf("gh command: %w", ctx.Err())
		}
		// Command arguments and stderr can contain sensitive user data.
		return "", fmt.Errorf("gh command failed: %w", err)
	}
	return stdout.String(), nil
}

// Client resolves local repositories and accesses GitHub through the CLI.
type Client struct {
	gitRunner git.Runner
	ghRunner  GHRunner
}

// NewClient initializes a client with its Git and GitHub CLI runners.
func NewClient(gitRunner git.Runner, ghRunner GHRunner) *Client {
	return &Client{gitRunner: gitRunner, ghRunner: ghRunner}
}

// ParseGitHubRemote extracts the owner and repository from a github.com remote.
func ParseGitHubRemote(remoteURL string) (owner string, repo string, ok bool) {
	match := gitHubRemotePattern.FindStringSubmatch(strings.TrimSpace(remoteURL))
	if match == nil {
		return "", "", false
	}
	repo = strings.TrimSuffix(match[2], ".git")
	if repo == "" || repo == "." || repo == ".." {
		return "", "", false
	}
	return match[1], repo, true
}

// CheckAuth reports the status of the active account for github.com.
// It uses the structured auth status output available since GitHub CLI 2.81.0.
func (c *Client) CheckAuth(ctx context.Context) (GHAuthStatus, error) {
	output, err := c.ghRunner.RunGH(ctx, "", "auth", "status", "--hostname", githubHost, "--json", "hosts")
	if errors.Is(err, exec.ErrNotFound) || errors.Is(err, fs.ErrNotExist) {
		return GHAuthStatus{}, nil
	}

	status := GHAuthStatus{Installed: true}
	switch {
	case errors.Is(err, context.Canceled):
		return status, fmt.Errorf("check GitHub CLI authentication: %w", context.Canceled)
	case errors.Is(err, context.DeadlineExceeded):
		return status, fmt.Errorf("check GitHub CLI authentication: %w", context.DeadlineExceeded)
	case err != nil:
		return status, errors.New("could not check GitHub CLI authentication")
	}

	// Decode only the fields needed by the UI. Parsing errors can quote raw input.
	var response struct {
		Hosts map[string][]struct {
			Active bool   `json:"active"`
			Login  string `json:"login"`
			State  string `json:"state"`
		} `json:"hosts"`
	}
	if err := json.Unmarshal([]byte(output), &response); err != nil || response.Hosts == nil {
		return status, errors.New("invalid GitHub CLI authentication response")
	}
	for _, account := range response.Hosts[githubHost] {
		if account.Active && account.State == "success" && account.Login != "" {
			status.Authenticated = true
			status.Username = account.Login
			break
		}
	}
	return status, nil
}

// ResolveRepoSlug looks up origin and skips repositories without a github.com remote.
func (c *Client) ResolveRepoSlug(ctx context.Context, repoPath string) (owner string, repo string, ok bool) {
	if repoPath == "" {
		return "", "", false
	}
	ctx, cancel := context.WithTimeout(ctx, commandTimeout)
	defer cancel()

	remoteURL, err := c.gitRunner.RunBatch(ctx, repoPath, "remote", "get-url", "origin")
	if err != nil {
		return "", "", false
	}
	return ParseGitHubRemote(remoteURL)
}
