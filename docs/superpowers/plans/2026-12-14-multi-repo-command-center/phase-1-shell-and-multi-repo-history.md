# Phase 1: Flexible Shell, Multi-Repo Selection & Unified History Engine

> **Parent Index:** [`README.md`](./README.md)
> **Spec:** [`docs/superpowers/specs/2026-12-14-multi-repo-command-center-design.md`](../../specs/2026-12-14-multi-repo-command-center-design.md) (§4.1, §4.2, §5)

**Phase Goal:** Build the concurrent multi-repo Git history backend, split workspace/history state out of `repoStore.ts`, introduce the flexible Activity Rail + Left/Right flippable Sidebar + Main Canvas Top Tab Bar shell, and ship the Unified Activity Timeline, Grouped History, cached single-repo DAG Graph, and stacked multi-repo Changes view.

---

### Task 1: Backend Multi-Repo History Engine (`backend/git/history.go`)

**Files:**
- Create: `backend/git/history.go`
- Create: `backend/git/history_test.go`
- Modify: `backend/git/types.go`
- Modify: `app.go` (minimal wiring only, or create `app_history.go` in package `main` so `app.go` does not grow)

**Interfaces:**
- Consumes: `GitCommandRunner` (`backend/git/runner.go`), `PorcelainParser` (`backend/git/parser.go`), `CommitSummary` (`backend/git/types.go`).
- Produces:
  - Types in `backend/git/types.go`: `MultiRepoCommit` (embeds `CommitSummary` plus `RepoPath string`, `RepoName string`, `TimestampUnix int64`), `RepoHistoryError` (`RepoPath string`, `RepoName string`, `Error string`), `MultiRepoHistoryResult` (`Commits []MultiRepoCommit`, `Errors []RepoHistoryError`).
  - Function: `GetMultiRepoHistory(ctx context.Context, runner Runner, repoPaths []string, limitPerRepo int, allBranches bool) (*MultiRepoHistoryResult, error)`.
  - Wails method in `app_history.go`: `(a *App) GetMultiRepoHistory(repoPaths []string, limitPerRepo int, allBranches bool) (*git.MultiRepoHistoryResult, error)`.

- [ ] **Step 1: Write failing unit tests in `backend/git/history_test.go`**
  Test cases: (a) merges commits from 3 mocked repos sorted by `TimestampUnix` descending with correct `RepoName`/`RepoPath`; (b) passes `--all` flag when `allBranches` is true and omits it when false; (c) **Review Focus #5**: when 1 of 3 repos returns an unborn-HEAD / error, commits from the other 2 repos still return sorted alongside 1 entry in `Errors`; (d) respects context cancellation and bounded worker concurrency without data races.
- [ ] **Step 2: Run tests to verify failure**
  Run `go test -v -race ./backend/git/...` and confirm FAIL (missing `GetMultiRepoHistory`).
- [ ] **Step 3: Implement `backend/git/history.go` and `app_history.go`**
  Fetch each repo's log concurrently using a bounded worker semaphore (max 6 goroutines), parse Unix commit timestamp (`%ct`) alongside existing commit fields, sort merged slice descending by `TimestampUnix`, and collect per-repo errors without aborting healthy repos. Expose `GetMultiRepoHistory` in `app_history.go`.
- [ ] **Step 4: Run backend tests and vet**
  Run `go test -v -race ./backend/... && go vet ./backend/...` and confirm PASS.
- [ ] **Step 5: Commit**
  Stage `backend/git/types.go`, `backend/git/history.go`, `backend/git/history_test.go`, and `app_history.go` and commit with message `feat(git): add concurrent multi-repo history aggregator with branch scope`.

---

### Task 2: Frontend `workspaceStore.ts` & `historyStore.ts` (Split from `repoStore.ts`)

**Files:**
- Create: `frontend/src/store/workspaceStore.ts`
- Create: `frontend/src/store/workspaceStore.test.ts`
- Create: `frontend/src/store/historyStore.ts`
- Create: `frontend/src/store/historyStore.test.ts`
- Modify: `frontend/src/types/git.ts`
- Modify: `frontend/src/services/wailsBridge.ts`

