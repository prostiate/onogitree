package ai

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"
	"unicode/utf8"

	"onogitree/backend/git"
)

func TestCollectCommitContextPrefersStagedChanges(t *testing.T) {
	repo := initRepo(t)
	writeFile(t, repo, "tracked.txt", "staged text\n")
	writeFile(t, repo, "nested/pnpm-lock.yaml", "excluded lock contents\n")
	writeFile(t, repo, "nested/.env.production", "excluded staged credentials\n")
	writeFile(t, repo, "nested/binary.dat", "excluded binary payload\x00")
	writeFile(t, repo, "z.txt", "end of patch\n")
	runGit(t, repo, "add", "--", ".")
	writeFile(t, repo, "tracked.txt", "unstaged text\n")
	writeFile(t, repo, "untracked.txt", "untracked text\n")

	got, scope, err := CollectCommitContext(t.Context(), git.NewCommandRunner("git"), repo, 0)
	if err != nil || scope != "staged" {
		t.Fatalf("scope = %q, error = %v", scope, err)
	}
	assertContext(t, got, []string{"+staged text", "files changed", "+staged text\ndiff --git", "+end of patch"}, []string{
		"unstaged text", "untracked text", "pnpm-lock.yaml", ".env.production", "binary payload", "GIT binary patch", "Binary files",
	})
}

func TestCollectCommitContextIncludesWorkingTreeAndUntrackedFiles(t *testing.T) {
	repo := initRepo(t)
	writeFile(t, repo, "tracked.txt", "unstaged text\n")
	writeFile(t, repo, " leading space.txt", "untracked excerpt\n")
	writeFile(t, repo, "nested/.env", "excluded credentials\n")
	writeFile(t, repo, "nested/Cargo.lock", "excluded lock contents\n")
	writeFile(t, repo, "nested/app.min.js", "excluded minified contents\n")
	writeFile(t, repo, "nested/app.map", "excluded map contents\n")
	embedded := filepath.Join(repo, "embedded")
	if err := os.Mkdir(embedded, 0755); err != nil {
		t.Fatal(err)
	}
	runGit(t, embedded, "init", "-q")
	writeFile(t, embedded, "secret.txt", "excluded embedded repository contents\n")

	got, scope, err := CollectCommitContext(t.Context(), git.NewCommandRunner("git"), repo, 0)
	if err != nil || scope != "working-tree" {
		t.Fatalf("scope = %q, error = %v", scope, err)
	}
	assertContext(t, got, []string{"tracked.txt", "+unstaged text", "+untracked excerpt"}, []string{
		".env", "Cargo.lock", "app.min.js", "app.map", "excluded",
	})
}

func TestCollectCommitContextTruncatesAfterFiltering(t *testing.T) {
	repo := initRepo(t)
	writeFile(t, repo, ".env", strings.Repeat("secret\n", 12000))
	writeFile(t, repo, "tracked.txt", "visible text\n"+strings.Repeat("界", 24000)+"\n")
	runGit(t, repo, "add", "--", ".")
	for _, tt := range []struct{ requested, limit int }{{1, 2048}, {0, 12288}, {4096, 4096}, {99999, 65536}} {
		got, _, err := CollectCommitContext(t.Context(), git.NewCommandRunner("git"), repo, tt.requested)
		if err != nil {
			t.Fatal(err)
		}
		if len(got) > tt.limit || len(got) < tt.limit-utf8.UTFMax || !utf8.ValidString(got) {
			t.Fatalf("limit %d: got %d bytes (valid UTF-8: %t)", tt.limit, len(got), utf8.ValidString(got))
		}
		if !strings.HasSuffix(got, "\n[diff truncated]") {
			t.Fatal("missing final truncation marker")
		}
		assertContext(t, got, []string{"+visible text"}, []string{"secret"})
	}
}

func TestCollectCommitContextRejectsCleanRepository(t *testing.T) {
	repo := initRepo(t)
	_, _, err := CollectCommitContext(t.Context(), git.NewCommandRunner("git"), repo, 0)
	if err == nil || !strings.Contains(err.Error(), "no changes") {
		t.Fatalf("expected no changes error, got %v", err)
	}
}

