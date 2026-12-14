# OnoGitTree Architecture & Technical Overview

> **Status:** Synced (`2026-12-15`)
> **Canonical Index:** [`docs/README.md`](./README.md) · [`README.md`](../README.md)

**OnoGitTree** is a fast, native, cross-platform desktop Git multi-repository command center built with **Go (Wails v2)**, **SolidJS + TypeScript**, **Tailwind CSS**, and **embedded SQLite**. It targets Linux, Windows 10/11, and macOS with a low memory footprint (~40-60 MB idle RAM) and full compatibility with the host `git` CLI, GitHub `gh` CLI, and local AI CLIs (`claude`, `codex`, `agy`).

---

## Project Vision & Core Capabilities

1. **VS Code-Style Multi-Repo Workspaces**: Manage saved workspaces in SQLite (Switch, Save As, New, Rename, Delete, Close to Welcome screen) plus portable `.onogitree-workspace` JSON export/import and persisted UI layout.
2. **Parallel Batch Operations**: Run concurrent Pull All, Fetch All, Push All, and Refresh across selected repositories via bounded Go goroutine worker pools, with a Batch Push Review modal so nothing is pushed blind.
3. **Unified Single & Multi-Repo History**: Virtualized Timeline and Grouped views with Current / All branches scope (filtering hidden tool refs and showing branch pills), `25 / 50 / 100` commit limit toggle, searchable repository dropdown, double-click commit-to-tab, and inline Commit Diff Inspector.
4. **4-Way Recursive Split Grid & Preview Tabs**: Unlimited Left/Right/Up/Down splits via drag-and-drop overlays or right-click split menu, italic preview tabs (double-click to pin), right-click tab menus, and `Ctrl+Tab` / `Ctrl+Shift+Tab` / `Ctrl+1..9` navigation.
5. **Clean Diff Viewer**: Paired side-by-side and inline diff layouts, Dark+ and GitHub Light syntax highlighting, sticky file headers, Move to top button, in-diff search, Collapse Unchanged, merge commit diff support, and a collapsible resizable file tree.
6. **GitHub Pull Request Review Hub**: Cross-repo PR list with live Activity Rail badge, CI status, conversation comments, GitHub-synced Viewed checkboxes, inline comments, thread resolution, Submit Review, clean-worktree local checkout, and Merge / Squash / Rebase.
7. **Configurable AI Commit Messages**: Reuses local authenticated `claude`, `codex`, or `agy` CLIs in ephemeral read-only/no-tools mode with fast low-cost default models (`claude-haiku-5-5`, `gpt-6-luna`, `gemini-4-hydrogen`), Quick and In-Depth modes, and customizable prompts in Settings.
8. **Code Explorer & Cross-Repo Search/Replace**: `os.OpenRoot`-contained multi-repo file explorer with per-repo 1-level and deep expand/collapse, `Ctrl+P` Quick Open, and VS Code-style Search & Replace (`Ctrl+Shift+F`) with jump-to-line.
9. **Warm Dark / Focus Light Themes & Output Console**: Preset themes (`Ctrl+Shift+L`) and a resizable bottom Output Console drawer (`Ctrl+\``) streaming live command logs alongside persistent on-disk logging and Go runtime telemetry.

---

## Architecture Summary

| Layer | Technology | Rationale |
| :--- | :--- | :--- |
| **Desktop Shell** | **Wails v2** | Native WebKitGTK (Linux), WebView2 (Windows), and WKWebView (macOS) shell with minimal RAM overhead. |
| **Backend Core** | **Go 1.24+** | Bounded goroutine pools, context timeouts, `os.OpenRoot` containment, and cross-platform compilation. |
| **Frontend Framework** | **SolidJS + TypeScript** | Fine-grained signals with zero Virtual DOM overhead and strict zero-`any` contracts. |
| **Styling & UI** | **Tailwind CSS + `@kobalte/core` + `lucide-solid`** | Warm Dark and Focus Light token parity with accessible primitives. |
| **Virtualization & Syntax** | **`@tanstack/solid-virtual` + PrismJS** | Smooth scrolling for large commit timelines and crisp Dark+ / GitHub Light syntax highlighting. |
| **Persistence** | **`modernc.org/sqlite`** | Pure Go embedded SQLite for workspaces, repositories, and settings without CGO. |
| **External CLIs** | **`git`, `gh`, `claude` / `codex` / `agy`** | Native reuse of host credentials, SSH keys, GPG signing, and existing subscriptions. |

---

## Documentation Index

See [`docs/README.md`](./README.md) for the authoritative sync registry and implementation source map:

- [`coding_standards_and_guidelines.md`](./coding_standards_and_guidelines.md) - SOLID/KISS/DRY/YAGNI/TDD rules, size caps, and docs protocol.
- [`architecture_design.md`](./architecture_design.md) - Original backend and IPC architecture blueprint.
- [`feature_specifications.md`](./feature_specifications.md) - Original feature blueprint.
- [`design_system_and_ui_spec.md`](./design_system_and_ui_spec.md) - Original design system specification.
- [`technical_challenges_and_considerations.md`](./technical_challenges_and_considerations.md) - Concurrency, locking, and cross-platform considerations.
- [`audit_and_clarifications.md`](./audit_and_clarifications.md) - Operational guardrails and design decisions.
- [`tech_stack_recommendation.md`](./tech_stack_recommendation.md) - Historical stack evaluation.