**Interfaces:**
- Consumes: `GetMultiRepoHistory`, `GetRecentCommits`, `GetCommitDetails`, `GetCommitFileDiff` via `wailsBridge.ts`.
- Produces:
  - `workspaceStore.ts`:
    - `activeActivity()` (`"git" | "prs" | "explorer" | "settings"`)
    - `checkedRepoPaths()`, `focusedRepoPath()`, `previousCheckedRepoPaths()`, `effectiveRepoPaths()` (returns `focusedRepoPath` if single-focused, else `checkedRepoPaths` if non-empty, else all workspace repo paths)
    - Actions: `toggleRepoChecked(path)`, `focusSingleRepo(path)`, `restoreMultiSelect()`, `selectAllRepos()`, `selectDirtyRepos()`, `clearRepoSelection()`
    - Tab state: `openTabs()`, `activeTabId()`, `openTab(tab)`, `closeTab(id)`, `setActiveTab(id)` (tab kinds: `"history" | "pr" | "diff" | "file"`)
  - `historyStore.ts`:
    - `historyMode()` (`"timeline" | "grouped"`), `branchScope()` (`"current" | "all"`), `searchQuery()`, `repoFilter()`, `timelineCommits()`, `groupedCommits()`, `selectedCommit()`, `commitDetail()`, `commitCache` (in-memory per-repo cache for instant switching)
    - Actions: `loadHistoryForSelection(repoPaths)`, `setHistoryMode(mode)`, `setBranchScope(scope)`, `selectCommit(repoPath, hash)`, `invalidateRepoCache(repoPath)`

- [ ] **Step 1: Write failing tests in `workspaceStore.test.ts` and `historyStore.test.ts`**
  Assert: (a) checking 3 repos sets `effectiveRepoPaths()` to those 3; (b) `focusSingleRepo(repo4)` collapses `effectiveRepoPaths()` to `[repo4]` and stores previous 3 in `previousCheckedRepoPaths()`, while `restoreMultiSelect()` brings them back; (c) 0 checked repos falls back to all workspace repos; (d) `openTab` deduplicates by tab ID and activates existing tab; (e) `historyStore` serves cached single-repo commits immediately without re-invoking IPC unless invalidated, and filters `timelineCommits()` by search query and repo pill filter.
- [ ] **Step 2: Run tests to verify failure**
  Run `cd frontend && pnpm test src/store/workspaceStore.test.ts src/store/historyStore.test.ts` and confirm FAIL.
- [ ] **Step 3: Implement types, `wailsBridge.ts` binding, `workspaceStore.ts`, and `historyStore.ts`**
  Keep each store cleanly under 300 lines with strict zero-`any` types.
- [ ] **Step 4: Run tests and typecheck**
  Run `cd frontend && pnpm test && pnpm check` and confirm PASS.
- [ ] **Step 5: Commit**
  Stage the store, test, type, and bridge files and commit with message `feat(store): add workspaceStore and historyStore for multi-repo selection and cached history`.

---

### Task 3: Flexible Shell (`ActivityRail`, Flippable Sidebar, `WorkspaceTabBar`)

**Files:**
- Create: `frontend/src/components/layout/ActivityRail.tsx`
- Create: `frontend/src/components/layout/WorkspaceTabBar.tsx`
- Modify: `frontend/src/App.tsx`
- Modify: `frontend/src/components/layout/TopToolbar.tsx`

**Interfaces:**
- Consumes: `workspaceStore` (`activeActivity`, `openTabs`, `activeTabId`), `settingsStore` (`sidebarSide`, `toggleSidebarSide`).
- Produces:
  - `ActivityRail.tsx`: compact 44px icon rail switching between Git, GitHub PRs (with open PR count badge), Code Explorer, and Settings.
  - `WorkspaceTabBar.tsx`: single-pane top tab strip on the main wide canvas (`History` always pinned first, plus closable tabs for PRs, diffs, and code files).
  - Updated `App.tsx`: renders `[Main Canvas | Resizer | Sidebar | ActivityRail]` when `sidebarSide === "right"` and `[ActivityRail | Sidebar | Resizer | Main Canvas]` when `sidebarSide === "left"`, with collapsible sidebar shortcut (`Ctrl+B`) and 1-click sidebar-flip button in `TopToolbar.tsx`.

