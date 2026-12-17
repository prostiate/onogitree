package workspace

import (
	"os"
	"path/filepath"
	"testing"
)

func TestFileWriteCreateRenameDelete(t *testing.T) {
	repoDir := t.TempDir()

	// Create directory (including nested)
	if err := CreateDirectorySafe(repoDir, "docs/notes"); err != nil {
		t.Fatalf("CreateDirectorySafe failed: %v", err)
	}
	if _, err := os.Stat(filepath.Join(repoDir, "docs", "notes")); err != nil {
		t.Fatalf("expected directory to exist: %v", err)
	}

	// Create new file
	if err := CreateFileSafe(repoDir, "docs/notes/hello.md"); err != nil {
		t.Fatalf("CreateFileSafe failed: %v", err)
	}
	// Creating existing file must fail
	if err := CreateFileSafe(repoDir, "docs/notes/hello.md"); err == nil {
		t.Fatalf("expected error when creating already-existing file")
	}

	// Write file content
	res, err := WriteFileSafe(repoDir, "docs/notes/hello.md", "# Hello\nWorld\n")
	if err != nil {
		t.Fatalf("WriteFileSafe failed: %v", err)
	}
	if res.LineCount != 2 || res.Content != "# Hello\nWorld\n" {
		t.Fatalf("unexpected write result: %+v", res)
	}

	// Rename file
	if err := RenamePathSafe(repoDir, "docs/notes/hello.md", "docs/notes/greeting.md"); err != nil {
		t.Fatalf("RenamePathSafe failed: %v", err)
	}
	if _, err := os.Stat(filepath.Join(repoDir, "docs", "notes", "greeting.md")); err != nil {
		t.Fatalf("expected renamed file to exist: %v", err)
	}

	// Delete directory recursively
	if err := DeletePathSafe(repoDir, "docs/notes"); err != nil {
		t.Fatalf("DeletePathSafe failed: %v", err)
	}
	if _, err := os.Stat(filepath.Join(repoDir, "docs", "notes")); !os.IsNotExist(err) {
		t.Fatalf("expected deleted directory to be gone")
	}

	// Block .git mutations and traversal
	if _, err := WriteFileSafe(repoDir, ".git/config", "bad"); err == nil {
		t.Fatalf("expected .git write to be rejected")
	}
	if err := CreateFileSafe(repoDir, "../escape.txt"); err == nil {
		t.Fatalf("expected traversal create to be rejected")
	}
	if err := DeletePathSafe(repoDir, "."); err == nil {
		t.Fatalf("expected deleting repo root to be rejected")
	}
}
