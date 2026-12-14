package github

import (
	"context"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"

	"onogitree/backend/git"
)

func TestResolveGHBinaryPrefersLocalBin(t *testing.T) {
	home := t.TempDir()
	t.Setenv("HOME", home)
	if got := resolveGHBinary(); got != "gh" {
		t.Fatalf("resolveGHBinary() without ~/.local/bin/gh = %q, want gh", got)
	}
	localBin := filepath.Join(home, ".local", "bin", "gh")
	if err := os.MkdirAll(filepath.Dir(localBin), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(localBin, []byte("#!/bin/sh\n"), 0o755); err != nil {
		t.Fatal(err)
	}
	if got := resolveGHBinary(); got != localBin {
		t.Fatalf("resolveGHBinary() with ~/.local/bin/gh = %q, want %q", got, localBin)
	}
}

func TestParseGitHubRemote(t *testing.T) {
	for _, remote := range []string{
		"https://github.com/octo-org/hello.world",
		"https://github.com/octo-org/hello.world.git",
		"git@github.com:octo-org/hello.world",
		"git@github.com:octo-org/hello.world.git",
	} {
		t.Run(remote, func(t *testing.T) {
			owner, repo, ok := ParseGitHubRemote(remote)
			if !ok || owner != "octo-org" || repo != "hello.world" {
				t.Fatalf("ParseGitHubRemote() = (%q, %q, %t), want (octo-org, hello.world, true)", owner, repo, ok)
			}
		})
	}
}

func TestParseGitHubRemoteRejectsUnsupportedRemotes(t *testing.T) {
	for _, remote := range []string{
		"https://gitlab.com/octo-org/hello.git",
		"git@gitlab.com:octo-org/hello.git",
		"https://github.com.example/octo-org/hello.git",
		"https://github.com@other.example/octo-org/hello.git",
		"/var/git/github.com/octo-org/hello.git",
		"file:///home/git/hello.git",
		"../hello.git",
		"C:/repos/hello.git",
		"https://github.com/octo-org/hello/tree/main",
		"https://github.com/octo-org/hello?foo=bar",
		"git@github.com:octo-org/..",
		"git@github.com:octo-org/",
		"",
	} {
		t.Run(remote, func(t *testing.T) {
			owner, repo, ok := ParseGitHubRemote(remote)
			if ok || owner != "" || repo != "" {
				t.Fatalf("ParseGitHubRemote() = (%q, %q, %t), want empty slug and false", owner, repo, ok)
			}
		})
	}
}

func TestResolveRepoSlugUsesOrigin(t *testing.T) {
	runner := git.NewCommandRunner("")
	client := NewClient(runner, NewGHCommandRunner(""))
	for _, tc := range []struct {
		name   string
		origin string
		ok     bool
	}{
		{"GitHub", "git@github.com:octo-org/hello.git", true},
		{"GitLab", "https://gitlab.com/octo-org/hello.git", false},
		{"local", "../hello.git", false},
		{"missing origin", "", false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			dir := t.TempDir()
			runGit(t, runner, dir, "init")
			runGit(t, runner, dir, "remote", "add", "upstream", "https://github.com/other/other.git")
			if tc.origin != "" {
				runGit(t, runner, dir, "remote", "add", "origin", tc.origin)
			}

			owner, repo, ok := client.ResolveRepoSlug(context.Background(), dir)
			if tc.ok {
				if !ok || owner != "octo-org" || repo != "hello" {
					t.Fatalf("ResolveRepoSlug() = (%q, %q, %t), want (octo-org, hello, true)", owner, repo, ok)
				}
			} else if ok || owner != "" || repo != "" {
				t.Fatalf("ResolveRepoSlug() = (%q, %q, %t), want empty slug and false", owner, repo, ok)
			}
		})
	}
}

func runGit(t *testing.T, runner git.Runner, dir string, args ...string) {
	t.Helper()
	if _, err := runner.RunBatch(context.Background(), dir, args...); err != nil {
		t.Fatalf("git %v: %v", args, err)
	}
}

