package system

import (
	"context"
	"errors"
	"os/exec"
	"runtime"
	"strings"
)

// ParseMultiPathOutput splits, trims, and deduplicates paths returned by a
// multi-selection native directory picker.
func ParseMultiPathOutput(output string, sep string) []string {
	if strings.TrimSpace(output) == "" {
		return nil
	}
	parts := strings.Split(output, sep)
	seen := make(map[string]struct{}, len(parts))
	out := make([]string, 0, len(parts))
	for _, part := range parts {
		p := strings.TrimSpace(part)
		if p == "" {
			continue
		}
		if _, exists := seen[p]; exists {
			continue
		}
		seen[p] = struct{}{}
		out = append(out, p)
	}
	return out
}

// SelectMultipleDirectories opens a multi-directory chooser on Linux via zenity
// or kdialog (supporting Ctrl+Click / Shift+Click), falling back cleanly to the
// provided single-directory Wails dialog on Windows, macOS, or when neither
// helper is installed.
func SelectMultipleDirectories(
	ctx context.Context,
	title string,
	fallback func() (string, error),
) ([]string, error) {
	if runtime.GOOS == "linux" {
		if zenityPath, err := exec.LookPath("zenity"); err == nil {
			out, runErr := exec.CommandContext(
				ctx,
				zenityPath,
				"--file-selection",
				"--directory",
				"--multiple",
				"--separator=\n",
				"--title="+title,
			).Output()
			if runErr == nil {
				return ParseMultiPathOutput(string(out), "\n"), nil
			}
			// Exit code 1 means user clicked Cancel; do not open fallback dialog.
			var exitErr *exec.ExitError
			if errors.As(runErr, &exitErr) && exitErr.ExitCode() == 1 {
				return nil, nil
			}
		} else if kdialogPath, err := exec.LookPath("kdialog"); err == nil {
			out, runErr := exec.CommandContext(
				ctx,
				kdialogPath,
				"--getexistingdirectory",
				"--multiple",
				"--separate-output",
				"--title",
				title,
			).Output()
			if runErr == nil {
				return ParseMultiPathOutput(string(out), "\n"), nil
			}
			var exitErr *exec.ExitError
			if errors.As(runErr, &exitErr) && exitErr.ExitCode() == 1 {
				return nil, nil
			}
		}
	}

	if fallback == nil {
		return nil, nil
	}
	single, err := fallback()
	if err != nil {
		return nil, err
	}
	single = strings.TrimSpace(single)
	if single == "" {
		return nil, nil
	}
	return []string{single}, nil
}
