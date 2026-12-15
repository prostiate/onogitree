//go:build windows

package system

import (
	"os/exec"
	"syscall"
)

const createNoWindow = 0x08000000

// ConfigureHiddenCommand prevents child CLI processes (git, gh, ai CLIs) from
// flashing a console window on Windows 10/11 GUI builds.
func ConfigureHiddenCommand(cmd *exec.Cmd) {
	if cmd == nil {
		return
	}
	if cmd.SysProcAttr == nil {
		cmd.SysProcAttr = &syscall.SysProcAttr{}
	}
	cmd.SysProcAttr.HideWindow = true
	cmd.SysProcAttr.CreationFlags |= createNoWindow
}