func TestCheckAuth(t *testing.T) {
	const tokenFixture = "synthetic-auth-secret"
	for _, tc := range []struct {
		name string
		body string
		want GHAuthStatus
		err  bool
	}{
		{
			name: "active GitHub login with secret on stdout and stderr",
			body: `printf '%s\n' '{"hosts":{"github.com":[{"state":"success","active":false,"host":"github.com","login":"other","tokenSource":"keyring","gitProtocol":"https"},{"state":"success","active":true,"host":"github.com","login":"octocat","tokenSource":"GH_TOKEN","token":"` + tokenFixture + `","gitProtocol":"https"}]}}'
printf '%s\n' '` + tokenFixture + `' >&2`,
			want: GHAuthStatus{Installed: true, Authenticated: true, Username: "octocat"},
		},
		{
			name: "no accounts",
			body: `printf '%s\n' '{"hosts":{}}'`,
			want: GHAuthStatus{Installed: true},
		},
		{
			name: "invalid active account with valid inactive account",
			body: `printf '%s\n' '{"hosts":{"github.com":[{"state":"error","active":true,"host":"github.com","login":"octocat","error":"invalid ` + tokenFixture + `","tokenSource":"keyring","gitProtocol":"https"},{"state":"success","active":false,"host":"github.com","login":"other","tokenSource":"keyring","gitProtocol":"https"}]}}'`,
			want: GHAuthStatus{Installed: true},
		},
		{
			name: "fatal command failure",
			body: `printf '%s\n' '` + tokenFixture + `'
printf '%s\n' '` + tokenFixture + `' >&2
exit 1`,
			want: GHAuthStatus{Installed: true},
			err:  true,
		},
		{
			name: "unexpected response",
			body: `printf '%s\n' '` + tokenFixture + `'`,
			want: GHAuthStatus{Installed: true},
			err:  true,
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			ghPath := writeGHFixture(t, `[ "$#" -eq 6 ] && [ "$*" = 'auth status --hostname github.com --json hosts' ] || exit 20`+"\n"+tc.body)
			client := NewClient(git.NewCommandRunner(""), NewGHCommandRunner(ghPath))
			got, err := client.CheckAuth(context.Background())
			if strings.Contains(fmt.Sprint(got, err), tokenFixture) {
				t.Fatal("auth status exposed a secret")
			}
			if got != tc.want || (err != nil) != tc.err {
				t.Fatalf("CheckAuth() = (%+v, %v), want (%+v, error=%t)", got, err, tc.want, tc.err)
			}
		})
	}
}

func TestCheckAuthMissingCLI(t *testing.T) {
	client := NewClient(git.NewCommandRunner(""), NewGHCommandRunner(filepath.Join(t.TempDir(), "not-installed")))
	got, err := client.CheckAuth(context.Background())
	if err != nil || got != (GHAuthStatus{}) {
		t.Fatalf("CheckAuth() = (%+v, %v), want uninstalled status without error", got, err)
	}
}

func TestRunGHUsesWorkingDirLiteralArgumentsAndNonInteractiveEnvironment(t *testing.T) {
	t.Setenv("GIT_TERMINAL_PROMPT", "1")
	t.Setenv("GIT_SSH_COMMAND", "ssh")
	ghPath := writeGHFixture(t, `
[ "$#" -eq 1 ] || exit 20
[ "$GH_PROMPT_DISABLED" = 1 ] || exit 21
[ "$GH_PAGER" = cat ] || exit 22
[ "$GIT_TERMINAL_PROMPT" = 0 ] || exit 23
[ "$GIT_SSH_COMMAND" = "ssh -o BatchMode=yes" ] || exit 24
[ -f expected-cwd ] || exit 25
printf '%s\n' "$1"
printf '%s\n' 'stderr must not contaminate stdout' >&2
`)
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "expected-cwd"), nil, 0600); err != nil {
		t.Fatal(err)
	}
	const literal = "title with spaces; $(exit 26)"
	got, err := NewGHCommandRunner(ghPath).RunGH(context.Background(), dir, literal)
	if err != nil || got != literal+"\n" {
		t.Fatalf("RunGH() = (%q, %v), want verbatim stdout", got, err)
	}
}

func TestRunGHEnforcesTimeout(t *testing.T) {
	sleepPath, err := exec.LookPath("sleep")
	if err != nil {
		t.Skip("sleep executable unavailable")
	}
	ghPath := writeGHFixture(t, "exec "+sleepPath+" 3")
	runner := NewGHCommandRunner(ghPath)
	runner.timeout = 50 * time.Millisecond
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()

	_, err = runner.RunGH(ctx, "")
	if !errors.Is(err, context.DeadlineExceeded) || ctx.Err() != nil {
		t.Fatalf("RunGH() error = %v, parent error = %v, want runner deadline before parent", err, ctx.Err())
	}
}

func TestRunGHHonorsCallerCancellation(t *testing.T) {
	ghPath := writeGHFixture(t, "exit 0")
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	_, err := NewGHCommandRunner(ghPath).RunGH(ctx, "")
	if !errors.Is(err, context.Canceled) {
		t.Fatalf("RunGH() error = %v, want context.Canceled", err)
	}
}

func writeGHFixture(t *testing.T, body string) string {
	t.Helper()
	if runtime.GOOS == "windows" {
		t.Skip("fixture needs POSIX shell")
	}
	path := filepath.Join(t.TempDir(), "gh")
	if err := os.WriteFile(path, []byte("#!/bin/sh\n"+body+"\n"), 0700); err != nil {
		t.Fatal(err)
	}
	return path
}