func TestCleanCommitOutput(t *testing.T) {
	for _, tt := range []struct{ raw, want string }{
		{" \n```gitcommit\r\nfeat: add setup\r\n\r\n- Share defaults\r\n\r\n  co-authored-by: Example <example@example.test>\r\n``` \n", "feat: add setup\n\n- Share defaults"},
		{"\n\"fix: respect user's settings\"\n", "fix: respect user's settings"},
		{"```feat: add setup```", "feat: add setup"},
		{"‘feat: add setup’", "feat: add setup"},
		{"```text\nfeat: add setup\n```\nCo-Authored-By: Example <example@example.test>", "feat: add setup"},
		{"\nCo-Authored-By: Example <example@example.test>\n", ""},
	} {
		if got := CleanCommitOutput(tt.raw); got != tt.want {
			t.Errorf("CleanCommitOutput(%q) = %q, want %q", tt.raw, got, tt.want)
		}
	}
}

func TestGenerateCommitMessageProviderSelectionAndArguments(t *testing.T) {
	repo := initRepo(t)
	writeFile(t, repo, "tracked.txt", "include in prompt\n")
	gitPath, err := exec.LookPath("git")
	if err != nil {
		t.Fatal(err)
	}
	runner := git.NewCommandRunner(gitPath)
	installTestProviders(t, "claude", "codex", "agy")
	claude := []string{"--print", "--output-format", "text", "--no-session-persistence", "--tools", "", "--effort", "low"}
	claudeMedium := []string{"--print", "--output-format", "text", "--no-session-persistence", "--tools", "", "--effort", "medium"}
	codex := []string{"exec", "--ephemeral", "--sandbox", "read-only", "-c", "model_reasoning_effort=low"}
	agy := []string{"--print", "--output-format", "text", "--disable-slash-commands", "--effort", "low"}

	for _, tt := range []struct {
		name, provider, wantProvider, model, wantModel, mode string
		enabled                                              map[string]bool
		wantArgs                                             []string
	}{
		{"auto skips disabled Claude", "auto", "codex", "", "gpt-6-luna", "quick", map[string]bool{"codex": true, "agy": true}, append(slices.Clone(codex), "-m", "gpt-6-luna", "-")},
		{"empty provider prefers Claude", "", "claude", "", "claude-haiku-5-5", "quick", map[string]bool{"claude": true, "codex": true}, append(slices.Clone(claude), "--model", "claude-haiku-5-5")},
		{"Claude with override", "claude", "claude", "claude-model", "claude-model", "quick", map[string]bool{"claude": true}, append(slices.Clone(claude), "--model", "claude-model")},
		{"Claude with default in-depth uses medium effort", "claude", "claude", "", "claude-haiku-5-5", "indepth", map[string]bool{"claude": true}, append(slices.Clone(claudeMedium), "--model", "claude-haiku-5-5")},
		{"Codex with override", "codex", "codex", "codex-model", "codex-model", "quick", map[string]bool{"codex": true}, append(slices.Clone(codex), "-m", "codex-model", "-")},
		{"Codex with default", "codex", "codex", "", "gpt-6-luna", "quick", map[string]bool{"codex": true}, append(slices.Clone(codex), "-m", "gpt-6-luna", "-")},
		{"Antigravity with override", "agy", "agy", "agy-model", "agy-model", "quick", map[string]bool{"agy": true}, append(slices.Clone(agy), "--model", "agy-model")},
		{"Antigravity with default", "agy", "agy", "", "gemini-4-hydrogen", "quick", map[string]bool{"agy": true}, append(slices.Clone(agy), "--model", "gemini-4-hydrogen")},
	} {
		t.Run(tt.name, func(t *testing.T) {
			cli := testCLI(func(ctx context.Context, dir, binary string, args []string, input string) (string, error) {
				if dir != repo || filepath.Base(binary) != tt.wantProvider || !slices.Equal(args, tt.wantArgs) {
					t.Errorf("CLI invocation = dir %q, binary %q, args %q", dir, binary, args)
				}
				if deadline, ok := ctx.Deadline(); !ok || time.Until(deadline) > 45*time.Second {
					t.Error("missing 45-second provider timeout")
				}
				assertContext(t, input, []string{"Custom instructions", "include in prompt"}, nil)
				return "```\nfeat: generate a message\n```", nil
			})
			result, err := GenerateCommitMessage(t.Context(), runner, cli, GenerateCommitRequest{
				RepoPath: repo, Provider: tt.provider, EnabledProviders: tt.enabled,
				Models: map[string]string{tt.wantProvider: tt.model}, Mode: tt.mode, CustomPrompt: "Custom instructions",
			})
			if err != nil {
				t.Fatal(err)
			}
			want := GenerateCommitResult{Message: "feat: generate a message", ProviderUsed: tt.wantProvider, ModelUsed: tt.wantModel, Scope: "working-tree"}
			if *result != want {
				t.Errorf("result = %+v, want %+v", *result, want)
			}
		})
	}
}

