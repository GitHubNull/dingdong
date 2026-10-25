package main

import (
	"embed"
	"runtime"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/options/windows"
)

//go:embed all:frontend/dist
var assets embed.FS

func main() {
	// Create an instance of the app structure
	app := NewApp()

	// Windows specific options
	var windowsOptions *windows.Options
	if runtime.GOOS == "windows" {
		windowsOptions = &windows.Options{
			WebviewIsTransparent: false,
			WindowIsTranslucent:  false,
			DisableWindowIcon:    false,
			WebviewUserDataPath:  "",
		}
	}

	// Create application with options
	err := wails.Run(&options.App{
		Title:     "叮咚 - HTTP代理抓包工具",
		Width:     1400,
		Height:    1000,
		MinWidth:  1200,
		MinHeight: 900,
		AssetServer: &assetserver.Options{
			Assets: assets,
		},
		BackgroundColour: &options.RGBA{R: 255, G: 255, B: 255, A: 1},
		OnStartup:        app.startup,
		OnShutdown:       app.shutdown,
		Bind: []interface{}{
			app,
		},
		Debug: options.Debug{
			OpenInspectorOnStartup: true,
		},
		Windows: windowsOptions,
	})

	if err != nil {
		println("Error:", err.Error())
	}
}
