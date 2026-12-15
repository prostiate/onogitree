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

// buildZenityMultiDirEnv disables XDG Desktop Portal delegation for Zenity.
// On KDE Plasma (and GTK4 portals), xdg-desktop-portal-kde intercepts
// `zenity --directory --multiple` and opens a single-folder tree dialog
// (KDirSelectDialog) that ignores Ctrl+Click / Shift+Click multi-selection.
func buildZenityMultiDirEnv(base []string) []string {
	out := make([]string, 0, len(base)+2)
	for _, kv := range base {
		if strings.HasPrefix(kv, "GTK_USE_PORTAL=") || strings.HasPrefix(kv, "GDK_DEBUG=") {
			continue
		}
		out = append(out, kv)
	}
	return append(out, "GTK_USE_PORTAL=0", "GDK_DEBUG=no-portals")
}

// SelectMultipleDirectories opens a native multi-directory chooser:
// - Linux: zenity with portal bypass (so KDE Plasma / GTK4 allow Ctrl+Click & Shift+Click),
//   falling back to kdialog or the Wails single-directory dialog.
// - macOS: native Finder sheet via osascript `choose folder with multiple selections allowed`.
// - Windows: falls back to the Wails native single-directory dialog.
func SelectMultipleDirectories(
	ctx context.Context,
	title string,
	fallback func() (string, error),
) ([]string, error) {
	switch runtime.GOOS {
	case "linux":
		if zenityPath, err := exec.LookPath("zenity"); err == nil {
			cmd := exec.CommandContext(
				ctx,
				zenityPath,
				"--file-selection",
				"--directory",
				"--multiple",
				"--separator=\n",
				"--title="+title,
			)
			cmd.Env = buildZenityMultiDirEnv(cmd.Environ())
			out, runErr := cmd.Output()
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
	case "darwin":
		if osaPath, err := exec.LookPath("osascript"); err == nil {
			script := `on run argv
set promptText to item 1 of argv
set chosen to choose folder with prompt promptText with multiple selections allowed
set outText to ""
repeat with f in chosen
set outText to outText & POSIX path of f & linefeed
end repeat
return outText
end run`
			out, runErr := exec.CommandContext(ctx, osaPath, "-e", script, title).Output()
			if runErr == nil {
				return ParseMultiPathOutput(string(out), "\n"), nil
			}
			// Exit code 1 with user canceled (-128): do not open fallback dialog.
			var exitErr *exec.ExitError
			if errors.As(runErr, &exitErr) && strings.Contains(string(exitErr.Stderr), "-128") {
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
