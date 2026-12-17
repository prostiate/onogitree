package lsp

import (
	"path/filepath"
	"strings"
)

// ServerSpec describes how to launch one language server.
type ServerSpec struct {
	// Language is the session key: one server process serves every file
	// type mapped to the same Language (for example .ts and .tsx).
	Language    string
	Command     string
	Args        []string
	InstallHint string
}

// fileType links a file extension to its server and LSP languageId.
type fileType struct {
	language   string
	languageID string
}

var serverSpecs = map[string]ServerSpec{
	"go": {
		Language: "go", Command: "gopls", Args: []string{"serve"},
		InstallHint: "go install golang.org/x/tools/gopls@latest",
	},
	"typescript": {
		Language: "typescript", Command: "typescript-language-server", Args: []string{"--stdio"},
		InstallHint: "npm install -g typescript typescript-language-server",
	},
	"python": {
		Language: "python", Command: "pyright-langserver", Args: []string{"--stdio"},
		InstallHint: "npm install -g pyright (or pip install pyright)",
	},
	"rust": {
		Language: "rust", Command: "rust-analyzer",
		InstallHint: "rustup component add rust-analyzer",
	},
	"shell": {
		Language: "shell", Command: "bash-language-server", Args: []string{"start"},
		InstallHint: "npm install -g bash-language-server",
	},
	"yaml": {
		Language: "yaml", Command: "yaml-language-server", Args: []string{"--stdio"},
		InstallHint: "npm install -g yaml-language-server",
	},
	"json": {
		Language: "json", Command: "vscode-json-language-server", Args: []string{"--stdio"},
		InstallHint: "npm install -g vscode-langservers-extracted",
	},
	"css": {
		Language: "css", Command: "vscode-css-language-server", Args: []string{"--stdio"},
		InstallHint: "npm install -g vscode-langservers-extracted",
	},
	"html": {
		Language: "html", Command: "vscode-html-language-server", Args: []string{"--stdio"},
		InstallHint: "npm install -g vscode-langservers-extracted",
	},
}

var fileTypes = map[string]fileType{
	".go":    {"go", "go"},
	".ts":    {"typescript", "typescript"},
	".mts":   {"typescript", "typescript"},
	".cts":   {"typescript", "typescript"},
	".tsx":   {"typescript", "typescriptreact"},
	".js":    {"typescript", "javascript"},
	".mjs":   {"typescript", "javascript"},
	".cjs":   {"typescript", "javascript"},
	".jsx":   {"typescript", "javascriptreact"},
	".py":    {"python", "python"},
	".pyi":   {"python", "python"},
	".rs":    {"rust", "rust"},
	".sh":    {"shell", "shellscript"},
	".bash":  {"shell", "shellscript"},
	".yaml":  {"yaml", "yaml"},
	".yml":   {"yaml", "yaml"},
	".json":  {"json", "json"},
	".jsonc": {"json", "jsonc"},
	".css":   {"css", "css"},
	".scss":  {"css", "scss"},
	".less":  {"css", "less"},
	".html":  {"html", "html"},
	".htm":   {"html", "html"},
}

// ResolveServer returns the server spec and LSP languageId for a file.
// ok is false when no language server is registered for the file type.
func ResolveServer(relPath string) (spec ServerSpec, languageID string, ok bool) {
	ft, found := fileTypes[strings.ToLower(filepath.Ext(relPath))]
	if !found {
		return ServerSpec{}, "", false
	}
	spec, found = serverSpecs[ft.language]
	if !found {
		return ServerSpec{}, "", false
	}
	return spec, ft.languageID, true
}

// LookPathFunc resolves a command name to an executable path (exec.LookPath).
type LookPathFunc func(file string) (string, error)

// probeSpec builds a ServerStatus for relPath without spawning anything.
func probeSpec(lookPath LookPathFunc, relPath string) (ServerSpec, string, ServerStatus) {
	spec, _, ok := ResolveServer(relPath)
	if !ok {
		return spec, "", ServerStatus{Error: ErrUnsupportedFile.Error()}
	}
	status := ServerStatus{
		Language:    spec.Language,
		ServerName:  spec.Command,
		InstallHint: spec.InstallHint,
	}
	binPath, err := lookPath(spec.Command)
	if err != nil || binPath == "" {
		status.Error = ErrServerNotFound.Error()
		return spec, "", status
	}
	status.Available = true
	return spec, binPath, status
}
