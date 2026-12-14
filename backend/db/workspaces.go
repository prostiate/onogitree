package db

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"path/filepath"
	"strings"
)

func newWorkspaceID() string {
	var buf [8]byte
	if _, err := rand.Read(buf[:]); err != nil {
		return "ws-fallback"
	}
	return "ws-" + hex.EncodeToString(buf[:])
}

// ListWorkspaces returns all saved workspaces with their repositories.
func (s *Store) ListWorkspaces() ([]WorkspaceRecord, error) {
	rows, err := s.db.Query("SELECT id, name, is_active FROM workspaces ORDER BY is_active DESC, created_at ASC, name ASC")
	if err != nil {
		return nil, fmt.Errorf("failed to list workspaces: %w", err)
	}
	defer rows.Close()

	list := make([]WorkspaceRecord, 0)
	for rows.Next() {
		var ws WorkspaceRecord
		var isActive int
		if err := rows.Scan(&ws.ID, &ws.Name, &isActive); err != nil {
			return nil, err
		}
		ws.IsActive = isActive == 1
		list = append(list, ws)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	for i := range list {
		repos, err := s.GetRepositories(list[i].ID)
		if err != nil {
			return nil, err
		}
		list[i].Repos = repos
	}
	return list, nil
}

// CreateWorkspace creates a new named workspace, optionally populated with repoPaths, and activates it if requested.
func (s *Store) CreateWorkspace(name string, repoPaths []string, activate bool) (*WorkspaceRecord, error) {
	trimmed := strings.TrimSpace(name)
	if trimmed == "" {
		return nil, errors.New("workspace name is required")
	}

	tx, err := s.db.Begin()
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	if activate {
		if _, err := tx.Exec("UPDATE workspaces SET is_active = 0"); err != nil {
			return nil, err
		}
	}

	id := newWorkspaceID()
	isActiveInt := 0
	if activate {
		isActiveInt = 1
	}
	if _, err := tx.Exec("INSERT INTO workspaces (id, name, is_active) VALUES (?, ?, ?)", id, trimmed, isActiveInt); err != nil {
		return nil, err
	}

	seen := make(map[string]struct{}, len(repoPaths))
	repos := make([]RepositoryRecord, 0, len(repoPaths))
	for i, rawPath := range repoPaths {
		clean := filepath.Clean(strings.TrimSpace(rawPath))
		if clean == "" || clean == "." {
			continue
		}
		if _, dup := seen[clean]; dup {
			continue
		}
		seen[clean] = struct{}{}
		repoID := fmt.Sprintf("%s::%s", id, clean)
		repoName := filepath.Base(clean)
		if _, err := tx.Exec(
			"INSERT INTO repositories (id, workspace_id, path, name, is_pinned, sort_order, auto_fetch) VALUES (?, ?, ?, ?, 0, ?, 1)",
			repoID, id, clean, repoName, i,
		); err != nil {
			return nil, err
		}
		repos = append(repos, RepositoryRecord{
			ID:        repoID,
			Path:      clean,
			Name:      repoName,
			SortOrder: i,
			AutoFetch: true,
		})
	}

	if err := tx.Commit(); err != nil {
		return nil, err
	}

	return &WorkspaceRecord{
		ID:       id,
		Name:     trimmed,
		IsActive: activate,
		Repos:    repos,
	}, nil
}

// SwitchWorkspace activates the specified workspace and returns it with its repositories.
func (s *Store) SwitchWorkspace(workspaceID string) (*WorkspaceRecord, error) {
	tx, err := s.db.Begin()
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }()

	var exists int
	if err := tx.QueryRow("SELECT COUNT(*) FROM workspaces WHERE id = ?", workspaceID).Scan(&exists); err != nil {
		return nil, err
	}
	if exists == 0 {
		return nil, fmt.Errorf("workspace %q not found", workspaceID)
	}
	if _, err := tx.Exec("UPDATE workspaces SET is_active = 0"); err != nil {
		return nil, err
	}
	if _, err := tx.Exec("UPDATE workspaces SET is_active = 1 WHERE id = ?", workspaceID); err != nil {
		return nil, err
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return s.GetActiveWorkspace()
}

// RenameWorkspace updates a workspace's display name.
func (s *Store) RenameWorkspace(workspaceID, newName string) error {
	trimmed := strings.TrimSpace(newName)
	if trimmed == "" {
		return errors.New("workspace name is required")
	}
	res, err := s.db.Exec("UPDATE workspaces SET name = ? WHERE id = ?", trimmed, workspaceID)
	if err != nil {
		return err
	}
	n, _ := res.RowsAffected()
	if n == 0 {
		return fmt.Errorf("workspace %q not found", workspaceID)
	}
	return nil
}

// DeleteWorkspace removes a workspace and its repository links.
func (s *Store) DeleteWorkspace(workspaceID string) error {
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()

	if _, err := tx.Exec("DELETE FROM repositories WHERE workspace_id = ?", workspaceID); err != nil {
		return err
	}
	if _, err := tx.Exec("DELETE FROM workspaces WHERE id = ?", workspaceID); err != nil {
		return err
	}
	return tx.Commit()
}

// DeactivateAllWorkspaces closes the active workspace without deleting any saved workspaces.
func (s *Store) DeactivateAllWorkspaces() error {
	_, err := s.db.Exec("UPDATE workspaces SET is_active = 0")
	return err
}
