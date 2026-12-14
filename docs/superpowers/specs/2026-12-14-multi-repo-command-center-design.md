# OnoGitTree Multi-Repo Command Center Redesign

> **Status:** Approved
> **Updated At:** `2026-12-14 15:35 WIB (UTC+7)`
> **Primary References:** [`AGENTS.md`](../../../AGENTS.md), [`docs/coding_standards_and_guidelines.md`](../../coding_standards_and_guidelines.md), [`docs/README.md`](../../README.md)

---

## 1. Intent and the Why

OnoGitTree is a personal, native multi-repository Git command center built with Go (Wails v2), SolidJS, Tailwind CSS, and embedded SQLite. Today, managing 10 or more repositories in VS Code hits three daily walls:

1. **One-by-one history switching is slow and disruptive.** Even when multiple repositories are checked in VS Code Source Control, the Git Graph only shows one repository at a time. Checking what landed across 4 or 5 related repositories requires clicking each repository one by one, waiting for reload, and jumping back and forth.
2. **No native GitHub PR review.** Plain VS Code has no full GitHub PR review flow, forcing constant context switching to a web browser to review diffs, mark files viewed, comment, approve, and merge.
3. **Code browsing across repos is tied to a heavy IDE.** Often the goal is simply reading files across several repositories alongside Git history and PRs without needing an editor, LSP, or debugger.

This redesign turns OnoGitTree into a fast, uncluttered, eye-friendly multi-repo command center that solves all three workflows in one native window.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **Zero-lag multi-repo history inspection** across 1 or many selected repositories.
- **Full GitHub Pull Request review** across all selected repositories without leaving the app.
- **Fast read-only code browsing** across all repositories in the active workspace.
- **Flexible, calm UI** with resizable/collapsible panels, left/right sidebar placement, and warm Dark + warm Light themes with an Ocean Blue accent.
- **Incremental clean refactor** that respects [`AGENTS.md`](../../../AGENTS.md) file size limits (300/400 lines for logic, 400/500 lines for `.tsx` components) and strict zero-`any` TypeScript.

### Non-Goals
- **Not a code editor or IDE**: no file editing, no LSP/autocomplete, no debugger, no embedded terminal IDE. Editing hands off to the user's external editor via an "Open in Editor" button.
- **Not a multi-forge PR client (yet)**: GitHub PR review only (powered by `gh` CLI). GitLab/Bitbucket PR review is out of scope for this phase.
- **Not a merged multi-repo SVG DAG**: unrelated repositories do not share commit parent hashes, so combining them into a single branch-rail SVG graph is explicitly avoided.

### Anti-Goals (What Would Make This a Failure)
- **Visual overwhelm**: cramming every panel, badge, and toolbar button onto the screen at once. Controls must stay compact, progressive, and collapsible.
- **Slow switching**: re-running full `git log` from scratch on every click instead of caching per-repo history in memory and refreshing incrementally.
- **Harsh contrast**: pure `#000000` dark backgrounds or glaring `#FFFFFF` light backgrounds that cause eye strain during long review sessions.

---

## 3. Constraints

- **Stack**: Go + Wails v2 backend, SolidJS + TypeScript + Tailwind CSS frontend (`pnpm`), embedded SQLite (`backend/db/`).
- **GitHub Auth**: Uses the local `gh` CLI (`gh api`, `gh pr`) already authenticated on the machine. Never store raw GitHub tokens in SQLite or log them.
- **Security**: All Git and `gh` invocations use `exec.CommandContext` with explicit argument slices (no shell concatenation) and bounded timeouts.
- **Code quality**: Follow [`AGENTS.md`](../../../AGENTS.md) size caps, SOLID/KISS/DRY/YAGNI, strict TDD on backend services and frontend stores/utils, and zero `any` in production TypeScript.
- **Design system**: Initialize Impeccable (`PRODUCT.md` and `DESIGN.md`) targeting `frontend/` before writing UI code.

---

## 4. Product & UX Design (User-Confirmed Decisions)

