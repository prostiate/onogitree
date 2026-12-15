<div align="center">

<img src="./build/appicon.svg" alt="OnoGitTree logo" width="84" height="84" />

# OnoGitTree

**Fast, native multi-repository Git desktop command center built with Go (Wails v2) and SolidJS.**

[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)](https://opensource.org/licenses/MIT)
[![Go 1.24+](https://img.shields.io/badge/Go-1.24+-00ADD8.svg?logo=go)](https://golang.org)
[![Wails v2](https://img.shields.io/badge/Desktop-Wails_v2-DF1A55.svg?logo=wails)](https://wails.io)
[![SolidJS](https://img.shields.io/badge/Frontend-SolidJS-4F88C6.svg?logo=solid)](https://solidjs.com)
[![Platforms](https://img.shields.io/badge/OS-Linux%20%7C%20Windows%2010%2F11%20%7C%20macOS-blue.svg)]()

</div>

---

## Features

| Area | What You Get |
| :--- | :--- |
| **Multi-Repo Workspaces** | VS Code-style **Workspace Switcher** with **Save Workspace As**, **New / Rename / Delete / Close Workspace**, Welcome screen, portable **`.onogitree-workspace`** export/import, native multi-folder selection (`Ctrl/Shift+Click` on Linux, `Cmd/Shift+Click` on macOS), concurrent repo status polling, checkboxes, live dirty/ahead/behind telemetry, and persisted UI layout across restarts. |
| **VS Code-Style Repo Context Menu** | Right-click any repository for **Pull**, **Push**, **Checkout to...**, **Fetch**, and full submenus for **Commit** (Undo Last Commit, Abort Rebase), **Changes** (Stage / Unstage / Discard All), **Pull, Push** (Sync, Sync Rebase, Pull Rebase, Push Force, Fetch Prune / All Remotes), **Branch** (Checkout, Create, Branch Audit, Publish), **Stash** (Stash, Include Untracked, Staged, Apply, Pop, Drop All), and **Tags** (Push Tags). |
| **Branch Audit & Smart Switcher** | Dedicated per-repo **Branch Audit** tab showing which branches are merged into `main` and `staging`, reflog `Created From` origin/base branch, `Created` timestamp, last commit info, and 1-click **Clean up merged** local branches. The **Switch Branch** modal also includes full-name hover tooltips, `✓ main` / `✓ staging` pills, and merge status filter chips. |
| **Parallel Batch Git** | Non-blocking **Pull All**, **Fetch All**, and **Push All** using Go goroutine worker pools, chunked batch discards, read/write per-repo locking, and a **Batch Push Review Modal** so nothing is pushed blind. |
| **Unified, Grouped & Visual Git Graph** | **Timeline**, **Grouped**, and GitKraken-style **Graph** views with smooth multi-lane cubic-bezier SVG branch rails, `25 / 50 / 100 / 250` commit limit toggle, **Current / All branches** scope, searchable repo filter, **`Ctrl/Cmd + Click` two-commit comparison diff**, commit right-click actions (Checkout, Cherry-Pick, Revert, Soft/Mixed/Hard Reset with confirmation modal), and an inline **Commit Diff Inspector** (`Esc` to close). |
| **VS Code-Style Tabs & Splits** | Unlimited 4-way recursive splits (**Left / Right / Up / Down** via drag-and-drop overlays or right-click on the split button), preview tabs (*italic* on single-click, double-click to pin), right-click tab menus, and `Ctrl+Tab` / `Ctrl+Shift+Tab` / `Ctrl+1..9` navigation. |
| **Clean Diff Viewer** | Paired side-by-side and inline diff layouts, Dark+ / GitHub Light syntax highlighting, single-pass parsing with virtualized rendering for large diffs, sticky file headers, **Move to top** button, in-diff search, **Collapse Unchanged**, merge commit diff support, and a collapsible resizable file tree (click again or **Show all** to clear single-file filter). |
| **GitHub PR Review Hub** | Cross-repo PR list with live Activity Rail badge, CI status, conversation, GitHub-synced **Viewed** checkboxes, inline review comments, **Resolve / Unresolve** threads, Submit Review, local PR checkout, and **Merge / Squash / Rebase** (powered by your local `gh` CLI). |
| **AI Commit Messages** | Uses your local authenticated `claude`, `codex`, or `agy` CLI subscriptions (zero API keys) with fast, low-cost default models (`claude-haiku-5-5`, `gpt-6-luna`, `gemini-4-hydrogen`), **Quick** & **In-Depth** modes, and fully configurable providers, models, diff cap, and prompts in **Settings -> AI**. |
| **Code Explorer & Search/Replace** | Multi-repo file browser with per-repo **Expand 1 Level**, **Expand All**, and **Collapse All** controls, `Ctrl+P` Quick Open, and concurrent cross-repo **Search & Replace** (`Ctrl+Shift+F`, Case / Whole Word / Regex / Globs) with jump-to-line. |
| **Themes & Output Console** | Warm Dark & Focus Light themes (`Ctrl+Shift+L`) with Ocean/Carbon/Warm Sand/Slate presets, plus a resizable bottom **Output Console** (`Ctrl+\``) streaming live Git command logs and runtime diagnostics. |

---

## Supported Platforms & How to Run

OnoGitTree runs natively on **Linux (Ubuntu/Debian)**, **Windows 10 / 11 (x64 & ARM64)**, and **macOS (Apple Silicon & Intel)** via Wails v2 (WebKitGTK on Linux, WebView2 on Windows, WKWebView on macOS), with silent background CLI execution (no console window flashing on Windows) and OS-native config storage (`%AppData%\onogitree` on Windows, `~/.config/onogitree` on Linux and macOS).

### Common Prerequisites (All Platforms)
- [Go 1.24+](https://go.dev/dl/)
- [Node.js 18+](https://nodejs.org/) and [pnpm](https://pnpm.io/installation) (`npm install -g pnpm`)
- [Git](https://git-scm.com/)
- [Wails CLI v2](https://wails.io/docs/gettingstarted/installation):
  ```bash
  go install github.com/wailsapp/wails/v2/cmd/wails@latest
  ```
- *(Optional)* [GitHub CLI (`gh`)](https://cli.github.com/) for the PR Review Hub, and `claude` / `codex` / `agy` CLIs for AI Commit Messages.

---

### Linux (Ubuntu / Debian)

```bash
# 1. Install GTK3 & WebKit2GTK dev libraries
sudo apt-get update && sudo apt-get install -y \
  pkg-config libgtk-3-dev libwebkit2gtk-4.1-dev git

# 2. Clone & build
git clone https://github.com/prostiate/onogitree.git
cd onogitree
make build

# 3. Run (or install to ~/.local/bin)
./build/bin/onogitree
```

### Windows 10 / 11 (PowerShell)

Windows 11 includes Microsoft Edge WebView2 by default; on Windows 10 install the [WebView2 Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/) if not already present.

```powershell
# 1. Clone the repository
git clone https://github.com/prostiate/onogitree.git
cd onogitree

# 2. Build frontend & native Windows .exe (-s skips duplicate frontend build)
cd frontend
pnpm install
pnpm build
cd ..
wails build -s

# 3. Run
.\build\bin\onogitree.exe
```

*(With Git Bash / Make installed, you can also run `make build-windows` or `make build-windows-arm64`. For live development with HMR, run `wails dev` from the repository root.)*

### macOS (Apple Silicon & Intel)

Requires Xcode Command Line Tools (`xcode-select --install`).

```bash
# 1. Clone the repository
git clone https://github.com/prostiate/onogitree.git
cd onogitree

# 2. Build frontend & native macOS .app bundle (or run `make build-macos` for universal)
cd frontend && pnpm install && pnpm build && cd ..
wails build -s

# 3. Launch
open build/bin/onogitree.app
```

*(For live development with HMR on macOS, run `make dev` or `wails dev` from the repository root.)*

---

## Keyboard Shortcuts

All shortcuts have sensible defaults and can be customized (with live conflict detection and reset) in **Settings -> Keyboard Shortcuts** (`Ctrl/Cmd + ,`).

| Shortcut | Action |
| :--- | :--- |
| **`Ctrl/Cmd + O`** | Open or scan a workspace folder |
| **`Ctrl/Cmd + B`** | Toggle sidebar |
| **`Ctrl/Cmd + Shift + L`** | Toggle Warm Dark / Focus Light theme |
| **`Ctrl/Cmd + P`** | Quick Open file across repositories |
| **`Ctrl/Cmd + Shift + F`** | Cross-repo Search & Replace |
| **`Ctrl/Cmd + \``** | Toggle bottom Output Console drawer |
| **`Ctrl/Cmd + W`** | Close active tab |
| **`Ctrl/Cmd + Tab`** / **`Shift + Tab`** | Next / previous tab in active pane |
| **`Ctrl/Cmd + 1..9`** | Jump to tab 1..8 (or last tab with `9`) |
| **`Ctrl/Cmd + Enter`** | Commit staged changes |

---

## Documentation & License

- Architecture & coding guidelines: [`docs/README.md`](./docs/README.md)
- Licensed under the **MIT License** — see [`LICENSE`](./LICENSE).
