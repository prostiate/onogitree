<div align="center">

<img src="./build/appicon.svg" alt="OnoGitTree logo" width="84" height="84" />

# OnoGitTree

**A fast, lightweight, native multi-repository Git desktop app built with Go (Wails v2) and SolidJS.**

[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)](https://opensource.org/licenses/MIT)
[![Go 1.24+](https://img.shields.io/badge/Go-1.24+-00ADD8.svg?logo=go)](https://golang.org)
[![Wails v2](https://img.shields.io/badge/Desktop-Wails_v2-DF1A55.svg?logo=wails)](https://wails.io)
[![SolidJS](https://img.shields.io/badge/Frontend-SolidJS-4F88C6.svg?logo=solid)](https://solidjs.com)
[![Platforms](https://img.shields.io/badge/OS-Linux%20%7C%20Windows%2010%2F11%20%7C%20macOS-blue.svg)]()

</div>

---

## Why I built OnoGitTree

If you work across 10, 20, or more repositories every day, most existing tools get in your way:

- **VS Code** is great for Git workflows, but opening lots of repos makes it slow, laggy, and heavy on RAM.
- **Zed** is super fast and light on memory, but it is single-repo focused, so jumping between many repositories means constantly clicking around windows.
- **Terminal Git** is fast, but switching folders and running pull/fetch/status across dozens of repos gets tiring fast.
- **JetBrains IDEs** are also single-project focused, making multi-repo switching annoying.
- **SourceTree** is nice, but on Ubuntu/Linux it is not even available (Windows/macOS only).
- **GitKraken** has a great visual graph, but it is paid software.

So I built **OnoGitTree** to combine the best parts of the tools I use every day into one fast, free, native desktop app that handles many repositories at once without eating your RAM.

### Inspirations & Credits

- **[T3 Code](https://github.com/pingdotgg/t3code)** inspired the clean, modern look and feel: the dedicated full-page Settings layout, the built-in color palettes (**T3 Code**, **T3 Chat**, **Grove**, **Ocean**, **Ember**, **Iris**), concrete OS typography stacks, and the Pull Request detail layout.
- **[Visual Studio Code](https://code.visualstudio.com/)** inspired the developer ergonomics: multi-repo workspaces, Source Control right-click menus, 4-way split tabs, preview tabs, Quick Open (`Ctrl+P`), cross-repo Search & Replace (`Ctrl+Shift+F`), and Markdown Preview.
- **[GitKraken](https://www.gitkraken.com/)** inspired the visual commit graph with smooth multi-lane branch rails.

---

## Features

| Area | What you get |
| :--- | :--- |
| **Multi-Repo Workspaces** | Manage 10 to 50+ repos in one window. Save, rename, switch, or export/import `.onogitree-workspace` presets, pick multiple folders at once, filter repos by name or branch, and see live dirty/ahead/behind status. |
| **Parallel Batch Git** | Run **Fetch All**, **Pull All** (with dirty-repo safeguards), and **Push All** (with a review modal so nothing is pushed blind) across all selected repos in parallel using Go worker pools. |
| **VS Code-Style Repo Menu** | Right-click any repository for Pull, Push, Checkout, Fetch, Commit (Undo Last Commit, Abort Rebase), Changes (Stage/Unstage/Discard All), Sync/Rebase, Branch, Stash, and Tags. |
| **Branches, Audit & Worktrees** | Switch branches with merge-status pills (`main` / `staging`), inspect a per-repo **Branch Audit** tab to clean up merged local branches in one click, and view/open linked **Git Worktrees** directly from the Branch Picker. |
| **Timeline, Grouped & Visual Graph** | View commits across repos in **Timeline**, **Grouped**, or **Git Graph** mode. Compare any two commits with `Ctrl/Cmd + Click`, step through commits with `← / →` (`Alt+←` / `Alt+→`), and run Checkout, Cherry-Pick, Revert, or Reset from the right-click menu. |
| **Clean Diff Viewer & File Actions** | Side-by-side and inline diffs with syntax highlighting (including Vue/Svelte/Astro SFC hunks and 25+ languages), working-tree auto-refresh, in-diff search, **Open File** / **Preview** buttons, and right-click menus on file headers (Copy Relative/Full Path, Copy Diff, External Editor, Stage/Unstage/Discard). |
| **Code Reader & Markdown Preview** | Browse files across all workspace repos (`Ctrl+P` Quick Open, `Ctrl+Shift+F` Search & Replace). Markdown (`.md` / `.mdx`) files open with a **Preview / Source** toggle supporting GitHub Flavored Markdown, syntax-highlighted code blocks, **Mermaid** diagrams, and **KaTeX** math. |
| **GitHub PR Review Hub** | Review pull requests across all workspace repos (powered by your local `gh` CLI). Switch instantly between **Open**, **Closed**, **Merged**, and **All** (cached in memory), view formatted Markdown descriptions & comments, check CI status, mark files viewed, leave inline review comments, checkout locally, merge/squash/rebase, and right-click PR rows for quick actions. |
| **AI Commit Messages** | Generate commit messages using your local authenticated `claude`, `codex`, or `agy` CLI (no API keys needed), with **Quick** and **In-Depth** modes configurable in Settings. |
| **T3 Code-Style Settings & Themes** | Full-page Settings (`Ctrl/Cmd + ,`) with Dark, Light, and System modes, 6 T3 Code color presets, custom font family inputs, independent UI and Code font sizes, Custom CSS, customizable Keyboard Shortcuts, and draggable Activity Rail icons. |
| **In-App Auto-Updater & Diagnostics** | Check for GitHub Releases, verify SHA-256 checksums, and update in-app on Linux, Windows, and macOS. Includes a bottom **Output Console** (`Ctrl+\``) and live Go + OS process RSS memory telemetry. |

---

## Download or Build from Source

Prebuilt binaries for **Linux (x64)** and **Windows (x64 & ARM64)** are available on the [GitHub Releases](https://github.com/prostiate/onogitree/releases) page.

### Prerequisites (Building from Source)

- [Go 1.24+](https://go.dev/dl/)
- [Node.js 18+](https://nodejs.org/) and [pnpm](https://pnpm.io/installation) (`npm install -g pnpm`)
- [Git](https://git-scm.com/)
- [Wails CLI v2](https://wails.io/docs/gettingstarted/installation):
  ```bash
  go install github.com/wailsapp/wails/v2/cmd/wails@latest
  ```
- Optional: [GitHub CLI (`gh`)](https://cli.github.com/) for the PR Review Hub, and `claude` / `codex` / `agy` CLIs for AI Commit Messages.

### Linux (Ubuntu / Debian)

```bash
# 1. Install GTK3 and WebKit2GTK dev libraries
sudo apt-get update && sudo apt-get install -y \
  pkg-config libgtk-3-dev libwebkit2gtk-4.1-dev git

# 2. Clone and build
git clone https://github.com/prostiate/onogitree.git
cd onogitree
make build

# 3. Run (or copy ./build/bin/onogitree to ~/.local/bin/onogitree)
./build/bin/onogitree
```

### Windows 10 / 11 (PowerShell)

Windows 11 includes Edge WebView2 by default. On Windows 10, install the [WebView2 Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/) if needed.

```powershell
git clone https://github.com/prostiate/onogitree.git
cd onogitree
cd frontend; pnpm install; pnpm build; cd ..
wails build -s
.\build\bin\onogitree.exe
```

### macOS (Apple Silicon & Intel)

Requires Xcode Command Line Tools (`xcode-select --install`).

```bash
git clone https://github.com/prostiate/onogitree.git
cd onogitree
cd frontend && pnpm install && pnpm build && cd ..
wails build -s
open build/bin/onogitree.app
```

---

## Keyboard Shortcuts

Every shortcut can be customized (with conflict detection and one-click reset) in **Settings -> Keyboard Shortcuts** (`Ctrl/Cmd + ,`).

| Shortcut | Action |
| :--- | :--- |
| **`Ctrl/Cmd + ,`** | Open Settings |
| **`Ctrl/Cmd + O`** | Open or scan repository folders |
| **`Ctrl/Cmd + B`** | Toggle sidebar |
| **`Ctrl/Cmd + Shift + L`** | Toggle Dark / Light mode |
| **`Ctrl/Cmd + P`** | Quick Open file across repositories |
| **`Ctrl/Cmd + Shift + F`** | Cross-repo Search & Replace |
| **`` Ctrl/Cmd + ` ``** | Toggle bottom Output Console |
| **`Ctrl/Cmd + W`** | Close active tab |
| **`Ctrl/Cmd + Tab`** / **`Shift + Tab`** | Next / previous tab |
| **`Ctrl/Cmd + 1..9`** | Jump to tab 1..8 (or last tab with `9`) |
| **`Alt + ←`** / **`Alt + →`** | Previous / next commit in Commit Diff |
| **`Ctrl/Cmd + Enter`** | Commit staged changes |

---

## Documentation & License

- Architecture and coding guidelines: [`docs/README.md`](./docs/README.md)
- Licensed under the **MIT License**. See [`LICENSE`](./LICENSE).
