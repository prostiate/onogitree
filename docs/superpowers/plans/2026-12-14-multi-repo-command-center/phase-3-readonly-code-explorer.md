# Phase 3: Read-Only Multi-Repo Code Explorer & Final Polish

> **Parent Index:** [`README.md`](./README.md)
> **Spec:** [`docs/superpowers/specs/2026-12-14-multi-repo-command-center-design.md`](../../specs/2026-12-14-multi-repo-command-center-design.md) (§4.4, §5)

**Phase Goal:** Add the read-only multi-repo Code Explorer (lazy `.gitignore`-aware directory tree, safe size-capped file reader with syntax highlighting and external editor handoff, and `Ctrl+P` cross-repo Quick Open) and complete final Impeccable polish and end-to-end verification.

---

### Task 1: Backend Safe Read-Only Workspace File Service (`backend/workspace/files.go` + `app_files.go`)

**Files:**
- Create: `backend/workspace/files.go`
- Create: `backend/workspace/files_test.go`
- Create: `app_files.go`

**Interfaces:**
- Consumes: Standard library `os`, `path/filepath`, `net/http` (`DetectContentType`), and `git check-ignore` / fast skip list (`.git`, `node_modules`, `dist`, `.next`, `.nuxt`, `target`).
- Produces:
  - Types: `FileEntry` (`Name string`, `RelPath string`, `IsDir bool`, `Size int64`, `IsIgnored bool`), `FileContentResult` (`RelPath string`, `RepoPath string`, `Content string`, `LineCount int`, `SizeBytes int64`, `IsBinary bool`, `IsTruncated bool`), `IndexedFile` (`RepoPath string`, `RepoName string`, `RelPath string`).
  - Functions:
    - `ListDirectory(ctx context.Context, repoPath string, relDir string, showHidden bool) ([]FileEntry, error)` (directories sorted before files, alphabetical).
    - `ReadFileSafe(repoPath string, relPath string, maxBytes int64) (*FileContentResult, error)` (defaults `maxBytes` to 1 MB; rejects path traversal outside `repoPath`; detects binary content; returns `IsTruncated: true` without loading huge files into RAM).
    - `IndexWorkspaceFiles(ctx context.Context, repoPaths []string, maxFilesPerRepo int) ([]IndexedFile, error)` (concurrent bounded walk for `Ctrl+P` quick open).
  - Wails IPC facade in `app_files.go` exposing `ListRepoDirectory`, `ReadRepoFile`, `IndexWorkspaceFiles`, and `OpenFileInExternalEditor(repoPath, relPath, editorCmd)`.

- [ ] **Step 1: Write failing unit tests in `backend/workspace/files_test.go`**
  Test cases: (a) `ListDirectory` sorts directories first, skips `.git` and `node_modules` when `showHidden=false`, and includes them when `showHidden=true`; (b) `ReadFileSafe` reads UTF-8 source files with accurate `LineCount`; (c) **Review Focus #4**: `ReadFileSafe` rejects `../../etc/passwd` path traversal with an explicit error, flags binary files (NUL bytes / PNG header) with `IsBinary: true` and empty `Content`, and flags files exceeding `maxBytes` with `IsTruncated: true`; (d) `IndexWorkspaceFiles` indexes files across multiple temp repos cleanly under `-race`.
- [ ] **Step 2: Run tests to verify failure**
  Run `go test -v -race ./backend/workspace/...` and confirm FAIL.
- [ ] **Step 3: Implement `backend/workspace/files.go` and `app_files.go`**
  Enforce `filepath.Clean` + symlink/prefix containment check against `repoPath` before any `os.ReadDir` or `os.Open`. Keep each file under 300 lines.
- [ ] **Step 4: Run backend tests and vet**
  Run `go test -v -race ./backend/... && go vet ./backend/...` and confirm PASS.
- [ ] **Step 5: Commit**
  Stage `backend/workspace/files.go`, `backend/workspace/files_test.go`, and `app_files.go` and commit with message `feat(explorer): add safe read-only workspace file listing, reader, and indexer`.

---

### Task 2: Frontend `explorerStore.ts`, `CodeExplorerTree.tsx`, `CodeReaderView.tsx` & `QuickOpenModal.tsx`

**Files:**
- Create: `frontend/src/types/explorer.ts`
- Create: `frontend/src/store/explorerStore.ts`
- Create: `frontend/src/store/explorerStore.test.ts`
- Create: `frontend/src/components/explorer/CodeExplorerTree.tsx`
- Create: `frontend/src/components/explorer/CodeReaderView.tsx`
- Create: `frontend/src/components/explorer/QuickOpenModal.tsx`
- Modify: `frontend/src/services/wailsBridge.ts`
- Modify: `frontend/src/App.tsx`

