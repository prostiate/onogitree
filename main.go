package main

import (
	"embed"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/options/linux"

	"onogitree/backend/workspace"
)

//go:embed all:frontend/dist
var assets embed.FS

//go:embed build/appicon.png
var appIcon []byte

// appVersion can be overridden at build time via -ldflags "-X main.appVersion=vX.Y.Z".
var appVersion = "v0.11.0"

func main() {
	app := NewApp()

	err := wails.Run(&options.App{
		Title:     "OnoGitTree",
		Width:     1280,
		Height:    800,
		MinWidth:  900,
		MinHeight: 600,
		AssetServer: &assetserver.Options{
			Assets:  assets,
			Handler: workspace.NewRepoAssetHandler(app.isRegisteredRepo),
		},
		BackgroundColour: &options.RGBA{R: 15, G: 17, B: 23, A: 255},
		OnStartup:        app.startup,
		OnShutdown:       app.shutdown,
		Bind: []interface{}{
			app,
		},
		Linux: &linux.Options{
			ProgramName: "onogitree",
			Icon:        appIcon,
		},
	})

	if err != nil {
		println("Error:", err.Error())
	}
}
