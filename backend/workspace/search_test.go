package workspace

import (
	"os"
	"path/filepath"
	"testing"
)

func TestSearchAndReplaceWorkspace(t *testing.T) {
	repo := t.TempDir()
	if err := os.WriteFile(filepath.Join(repo, "hello.ts"), []byte("const greet = 'Hello World';\nconst other = 'hello';\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(repo, "binary.bin"), []byte("hello\x00world"), 0o644); err != nil {
		t.Fatal(err)
	}

	res, err := SearchWorkspace(t.Context(), SearchRequest{
		RepoPaths:     []string{repo},
		Query:         "hello",
		CaseSensitive: false,
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(res.Matches) != 2 {
		t.Fatalf("got %d matches, want 2 (binary must be skipped): %+v", len(res.Matches), res.Matches)
	}

	caseRes, err := SearchWorkspace(t.Context(), SearchRequest{
		RepoPaths:     []string{repo},
		Query:         "Hello",
		CaseSensitive: true,
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(caseRes.Matches) != 1 || caseRes.Matches[0].Line != 1 {
		t.Fatalf("case-sensitive matches = %+v, want 1 match on line 1", caseRes.Matches)
	}

	rep, err := ReplaceInWorkspace(t.Context(), ReplaceRequest{
		RepoPaths:     []string{repo},
		RelPath:       "hello.ts",
		Query:         "Hello",
		Replacement:   "Hi",
		CaseSensitive: true,
	})
	if err != nil {
		t.Fatal(err)
	}
	if rep.FilesModified != 1 || rep.ReplacementsCount != 1 {
		t.Fatalf("replace result = %+v, want 1 file & 1 replacement", rep)
	}
	updated, err := os.ReadFile(filepath.Join(repo, "hello.ts"))
	if err != nil {
		t.Fatal(err)
	}
	if string(updated) != "const greet = 'Hi World';\nconst other = 'hello';\n" {
		t.Fatalf("updated content = %q", string(updated))
	}
}

func TestSearchWorkspace_ConcurrentDeterministicOrderAndCRLF(t *testing.T) {
	repo := t.TempDir()
	for _, name := range []string{"a.txt", "b.txt", "c.txt", "d.txt"} {
		content := "first\r\nmatch_" + name + "\r\nmatch_again\r\n"
		if err := os.WriteFile(filepath.Join(repo, name), []byte(content), 0o644); err != nil {
			t.Fatal(err)
		}
	}

	res, err := SearchWorkspace(t.Context(), SearchRequest{
		RepoPaths:     []string{repo},
		Query:         "match_",
		CaseSensitive: true,
		MaxMatches:    5,
	})
	if err != nil {
		t.Fatal(err)
	}
	if !res.Truncated || len(res.Matches) != 5 {
		t.Fatalf("got %d matches (truncated=%v), want 5 truncated matches", len(res.Matches), res.Truncated)
	}
	if res.Matches[0].RelPath != "a.txt" || res.Matches[0].Line != 2 || res.Matches[0].LineText != "match_a.txt" {
		t.Fatalf("unexpected first match: %+v", res.Matches[0])
	}
	if res.Matches[2].RelPath != "b.txt" || res.Matches[4].RelPath != "c.txt" {
		t.Fatalf("matches not in deterministic file order: %+v", res.Matches)
	}
}
