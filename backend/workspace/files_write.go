package workspace

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

func validateMutableRelPath(relPath string) (string, error) {
	trimmed := strings.TrimSpace(relPath)
	if trimmed == "" {
		return "", errors.New("path cannot be empty")
	}
	clean, err := cleanRepoRelativePath(filepath.FromSlash(trimmed))
	if err != nil {
		return "", err
	}
	if clean == "." || clean == "" {
		return "", errors.New("cannot modify repository root")
	}
	parts := strings.Split(filepath.ToSlash(clean), "/")
	for _, part := range parts {
		if part == ".git" {
			return "", errors.New("modifying .git internals is not allowed")
		}
	}
	return clean, nil
}

// WriteFileSafe writes UTF-8 text content to a file strictly inside repoPath.
func WriteFileSafe(repoPath, relPath, content string) (*FileContentResult, error) {
	clean, err := validateMutableRelPath(relPath)
	if err != nil {
		return nil, err
	}
	root, err := os.OpenRoot(repoPath)
	if err != nil {
		return nil, err
	}
	defer root.Close()

	mode := os.FileMode(0o644)
	if info, statErr := root.Stat(clean); statErr == nil {
		if info.IsDir() {
			return nil, fmt.Errorf("%q is a directory", relPath)
		}
		mode = info.Mode().Perm()
	}

	if dir := filepath.Dir(clean); dir != "." && dir != "" {
		if err := mkdirAllInRoot(root, dir); err != nil {
			return nil, err
		}
	}

	file, err := root.OpenFile(clean, os.O_WRONLY|os.O_CREATE|os.O_TRUNC, mode)
	if err != nil {
		return nil, fmt.Errorf("write file %q: %w", relPath, err)
	}
	if _, err := file.WriteString(content); err != nil {
		_ = file.Close()
		return nil, fmt.Errorf("write file %q: %w", relPath, err)
	}
	if err := file.Close(); err != nil {
		return nil, err
	}

	return ReadFileSafe(repoPath, filepath.ToSlash(clean), defaultReadLimit)
}

// CreateFileSafe creates an empty file strictly inside repoPath, failing if it already exists.
func CreateFileSafe(repoPath, relPath string) error {
	clean, err := validateMutableRelPath(relPath)
	if err != nil {
		return err
	}
	root, err := os.OpenRoot(repoPath)
	if err != nil {
		return err
	}
	defer root.Close()

	if dir := filepath.Dir(clean); dir != "." && dir != "" {
		if err := mkdirAllInRoot(root, dir); err != nil {
			return err
		}
	}
	file, err := root.OpenFile(clean, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o644)
	if err != nil {
		return fmt.Errorf("create file %q: %w", relPath, err)
	}
	return file.Close()
}

// CreateDirectorySafe creates a directory (and missing parents) strictly inside repoPath.
func CreateDirectorySafe(repoPath, relPath string) error {
	clean, err := validateMutableRelPath(relPath)
	if err != nil {
		return err
	}
	root, err := os.OpenRoot(repoPath)
	if err != nil {
		return err
	}
	defer root.Close()
	return mkdirAllInRoot(root, clean)
}

// RenamePathSafe renames or moves a file or directory strictly inside repoPath.
func RenamePathSafe(repoPath, oldRelPath, newRelPath string) error {
	oldClean, err := validateMutableRelPath(oldRelPath)
	if err != nil {
		return err
	}
	newClean, err := validateMutableRelPath(newRelPath)
	if err != nil {
		return err
	}
	if oldClean == newClean {
		return nil
	}
	root, err := os.OpenRoot(repoPath)
	if err != nil {
		return err
	}
	defer root.Close()

	if _, err := root.Stat(oldClean); err != nil {
		return fmt.Errorf("source %q not found: %w", oldRelPath, err)
	}
	if _, err := root.Stat(newClean); err == nil {
		return fmt.Errorf("target %q already exists", newRelPath)
	}
	if dir := filepath.Dir(newClean); dir != "." && dir != "" {
		if err := mkdirAllInRoot(root, dir); err != nil {
			return err
		}
	}

	absOld := filepath.Join(filepath.Clean(repoPath), oldClean)
	absNew := filepath.Join(filepath.Clean(repoPath), newClean)
	if err := os.Rename(absOld, absNew); err != nil {
		return fmt.Errorf("rename %q to %q: %w", oldRelPath, newRelPath, err)
	}
	return nil
}

// DeletePathSafe deletes a file or directory strictly inside repoPath.
func DeletePathSafe(repoPath, relPath string) error {
	clean, err := validateMutableRelPath(relPath)
	if err != nil {
		return err
	}
	root, err := os.OpenRoot(repoPath)
	if err != nil {
		return err
	}
	defer root.Close()

	if _, err := root.Stat(clean); err != nil {
		return fmt.Errorf("delete %q: %w", relPath, err)
	}
	absTarget := filepath.Join(filepath.Clean(repoPath), clean)
	if err := os.RemoveAll(absTarget); err != nil {
		return fmt.Errorf("delete %q: %w", relPath, err)
	}
	return nil
}

func mkdirAllInRoot(root *os.Root, relDir string) error {
	parts := strings.Split(filepath.ToSlash(relDir), "/")
	current := ""
	for _, part := range parts {
		if part == "" || part == "." {
			continue
		}
		if current == "" {
			current = part
		} else {
			current = filepath.Join(current, part)
		}
		if err := root.Mkdir(current, 0o755); err != nil && !os.IsExist(err) {
			return fmt.Errorf("create directory %q: %w", current, err)
		}
	}
	return nil
}
