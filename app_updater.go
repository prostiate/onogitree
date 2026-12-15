package main

import (
	"fmt"

	"github.com/wailsapp/wails/v2/pkg/runtime"
	"onogitree/backend/updater"
)

// GetAppVersion returns the running OnoGitTree version string.
func (a *App) GetAppVersion() string {
	if a.updaterSvc == nil {
		return appVersion
	}
	return a.updaterSvc.CurrentVersion()
}

// CheckForUpdate queries GitHub Releases for a newer version of OnoGitTree.
func (a *App) CheckForUpdate() (*updater.UpdateInfo, error) {
	if a.updaterSvc == nil {
		return nil, fmt.Errorf("updater service not initialized")
	}
	return a.updaterSvc.CheckForUpdate(a.ctx)
}

// InstallUpdate downloads, verifies SHA-256, and installs the latest release binary.
func (a *App) InstallUpdate() error {
	if a.updaterSvc == nil {
		return fmt.Errorf("updater service not initialized")
	}
	info, err := a.updaterSvc.CheckForUpdate(a.ctx)
	if err != nil {
		return err
	}
	return a.updaterSvc.DownloadAndInstall(a.ctx, info)
}

// RestartApp spawns the updated binary and closes the current Wails window.
func (a *App) RestartApp() error {
	if err := updater.SpawnRestart(); err != nil {
		return err
	}
	runtime.Quit(a.ctx)
	return nil
}
