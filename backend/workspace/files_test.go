package workspace

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

func writeExplorerFile(t *testing.T, root, name, content string) {
	t.Helper()
	path := filepath.Join(root, name)
	if err := os.MkdirAll(filepath.Dir(path), 0755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(content), 0644); err != nil {
		t.Fatal(err)
	}
}

func TestListDirectoryVisibilityAndOrder(t *testing.T) {
	repo := t.TempDir()
	for _, path := range []string{"apple.txt", "zebra.txt", "z-dir/file", "a-dir/file", ".git/config", "node_modules/file", ".hidden", ".next/file", ".nuxt/file", "dist/file", "target/file"} {
		writeExplorerFile(t, repo, path, "x")
	}

	for _, tc := range []struct {
		name       string
		showHidden bool
		want       []string
	}{
		{"visible", false, []string{"a-dir", "z-dir", "apple.txt", "zebra.txt"}},
		{"all", true, []string{".git", ".next", ".nuxt", "a-dir", "dist", "node_modules", "target", "z-dir", ".hidden", "apple.txt", "zebra.txt"}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			entries, err := ListDirectory(t.Context(), repo, "", tc.showHidden)
			if err != nil {
				t.Fatal(err)
			}
			var got []string
			for _, entry := range entries {
				got = append(got, entry.Name)
				if entry.RelPath != entry.Name || (!entry.IsDir && entry.Size != 1) {
					t.Errorf("unexpected metadata: %+v", entry)
				}
			}
			if !reflect.DeepEqual(got, tc.want) {
				t.Errorf("entries = %v, want %v", got, tc.want)
			}
		})
	}
}

func TestListDirectoryGitIgnore(t *testing.T) {
	repo := t.TempDir()
	if out, err := exec.CommandContext(t.Context(), "git", "init", "-q", repo).CombinedOutput(); err != nil {
		t.Fatalf("git init: %v: %s", err, out)
	}
	writeExplorerFile(t, repo, ".gitignore", "src/*.log\n")
	writeExplorerFile(t, repo, "src/leading space name.log", "ignored")
	writeExplorerFile(t, repo, "src/main.go", "visible")

	visible, err := ListDirectory(t.Context(), repo, "src", false)
	if err != nil || len(visible) != 1 || visible[0].RelPath != "src/main.go" || visible[0].IsIgnored {
		t.Fatalf("visible entries = %+v, err = %v", visible, err)
	}
	all, err := ListDirectory(t.Context(), repo, "src", true)
	if err != nil || len(all) != 2 || all[0].RelPath != "src/leading space name.log" || !all[0].IsIgnored {
		t.Fatalf("all entries = %+v, err = %v", all, err)
	}
}

func TestReadFileSafeText(t *testing.T) {
	for _, tc := range []struct {
		name, content string
		lines         int
	}{
		{"utf8.go", "package café\n\n// Grüß dich", 3},
		{"terminal-newline.go", "line one\nline two\n", 2},
		{"empty.go", "", 0},
	} {
		t.Run(tc.name, func(t *testing.T) {
			repo := t.TempDir()
			writeExplorerFile(t, repo, tc.name, tc.content)
			got, err := ReadFileSafe(repo, tc.name, 0)
			if err != nil {
				t.Fatal(err)
			}
			if got.RepoPath != repo || got.RelPath != tc.name || got.Content != tc.content || got.LineCount != tc.lines ||
				got.SizeBytes != int64(len(tc.content)) || got.IsBinary || got.IsTruncated {
				t.Errorf("unexpected result: %+v", got)
			}
		})
	}
}

func TestReadFileSafeRejectsTraversal(t *testing.T) {
	repo := t.TempDir()
	for _, path := range []string{"../../etc/passwd", filepath.Join(repo, "file")} {
		got, err := ReadFileSafe(repo, path, 0)
		if got != nil || err == nil || !strings.Contains(err.Error(), "outside repository") {
			t.Errorf("ReadFileSafe(%q) = %+v, %v, want explicit rejection", path, got, err)
		}
	}
}