- [ ] **Step 1: Build `ActivityRail.tsx` and `WorkspaceTabBar.tsx`**
  Follow `frontend/DESIGN.md` tokens for both Warm Dark and Warm Light, with crisp Ocean Blue active indicators and keyboard-accessible focus states.
- [ ] **Step 2: Refactor `App.tsx` to use the flexible shell layout**
  Wire `sidebarSide`, resizable splitter with double-click reset, collapsible sidebar (`Ctrl+B`), and top tab routing inside the main canvas. Keep `App.tsx` under 350 lines.
- [ ] **Step 3: Verify typecheck, lint, and tests**
  Run `cd frontend && pnpm check && pnpm lint && pnpm test` and confirm PASS.
- [ ] **Step 4: Commit**
  Stage `ActivityRail.tsx`, `WorkspaceTabBar.tsx`, `App.tsx`, and `TopToolbar.tsx` and commit with message `feat(layout): add activity rail, flippable left/right sidebar, and workspace tab bar`.

---

### Task 4: Multi-Repo Repositories List, Stacked Changes & Unified/Grouped History UI

**Files:**
- Create: `frontend/src/components/history/HistoryFilterBar.tsx`
- Create: `frontend/src/components/history/UnifiedTimelineView.tsx`
- Create: `frontend/src/components/history/GroupedHistoryView.tsx`
- Create: `frontend/src/components/history/HistoryCanvas.tsx`
- Create: `frontend/src/components/repository/changes/MultiRepoChangesPanel.tsx`
- Modify: `frontend/src/components/repository/RepoTree.tsx`
- Modify: `frontend/src/components/repository/RepoRow.tsx`

**Interfaces:**
- Consumes: `workspaceStore`, `historyStore`, `repoStore` (for staging/committing/diffs), existing `GitGraphView.tsx`, and `DiffViewer.tsx`.
- Produces:
  - Updated `RepoTree.tsx` / `RepoRow.tsx`: checkboxes on every repo row, `Select All / Dirty / Clear` bar, repo-name single-focus click + "Back to N selected" pill.
  - `MultiRepoChangesPanel.tsx`: collapsible per-repo uncommitted changes blocks stacked in the sidebar when multiple repos are selected, with inline commit composer per repo.
  - `HistoryCanvas.tsx`: main-canvas History view that automatically renders `GitGraphView` when 1 repo is active, or `UnifiedTimelineView` / `GroupedHistoryView` (toggleable via `HistoryFilterBar`) when 2+ repos are active, with a resizable bottom/right **Commit Diff Inspector** opening immediately on commit click without changing the repo selection.

- [ ] **Step 1: Add checkboxes and multi-select controls to `RepoTree.tsx` and `RepoRow.tsx`**
  Wire checkbox clicks to `toggleRepoChecked`, row name clicks to `focusSingleRepo`, and render the "Back to N selected" restoration banner when focused from a multi-select group.
- [ ] **Step 2: Create `MultiRepoChangesPanel.tsx`**
  Render collapsible stacked Changes blocks for each repo in `effectiveRepoPaths()`, reusing `StagedSection`, `UnstagedSection`, and `CommitComposer`.
- [ ] **Step 3: Create `HistoryFilterBar.tsx`, `UnifiedTimelineView.tsx`, `GroupedHistoryView.tsx`, and `HistoryCanvas.tsx`**
  Virtualize `UnifiedTimelineView` with `@tanstack/solid-virtual`; assign deterministic, theme-safe repo pill colors; include `Timeline | Grouped` toggle, `Current | All branches` toggle, search input, and Commit Diff Inspector pane on commit click. Keep every `.tsx` file under 350 lines.
- [ ] **Step 4: Verify typecheck, lint, tests, and backend checks**
  Run `go test -v -race ./backend/... && cd frontend && pnpm check && pnpm lint && pnpm test` and confirm PASS.
- [ ] **Step 5: Commit**
  Stage the new history and changes components and commit with message `feat(history): add multi-repo selection, unified timeline, grouped history, and stacked changes`.
