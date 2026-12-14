# OnoGitTree

<div align="center">

**A fast, native multi-repository Git desktop command center built with Go (Wails v2) and SolidJS.**

[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)](https://opensource.org/licenses/MIT)
[![Go Version](https://img.shields.io/badge/Go-1.24+-00ADD8.svg?logo=go)](https://golang.org)
[![Wails](https://img.shields.io/badge/Desktop-Wails_v2-DF1A55.svg?logo=wails)](https://wails.io)
[![SolidJS](https://img.shields.io/badge/Frontend-SolidJS-4F88C6.svg?logo=solid)](https://solidjs.com)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6.svg?logo=typescript)](https://www.typescriptlang.org)
[![Memory Footprint](https://img.shields.io/badge/RAM_Idle-~40--60_MB-brightgreen.svg)]()

</div>

---

## Why OnoGitTree

OnoGitTree is built for engineers who work across 10 to 30+ Git repositories at once and want a native, low-RAM desktop workspace that combines multi-repository Git operations, GitHub PR reviews, AI commit drafting, code exploration, and cross-repo search/replace in one place.

---

## Key Features

### 1. Multi-Repository Command Center & History
- **Flexible Workspace Shell**: Activity rail, Left/Right dockable and collapsible sidebar (`Ctrl+B`), unlimited side-by-side split panes, drag-and-drop tabs, right-click tab menus, and VS Code-style preview tabs (single-click preview in *italic*, double-click to pin).
- **Unified & Grouped Multi-Repo History**: Inspect commits across selected repositories in a virtualized **Timeline** or **Grouped** view with **Current / All branches** scope (filtering out hidden tool refs and displaying source branch pills), searchable repository dropdown, and an inline **Commit Diff Inspector** with 1-click **Scroll to commit**, **Maximize**, **Move to New Tab**, and **Open in Split View**.
- **Parallel Batch Operations**: Concurrent **Pull All**, **Fetch All**, and **Push All** powered by bounded Go goroutine worker pools, plus a **Batch Push Review Modal** so nothing is pushed blind.

### 2. GitHub Pull Request Review Hub
- **Cross-Repo PR Inbox**: Powered by your local authenticated `gh` CLI with a live open-PR badge on the Activity Rail.
- **Full In-App Review Workflow**: Overview, CI check status, conversation comments, **Files Changed** with GitHub-synced **Viewed** checkboxes, gutter `+` inline comments (single or pending draft review), **Resolve / Unresolve** threads, Submit Review, clean-worktree local PR checkout, and **Merge / Squash / Rebase** with branch cleanup.

### 3. Configurable AI Commit Message Generator
- **Zero Extra API Keys**: Reuses your local authenticated **`claude`**, **`codex`**, or **`agy`** CLI subscriptions in ephemeral, read-only/no-tools mode.
- **Fast & Cost-Efficient Defaults**: Defaults to small, low-cost models (`claude-haiku-5-5`, `gpt-6-luna`, `gemini-4-hydrogen`) with **Quick Summary** (1-line Conventional Commit) and **In-Depth** (subject + bullet points) modes.
- **Fully Configurable (`Settings -> AI`)**: Enable/disable feature and individual providers, customize per-provider models, diff context limit (`4-32 KB`), and custom Quick / In-Depth prompt templates. Automatically excludes lockfiles, `.env*`, minified assets, and binaries.

### 4. Clean Diff Viewer & Commit File Explorer
- **Clean T3 Code-Style Diffs**: Crisp Dark+ and GitHub Light syntax highlighting via PrismJS, stripped of raw Git header noise, supporting both Inline and Side-by-Side layouts.
- **Commit Diff Tabs**: Open multiple commits simultaneously with in-diff search, Expand/Collapse All, searchable file selector, and a collapsible GitHub-style Changed Files tree/list sidebar.

### 5. Code Explorer & Cross-Repo Search / Replace
- **Multi-Repo Code Explorer**: Safe `os.OpenRoot`-contained directory browsing with `.gitignore` awareness, per-repo and per-folder **Expand 1 Level**, **Expand All (In-Depth)**, and **Collapse All** controls, plus `Ctrl+P` Quick Open.
- **VS Code-Style Search & Replace (`Ctrl+Shift+F`)**: Search and replace across selected repositories with Case Sensitive (`Aa`), Whole Word (`ab`), Regex (`.*`), and Include/Exclude file globs; click any match to jump straight to that line in `CodeReaderView`.

### 6. Themes, Output Console & Diagnostics
- **Warm Dark & Focus Light Themes**: Ocean, Carbon, Warm Sand, and Slate presets, 1-click theme flip (`Ctrl+Shift+L`), contrast slider, and configurable typography with 1-click Reset to default.
- **VS Code-Style Output Console (`Ctrl+\``)**: Resizable bottom drawer showing live Git command logs, exit status, duration, stdout/stderr, and **All / Errors** filtering, plus persistent on-disk logging (`~/.config/onogitree/logs/onogitree.log`) and Go runtime telemetry.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Desktop Shell** | [Wails v2](https://wails.io) (native WebKitGTK binary) |
| **Backend** | [Go](https://golang.org) 1.24+ |
| **Frontend** | [SolidJS](https://solidjs.com) + TypeScript + [Tailwind CSS](https://tailwindcss.com) |
| **UI Primitives** | `@kobalte/core`, `@tanstack/solid-virtual`, `lucide-solid`, `prismjs` |
| **Persistence** | Embedded SQLite (`modernc.org/sqlite`) |
| **Integrations** | Host `git` CLI, GitHub `gh` CLI, local AI CLIs (`claude`, `codex`, `agy`) |

---

## Quick Start & Installation

### Prerequisites (Linux / Ubuntu / Debian)

```bash
sudo apt-get update && sudo apt-get install -y \
  pkg-config \
  libgtk-3-dev \
  libwebkit2gtk-4.1-dev \
  git
```

### Build from Source

```bash
git clone https://github.com/prostiate/onogitree.git
cd onogitree

# Development mode (live HMR)
make dev

# Production binary -> build/bin/onogitree
make build

# Optional: install to ~/.local/bin
mkdir -p ~/.local/bin && cp -f build/bin/onogitree ~/.local/bin/onogitree
```

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| **`Ctrl + O`** | Open or scan a workspace folder |
| **`Ctrl + B`** | Toggle sidebar |
| **`Ctrl + Shift + L`** | Toggle Warm Dark / Focus Light theme |
| **`Ctrl + P`** | Quick Open file across repositories |
| **`Ctrl + Shift + F`** | Open cross-repo Search & Replace |
| **`Ctrl + \``** | Toggle bottom Output Console drawer |
| **`Ctrl + W`** | Close active tab |
| **`Ctrl + Enter`** | Commit staged changes |
| **`Escape`** | Close active modal or popover |

---

## Documentation

See [`docs/README.md`](./docs/README.md) for the full documentation map, architecture notes, and coding standards.

## License

Distributed under the **MIT License**. See [`LICENSE`](./LICENSE) for more information.
