package db

import (
	"path/filepath"
	"testing"
)

func TestWorkspaceLifecycle(t *testing.T) {
	store, err := NewStore(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer store.Close()

	// Fresh DB initializes Default Workspace.
	active, err := store.GetActiveWorkspace()
	if err != nil || active.ID != "default" || !active.IsActive {
		t.Fatalf("initial active workspace = %+v, err = %v", active, err)
	}

	// Create a second workspace with repos (Save As).
	work, err := store.CreateWorkspace("Work Services", []string{"/tmp/repo-a", "/tmp/repo-b", "/tmp/repo-a"}, true)
	if err != nil {
		t.Fatal(err)
	}
	if !work.IsActive || len(work.Repos) != 2 {
		t.Fatalf("created workspace = %+v, want active with 2 deduplicated repos", work)
	}

	list, err := store.ListWorkspaces()
	if err != nil || len(list) != 2 {
		t.Fatalf("ListWorkspaces() = %+v, err = %v", list, err)
	}

	// Rename works.
	if err := store.RenameWorkspace(work.ID, "Backend Team"); err != nil {
		t.Fatal(err)
	}
	active, err = store.GetActiveWorkspace()
	if err != nil || active.Name != "Backend Team" {
		t.Fatalf("after rename active = %+v, err = %v", active, err)
	}

	// Close workspace keeps saved workspaces intact and returns inactive empty workspace.
	if err := store.DeactivateAllWorkspaces(); err != nil {
		t.Fatal(err)
	}
	closed, err := store.GetActiveWorkspace()
	if err != nil || closed.ID != "" || closed.IsActive {
		t.Fatalf("after close active = %+v, err = %v", closed, err)
	}

	// Switch back to saved workspace.
	reopened, err := store.SwitchWorkspace(work.ID)
	if err != nil || reopened.ID != work.ID || len(reopened.Repos) != 2 {
		t.Fatalf("after switch active = %+v, err = %v", reopened, err)
	}

	// Delete workspace removes it cleanly.
	if err := store.DeleteWorkspace(work.ID); err != nil {
		t.Fatal(err)
	}
	remaining, err := store.ListWorkspaces()
	if err != nil || len(remaining) != 1 {
		t.Fatalf("remaining workspaces = %+v, err = %v", remaining, err)
	}
}