### 4.1 Flexible Shell & Layout Control
- **Activity Rail (compact icon strip)**: switches the primary sidebar between four focused views:
  1. **Source Control** (Repositories multi-select list + stacked multi-repo Changes)
  2. **Pull Requests** (GitHub PR Hub list across selected repos)
  3. **Code Explorer** (Read-only multi-repo file tree)
  4. **Settings / Diagnostics** (Appearance, layout, Git/`gh` health)
- **Main Wide Canvas + Single-Pane Top Tabs**:
  - **History** (Git Graph DAG / Unified Activity Timeline / Grouped History) lives in the **wide main canvas** so commit messages, repo pills, branch badges, and SVG rails never get cramped inside a narrow sidebar.
  - Clicking any commit in History opens its **Commit Diff Inspector** right below/beside the list inside the History tab (or opens a dedicated tab on double-click / middle-click).
  - Top tab bar switches cleanly between open views in one main pane (`History`, `PR #42`, `Diff: file.ts`, `File: App.tsx`) without nested split-pane editor grid clutter.
- **Left / Right Sidebar Flip**: 1-click toggle in the top toolbar and Appearance settings to dock the primary sidebar on either the **Right** (default, matching VS Code right-sidebar muscle memory) or the **Left**.
- **Resizable & Collapsible Panels**: smooth drag resizers with double-click reset, plus keyboard toggles to collapse the sidebar or inspector for full-width diff/code reading.
- **1-Click Focus Light / Warm Dark Toggle**: always accessible in the top toolbar (plus keyboard shortcut) so the user can work in Warm Dark daily and flip to Warm Light for crucial reviews.

### 4.2 Multi-Repo Selection & History Engine
- **Multi-Select Repositories List (Predictable Checkbox vs. Focus Semantics)**:
  - Every repository row has a selection checkbox plus quick actions (`Select All`, `Select Dirty`, `Clear`).
  - **Clicking a checkbox** adds or removes that repository from the active selection set (`checkedRepoPaths`).
  - **Clicking a repository name** focuses just that 1 repository (instant full Git Graph DAG) and shows a 1-click **"Back to N selected"** pill if a multi-repo selection was previously active.
  - **Zero checkboxes checked** defaults to showing **all repositories** in the active workspace so the user never hits a dead-end empty screen.
  - Switching between workspace groups reuses the existing SQLite `workspaces` switcher in the top toolbar *(builder call: no separate nested sub-preset CRUD for v1)*.