func TestGenerateCommitMessageRejectsUnavailableProviders(t *testing.T) {
	installTestProviders(t, "codex")
	for _, tt := range []struct {
		provider, wantError string
		enabled             map[string]bool
	}{
		{"claude", "not installed", map[string]bool{"claude": true}},
		{"codex", "disabled", map[string]bool{"agy": true}},
		{"auto", "no installed and enabled", map[string]bool{"claude": true}},
	} {
		_, err := GenerateCommitMessage(t.Context(), nil, nil, GenerateCommitRequest{
			RepoPath: t.TempDir(), Provider: tt.provider, EnabledProviders: tt.enabled,
		})
		if err == nil || !strings.Contains(err.Error(), tt.wantError) {
			t.Errorf("provider %q returned %v, want %q", tt.provider, err, tt.wantError)
		}
	}
}

type testCLI func(context.Context, string, string, []string, string) (string, error)

func (run testCLI) Run(ctx context.Context, dir, binary string, args []string, stdin string) (string, error) {
	return run(ctx, dir, binary, args, stdin)
}

func installTestProviders(t *testing.T, providers ...string) {
	t.Helper()
	bin := t.TempDir()
	t.Setenv("PATH", bin)
	t.Setenv("HOME", t.TempDir())
	for _, provider := range providers {
		if err := os.WriteFile(filepath.Join(bin, provider), nil, 0755); err != nil {
			t.Fatal(err)
		}
	}
}

func initRepo(t *testing.T) string {
	t.Helper()
	repo := t.TempDir()
	t.Setenv("LC_ALL", "C")
	t.Setenv("GIT_CONFIG_GLOBAL", os.DevNull)
	t.Setenv("GIT_CONFIG_NOSYSTEM", "1")
	runGit(t, repo, "init", "-q")
	writeFile(t, repo, "tracked.txt", "original text\n")
	runGit(t, repo, "add", "tracked.txt")
	runGit(t, repo, "-c", "user.name=Test", "-c", "user.email=test@example.test", "commit", "-qm", "Initial commit")
	return repo
}

func runGit(t *testing.T, repo string, args ...string) {
	t.Helper()
	cmd := exec.CommandContext(t.Context(), "git", args...)
	cmd.Dir = repo
	if out, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("git %v: %v\n%s", args, err, out)
	}
}

func writeFile(t *testing.T, repo, name, content string) {
	t.Helper()
	path := filepath.Join(repo, filepath.FromSlash(name))
	if err := os.MkdirAll(filepath.Dir(path), 0755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(content), 0644); err != nil {
		t.Fatal(err)
	}
}

func assertContext(t *testing.T, got string, includes, excludes []string) {
	t.Helper()
	for _, want := range includes {
		if !strings.Contains(got, want) {
			t.Errorf("context missing %q", want)
		}
	}
	for _, unwanted := range excludes {
		if strings.Contains(got, unwanted) {
			t.Errorf("context includes %q", unwanted)
		}
	}
}