func TestExplorerRejectsEscapingSymlinks(t *testing.T) {
	parent := t.TempDir()
	writeExplorerFile(t, parent, "repo/inside.txt", "inside")
	writeExplorerFile(t, parent, "repo-neighbor/outside.txt", "outside")
	repo := filepath.Join(parent, "repo")
	if err := os.Symlink("../repo-neighbor", filepath.Join(repo, "outside")); err != nil {
		t.Skipf("creating a symlink: %v", err)
	}
	if err := os.Symlink("inside.txt", filepath.Join(repo, "inside-link")); err != nil {
		t.Fatal(err)
	}

	if got, err := ReadFileSafe(repo, "outside/outside.txt", 0); got != nil || err == nil {
		t.Errorf("escaping file = %+v, %v", got, err)
	}
	if got, err := ListDirectory(t.Context(), repo, "outside", true); got != nil || err == nil {
		t.Errorf("escaping directory = %+v, %v", got, err)
	}
	if got, err := ReadFileSafe(repo, "inside-link", 0); err != nil || got.Content != "inside" {
		t.Errorf("internal symlink = %+v, %v", got, err)
	}
}

func TestReadFileSafeFlagsBinary(t *testing.T) {
	for name, content := range map[string]string{"null": strings.Repeat("a", 600) + "\x00", "png": "\x89PNG\r\n\x1a\n"} {
		t.Run(name, func(t *testing.T) {
			repo := t.TempDir()
			writeExplorerFile(t, repo, name, content)
			got, err := ReadFileSafe(repo, name, 0)
			if err != nil || !got.IsBinary || got.Content != "" || got.LineCount != 0 || got.SizeBytes != int64(len(content)) {
				t.Errorf("binary result = %+v, %v", got, err)
			}
		})
	}
}

func TestReadFileSafeFlagsOversizedFiles(t *testing.T) {
	repo := t.TempDir()
	writeExplorerFile(t, repo, "large.txt", "first line\nsecond line\n")
	path := filepath.Join(repo, "large.txt")
	const largeSize = 128 << 20
	if err := os.Truncate(path, largeSize); err != nil {
		t.Fatal(err)
	}
	for _, limit := range []int64{0, 16} {
		got, err := ReadFileSafe(repo, "large.txt", limit)
		if err != nil || !got.IsTruncated || got.SizeBytes != largeSize || int64(len(got.Content)) > limit {
			t.Errorf("oversized result for limit %d = %+v, %v", limit, got, err)
		}
	}
}

func TestIndexWorkspaceFilesLimitsEachRepository(t *testing.T) {
	parent := t.TempDir()
	for _, repo := range []string{"first", "second"} {
		for _, path := range []string{".git/config", "node_modules/file", "dist/file", "src/a.go", "src/b.go"} {
			writeExplorerFile(t, parent, filepath.Join(repo, path), "x")
		}
	}
	first, second := filepath.Join(parent, "first"), filepath.Join(parent, "second")
	for range 8 {
		t.Run("concurrent", func(t *testing.T) {
			t.Parallel()
			got, err := IndexWorkspaceFiles(t.Context(), []string{first, second}, 1)
			want := []IndexedFile{{RepoPath: first, RepoName: "first", RelPath: "src/a.go"}, {RepoPath: second, RepoName: "second", RelPath: "src/a.go"}}
			if err != nil || !reflect.DeepEqual(got, want) {
				t.Errorf("index = %+v, %v, want %+v", got, err, want)
			}
		})
	}
}

func TestIndexWorkspaceFilesCancellation(t *testing.T) {
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	if _, err := IndexWorkspaceFiles(ctx, []string{t.TempDir()}, 1); err != context.Canceled {
		t.Errorf("index error = %v, want context.Canceled", err)
	}
}