**Interfaces:**
- Consumes: `app_files.go` bindings via `wailsBridge.ts`, `workspaceStore` (`openTab`), `settingsStore` (`monoFont`, `monoFontSize`, `wordWrap`), `syntaxHighlight.ts`, `FileIcon.tsx`.
- Produces:
  - `explorerStore.ts`: lazy directory cache keyed by `repoPath::relDir`, `showHidden()`, `openFileResult()`, `fileIndex()`, `quickOpenVisible()`, plus actions `toggleFolder(repoPath, relDir)`, `openFile(repoPath, relPath)`, `refreshFileIndex(repoPaths)`, `searchFiles(query)`.
  - `CodeExplorerTree.tsx`: sidebar panel when Code Explorer activity is active, showing all workspace repos as top-level expandable roots with lazy directory loading and show-hidden toggle.
  - `CodeReaderView.tsx`: read-only syntax-highlighted file tab with line numbers, in-file search (`Ctrl+F`), word-wrap toggle, copy path button, binary/truncated notice card, and **Open in External Editor** button.
  - `QuickOpenModal.tsx`: `Ctrl+P` cross-repo fuzzy file picker showing repo pill + relative path with keyboard navigation (`Up`/`Down`/`Enter`/`Esc`).

- [ ] **Step 1: Write failing tests in `frontend/src/store/explorerStore.test.ts`**
  Test cases: (a) `toggleFolder` fetches directory contents once and serves from cache on re-expand; (b) `openFile` opens/activates a `"file"` tab in `workspaceStore` and stores the `FileContentResult`; (c) `searchFiles("auth")` ranks exact basename matches ahead of deep path matches across multiple repos.
- [ ] **Step 2: Run tests to verify failure**
  Run `cd frontend && pnpm test src/store/explorerStore.test.ts` and confirm FAIL.
- [ ] **Step 3: Implement `explorer.ts`, `wailsBridge.ts` bindings, `explorerStore.ts`, and the 3 explorer components**
  Wire `CodeExplorerTree` into the Sidebar when `activeActivity === "explorer"`, `CodeReaderView` into Main Canvas `"file"` tabs, and `Ctrl+P` global shortcut for `QuickOpenModal` in `App.tsx` (with `onCleanup`). Keep every file under 350 lines with zero `any`.
- [ ] **Step 4: Run tests, typecheck, and lint**
  Run `cd frontend && pnpm test && pnpm check && pnpm lint` and confirm PASS.
- [ ] **Step 5: Commit**
  Stage the explorer store, tests, types, bridge, and components and commit with message `feat(explorer): add read-only multi-repo code explorer, reader, and Ctrl+P quick open`.

---

### Task 3: Final Impeccable Polish, Size-Cap Audit & End-to-End Verification

**Files:**
- Modify: `docs/README.md` (add sync registry entry for the approved spec and new modules)
- Read: `.agents/skills/impeccable/reference/polish.md`

**Interfaces:**
- Consumes: All Phase 0-3 deliverables and `AGENTS.md` verification gates.
- Produces: Clean, verified production desktop binary, audited file line counts, updated `docs/README.md`, and zero lint/type/race warnings.

- [ ] **Step 1: Audit file size limits against `AGENTS.md`**
  Check line counts of all new and modified `.go`, `.ts`, and `.tsx` files to confirm every logic file is <= 400 lines and every `.tsx` component is <= 500 lines, and that pre-existing large files (`app.go`, `repoStore.ts`) did not grow.
- [ ] **Step 2: Run Impeccable polish pass on Warm Dark & Warm Light parity**
  Verify every new panel (`ActivityRail`, `WorkspaceTabBar`, `UnifiedTimelineView`, `GroupedHistoryView`, `PrDetailView`, `PrFilesDiffView`, `CodeExplorerTree`, `CodeReaderView`, `QuickOpenModal`, `AppearanceSection`) for contrast, spacing rhythm, keyboard focus rings, and empty/error states in both Warm Dark and Warm Light.
- [ ] **Step 3: Update `docs/README.md`**
  Register the approved redesign spec in the sync registry with today's date.
- [ ] **Step 4: Run full verification suite**
  Run `go test -v -race ./backend/... && go vet ./backend/... && cd frontend && pnpm check && pnpm lint && pnpm test && cd .. && make build` and confirm every check exits 0.
- [ ] **Step 5: Commit**
  Stage any polish fixes and `docs/README.md` and commit with message `chore(polish): verify size caps, theme parity, and update docs sync registry`.
