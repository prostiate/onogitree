package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/wailsapp/wails/v2/pkg/runtime"
	"onogitree/backend/db"
)

// PortableWorkspaceFile is the JSON format for .onogitree-workspace files.
type PortableWorkspaceFile struct {
	Version      int      `json:"version"`
	Name         string   `json:"name"`
	Repositories []string `json:"repositories"`
}

// ListWorkspaces returns all saved workspaces with their configured repositories.
func (a *App) ListWorkspaces() ([]db.WorkspaceRecord, error) {
	if a.store == nil {
		return []db.WorkspaceRecord{}, nil
	}
	return a.store.ListWorkspaces()
}

// CreateWorkspace creates and activates a new empty workspace.
func (a *App) CreateWorkspace(name string) (*db.WorkspaceRecord, error) {
	if a.store == nil {
		return nil, errors.New("workspace database unavailable")
	}
	return a.store.CreateWorkspace(name, nil, true)
}

// SaveWorkspaceAs clones the currently active workspace's repositories into a new named workspace and activates it.
func (a *App) SaveWorkspaceAs(name string) (*db.WorkspaceRecord, error) {
	if a.store == nil {
		return nil, errors.New("workspace database unavailable")
	}
	current, err := a.store.GetActiveWorkspace()
	if err != nil {
		return nil, err
	}
	paths := make([]string, 0, len(current.Repos))
	for _, r := range current.Repos {
		paths = append(paths, r.Path)
	}
	return a.store.CreateWorkspace(name, paths, true)
}

// SwitchWorkspace activates a saved workspace by ID.
func (a *App) SwitchWorkspace(workspaceID string) (*db.WorkspaceRecord, error) {
	if a.store == nil {
		return nil, errors.New("workspace database unavailable")
	}
	return a.store.SwitchWorkspace(workspaceID)
}

// RenameWorkspace renames a saved workspace.
func (a *App) RenameWorkspace(workspaceID, newName string) error {
	if a.store == nil {
		return errors.New("workspace database unavailable")
	}
	return a.store.RenameWorkspace(workspaceID, newName)
}

// DeleteWorkspace removes a saved workspace.
func (a *App) DeleteWorkspace(workspaceID string) error {
	if a.store == nil {
		return errors.New("workspace database unavailable")
	}
	return a.store.DeleteWorkspace(workspaceID)
}

// CloseWorkspace closes the active workspace without deleting any saved workspaces.
func (a *App) CloseWorkspace() error {
	if a.store == nil {
		return nil
	}
	return a.store.DeactivateAllWorkspaces()
}

// ExportWorkspaceFile saves the given (or active) workspace to a portable .onogitree-workspace JSON file.
func (a *App) ExportWorkspaceFile(workspaceID string) (string, error) {
	if a.store == nil {
		return "", errors.New("workspace database unavailable")
	}
	var target *db.WorkspaceRecord
	if workspaceID == "" {
		ws, err := a.store.GetActiveWorkspace()
		if err != nil {
			return "", err
		}
		target = ws
	} else {
		list, err := a.store.ListWorkspaces()
		if err != nil {
			return "", err
		}
		for i := range list {
			if list[i].ID == workspaceID {
				target = &list[i]
				break
			}
		}
	}
	if target == nil || target.ID == "" {
		return "", errors.New("no active workspace to export")
	}

	safeName := strings.NewReplacer("/", "-", "\\", "-", " ", "-").Replace(strings.ToLower(strings.TrimSpace(target.Name)))
	if safeName == "" {
		safeName = "workspace"
	}
	dest, err := runtime.SaveFileDialog(a.ctx, runtime.SaveDialogOptions{
		Title:           "Save OnoGitTree Workspace File",
		DefaultFilename: safeName + ".onogitree-workspace",
		Filters: []runtime.FileFilter{
			{DisplayName: "OnoGitTree Workspace (*.onogitree-workspace)", Pattern: "*.onogitree-workspace;*.json"},
		},
	})
	if err != nil || dest == "" {
		return "", err
	}

	payload := PortableWorkspaceFile{
		Version:      1,
		Name:         target.Name,
		Repositories: make([]string, 0, len(target.Repos)),
	}
	for _, r := range target.Repos {
		payload.Repositories = append(payload.Repositories, r.Path)
	}
	data, err := json.MarshalIndent(payload, "", "  ")
	if err != nil {
		return "", err
	}
	if err := os.WriteFile(dest, append(data, '\n'), 0o644); err != nil {
		return "", fmt.Errorf("write workspace file: %w", err)
	}
	return dest, nil
}

// ImportWorkspaceFile opens a .onogitree-workspace JSON file and loads it as an active saved workspace.
func (a *App) ImportWorkspaceFile() (*db.WorkspaceRecord, error) {
	if a.store == nil {
		return nil, errors.New("workspace database unavailable")
	}
	src, err := runtime.OpenFileDialog(a.ctx, runtime.OpenDialogOptions{
		Title: "Open OnoGitTree Workspace File",
		Filters: []runtime.FileFilter{
			{DisplayName: "OnoGitTree Workspace (*.onogitree-workspace)", Pattern: "*.onogitree-workspace;*.json"},
		},
	})
	if err != nil || src == "" {
		return nil, err
	}
	data, err := os.ReadFile(src)
	if err != nil {
		return nil, fmt.Errorf("read workspace file: %w", err)
	}
	var payload PortableWorkspaceFile
	if err := json.Unmarshal(data, &payload); err != nil {
		return nil, fmt.Errorf("invalid workspace file: %w", err)
	}
	name := strings.TrimSpace(payload.Name)
	if name == "" {
		name = strings.TrimSuffix(filepath.Base(src), filepath.Ext(src))
	}
	return a.store.CreateWorkspace(name, payload.Repositories, true)
}