- **Three History Views (Automatic + 1-Click Toggle)**:
  1. **Single Repo Focused / Checked (1 repo) -> Full Git Graph (DAG)**:
     - Instant, memory-cached branch-rail commit graph with ref pills (`HEAD`, local, remote, tags) and commit details panel.
  2. **Multiple Repos Selected (2+ repos) -> Unified Activity Timeline (default)**:
     - Single chronological commit stream interleaving commits from all selected repositories, sorted by commit timestamp descending.
     - Each row displays a crisp, color-coded **repo pill** (deterministic hue per repo), branch/ref badge, commit subject, author, and relative timestamp.
     - Clicking **any** commit immediately opens its file list and diff in the Commit Diff Inspector without changing the selected repository set.
     - Includes quick filter bar: search by message/author/hash, filter by specific repo pills, and a **Branch Scope toggle** (`Current branch` default / `All branches` via `--all`) *(builder call)*.
  3. **Multiple Repos Selected -> Grouped History (1-click toggle)**:
     - Collapsible per-repo history blocks stacked vertically (mirroring VS Code's multi-repo Changes list, extended to History), letting the user expand 2 or 3 repos simultaneously while collapsing the rest.
- **Multi-Repo Uncommitted Changes**:
  - When multiple repos are selected, the Changes section in the sidebar stacks each selected repo's staged/unstaged files in collapsible blocks with per-repo commit input and quick stage/unstage/sync controls.

### 4.3 GitHub Pull Request Review Hub
Powered by a new Go service (`backend/github/`) wrapping `gh api` (REST + GraphQL) and `gh pr` targeting `github.com` and the `origin` remote first *(builder call: host/remote parsing kept modular so GHE/`upstream` can be added later without refactoring)*:
- **Unified PR List Across Selected Repos**:
  - Fetches open (and filterable closed/merged/draft) PRs across all selected repositories that have a GitHub `origin` remote.
  - Shows PR number, title, repo pill, author, head -> base branch, draft/ready state, CI check summary (passing / failing / pending), and review decision badge.
  - Filter tabs: `All Open`, `Review Requested`, `Created by Me`, `Drafts`.
- **Full PR Review Workspace (Main Canvas Tab)**:
  - **Overview tab**: PR description (rendered Markdown), labels, reviewers, CI checks list (with status + link to logs), and conversation timeline with general comment composer.
  - **Files Changed tab**:
    - File tree sidebar + Side-by-Side / Unified syntax-highlighted diff viewer.
    - **Per-file "Viewed" checkbox**: calls GitHub GraphQL `markFileAsViewed` / `unmarkFileAsViewed`, automatically collapses viewed files, and displays a progress indicator (`4 / 12 files viewed`).
    - **Full GitHub Pending Review + Inline Threads**:
      - Clicking `+` on any diff line supports both **Add single comment** and **Start a review / Add review comment** (queueing draft comments into a GitHub `PENDING` review, resuming any existing pending review from GitHub web, with edit/delete on pending drafts and a pending comment counter badge in the review bar).
      - **Resolve / Unresolve conversation** toggle button on every review thread (via GitHub GraphQL `resolveReviewThread` / `unresolveReviewThread`).
  - **Review & Action Bar**:
    - **Submit Review** popover: publishes all pending draft comments (or submits standalone review) as `Comment`, `Approve`, or `Request Changes` with a review summary body.
    - **Checkout PR Locally**: 1-click checkout of the PR branch in that repo (`gh pr checkout <number>`) with dirty-tree safety check.
    - **Merge PR** control: selectable merge method (`Merge commit`, `Squash and merge`, `Rebase and merge`) + toggle checkbox `Delete branch after merge` + confirmation dialog.

### 4.4 Read-Only Multi-Repo Code Explorer
Powered by a new Go service (`backend/workspace/files.go`):
- **Multi-Repo File Tree**: displays all repositories in the active workspace as top-level expandable roots (like VS Code Explorer), lazy-loading directories on expand and skipping `.git/`, `node_modules/`, and ignored build outputs by default (with a toggle to show hidden/ignored files).
- **Read-Only Code Reader**:
  - Syntax-highlighted viewer using the user's chosen monospace font (`Liberation Mono` default), line numbers, word-wrap toggle, and in-file find (`Ctrl+F`).
  - Header bar shows repo pill, relative path, copy path button, and **Open in External Editor** button (VS Code / Cursor / Zed / Neovim from settings).
- **Cross-Repo Quick Open (`Ctrl+P`)**: fuzzy search file paths across all open repositories to jump straight into any file.

### 4.5 Visual Direction, Themes & Appearance Settings
To be codified in `PRODUCT.md` and `DESIGN.md` via Impeccable:
- **Dual Warm Themes**:
  - **Warm Dark (Daily Driver)**: deep warm charcoal/slate canvas (soft on eyes, zero pure black), subtle hairline borders, high-legibility off-white text.
  - **Warm Light (High-Focus Review Mode)**: warm paper/alabaster canvas (zero harsh pure white), crisp dark slate ink, high-contrast diff highlights for critical PR and code review.
- **Ocean Blue Accent**: calm, refined blueish primary accent (Ocean-inspired steel/sky blue in dark mode, deep ocean blue in light mode) paired with semantic Git colors (emerald added, amber modified, crimson deleted/conflict).
- **Typography**:
  - **Interface font**: `Inter Variable` (fallback `Inter, system-ui, sans-serif`), configurable size.
  - **Monospace font**: `Liberation Mono` (fallback `'JetBrains Mono', 'Fira Code', monospace`), configurable size + word-wrap toggle.
- **Appearance Settings Panel** (inspired by T3 Code's Appearance settings):
  - Theme preset cards with dual light/dark preview orbs (defaulting to **Ocean** + presets like **Carbon**, **Warm Sand**, **Slate**).
  - Contrast slider, UI font family & size pickers, Monospace font family & size pickers, Word Wrap toggle, and Sidebar Position (`Right` / `Left`).
  - **Persistence & Migration** *(builder call)*: keep `localStorage` for instant zero-flash theme/font/sidebar hydration on startup (mirroring existing `settingsStore.ts`), keep workspaces/repos in SQLite, and replace the old custom hex color-picker profiles with the clean preset cards + contrast slider.

---

## 5. Architecture & Module Plan (Size-Cap Compliant)

To stay strictly under the [`AGENTS.md`](../../../AGENTS.md) caps (300/400 logic, 400/500 `.tsx`):

### Go Backend (`backend/`)
- `backend/git/history.go`: batched multi-repo commit log fetcher (`GetMultiRepoHistory`) returning unified sorted commits with per-repo metadata.
- `backend/github/client.go`: `gh` CLI runner wrapper with context timeouts, repo slug detection (`owner/repo` from remote URL), and JSON/GraphQL execution.
- `backend/github/pr_read.go`: list PRs across repos, get PR details/checks/comments/files/viewed-state, get PR diff.
- `backend/github/pr_actions.go`: mark/unmark file viewed, post general/inline comment, submit review (approve/request changes/comment), checkout PR locally, merge PR (merge/squash/rebase + delete branch).
- `backend/workspace/files.go`: lazy directory listing (with `.gitignore` awareness), safe read-only file reader (size-capped, binary file detection), and cross-repo file index for `Ctrl+P`.
- `app.go`: stays a thin Wails IPC facade (splitting Wails bindings into domain files in package `main` like `app_github.go` and `app_files.go` so `app.go` does not grow past its cap!).

### SolidJS Frontend (`frontend/src/`)
- **Stores** (breaking up `repoStore.ts` tech debt cleanly):
  - `store/workspaceStore.ts`: open repos, multi-repo selection set (`selectedRepoPaths`), workspace presets, pinned canvas tabs.
  - `store/historyStore.ts`: cached per-repo DAG graph + unified multi-repo timeline + grouped history view mode.
  - `store/prStore.ts`: GitHub PR list, active PR detail, viewed-file optimistic state, review/merge actions.
  - `store/explorerStore.ts`: lazy directory tree cache, open read-only file buffer, `Ctrl+P` quick-open index.
  - `store/settingsStore.ts`: extended with sidebar side (`left` | `right`), Ocean theme presets, contrast, UI/mono fonts, word wrap.
- **UI Components**:
  - `components/layout/`: `ActivityRail.tsx`, `WorkspaceTabBar.tsx`, `TopToolbar.tsx`, `StatusBar.tsx`
  - `components/history/`: `UnifiedTimelineView.tsx`, `GroupedHistoryView.tsx`, `HistoryFilterBar.tsx`
  - `components/pr/`: `PrListPanel.tsx`, `PrDetailView.tsx`, `PrFilesDiffView.tsx`, `PrReviewBar.tsx`, `PrMergeModal.tsx`, `PrInlineCommentThread.tsx`
  - `components/explorer/`: `CodeExplorerTree.tsx`, `CodeReaderView.tsx`, `QuickOpenModal.tsx`

---

## 6. Left to the Builder

The builder may reasonably decide the following during planning and implementation:
- Exact SQLite migration schema for persisting sidebar side, pinned tabs, and new appearance settings.
- In-memory cache TTLs and background refresh intervals for multi-repo commit history and PR lists.
- Exact keyboard shortcut bindings (e.g., `Ctrl+P` for Quick Open, `Ctrl+B` for sidebar toggle, `Ctrl+Shift+L` for Dark/Light toggle) as long as they follow standard desktop conventions and are listed in Settings.
- Binary/large-file threshold for the read-only Code Explorer (e.g., 1 MB cap with a friendly preview notice).
- Virtualization row heights and repo-pill color palette tokens (derived from Impeccable's `DESIGN.md`).
