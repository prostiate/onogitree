package system

import (
	"os"
	"path/filepath"
	"runtime"
)

// AppConfigDir returns the platform-appropriate configuration directory for OnoGitTree.
// On Windows 10/11 it uses %AppData%\onogitree (os.UserConfigDir); on Linux and macOS
// it preserves ~/.config/onogitree for existing user databases and logs.
func AppConfigDir() (string, error) {
	if runtime.GOOS == "windows" {
		if cfgDir, err := os.UserConfigDir(); err == nil && cfgDir != "" {
			return filepath.Join(cfgDir, "onogitree"), nil
		}
	}
	homeDir, err := os.UserHomeDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(homeDir, ".config", "onogitree"), nil
}
