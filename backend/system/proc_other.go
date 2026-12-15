//go:build !windows

package system

import "os/exec"

// ConfigureHiddenCommand is a no-op on macOS and Linux.
func ConfigureHiddenCommand(_ *exec.Cmd) {}
