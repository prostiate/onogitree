package system

import (
	"os/exec"
	"path/filepath"
	"testing"
)

func TestAppConfigDir_EndsWithOnoGitTree(t *testing.T) {
	dir, err := AppConfigDir()
	if err != nil {
		t.Fatalf("AppConfigDir() failed: %v", err)
	}
	if filepath.Base(dir) != "onogitree" {
		t.Fatalf("AppConfigDir() = %q, want base 'onogitree'", dir)
	}
}

func TestConfigureHiddenCommand_SafeOnAllPlatforms(t *testing.T) {
	ConfigureHiddenCommand(nil)
	cmd := exec.Command("git", "--version")
	ConfigureHiddenCommand(cmd)
}
