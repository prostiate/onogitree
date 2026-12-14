# OnoGitTree Multi-Repo Command Center Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refactor and redesign OnoGitTree into a calm, zero-lag multi-repository Git command center with unified multi-repo history, full GitHub PR review (including pending reviews, viewed checkboxes, thread resolution, local checkout, and merge controls), read-only cross-repo code browsing, and an Impeccable-crafted warm dark/light Ocean Blue interface.

**Architecture:** The Go backend expands with focused domain packages (`backend/git/history.go`, `backend/github/`, `backend/workspace/files.go`) exposed through thin Wails facade files (`app_github.go`, `app_files.go`) so `app.go` stays within size limits. The SolidJS frontend splits monolithic state out of `repoStore.ts` into dedicated stores (`workspaceStore.ts`, `historyStore.ts`, `prStore.ts`, `explorerStore.ts`, upgraded `settingsStore.ts`) rendered inside a flexible Activity Rail + Left/Right flippable Sidebar + Wide Main Canvas with single-pane top tabs.

**Tech Stack:** Go 1.23+ (Wails v2), SolidJS + TypeScript (strict zero-`any`), Tailwind CSS v3, `@kobalte/core`, `@tanstack/solid-virtual`, `lucide-solid`, PrismJS, embedded SQLite, Git CLI, GitHub CLI (`gh`), Vitest.

**Spec:** [`docs/superpowers/specs/2026-12-14-multi-repo-command-center-design.md`](../../specs/2026-12-14-multi-repo-command-center-design.md)

---

## Global Constraints

- File size limits from [`AGENTS.md`](../../../../AGENTS.md): logic files (`*.go`, `*.ts`) soft cap 300 / hard cap 400 lines; SolidJS components (`*.tsx`) soft cap 400 / hard cap 500 lines. Pre-existing large files (`app.go`, `repoStore.ts`) must not grow.
- Zero `any` in production TypeScript (`frontend/src/**/*.{ts,tsx}`); test files (`*.test.ts`) are exempt.
- All Git and `gh` CLI calls use `exec.CommandContext` with explicit argument slices (no shell concatenation) and bounded timeouts. Never store or log raw GitHub auth tokens.
- Dual warm theme parity is mandatory: every new or redesigned component must look crisp in both Warm Dark (daily driver) and Warm Light (high-focus mode) with the Ocean Blue accent.
- Typography defaults: `Inter Variable` for UI, `Liberation Mono` for code/diffs/hashes.
- Strict TDD (`Red -> Verify Red -> Minimal Green -> Verify Green -> Refactor`) on all Go backend services and frontend stores/utilities.
- Never push (`git push`) unless explicitly requested; use Conventional Commits with no AI co-author lines.

---

## Review Focus (Uncovered Edge Cases Pinned to Tasks)

1. **Non-GitHub or missing-remote repositories in PR Hub**: A workspace often mixes GitHub repos, local-only repos without `origin`, or non-GitHub remotes. `backend/github/client.go` must skip non-GitHub repos gracefully without failing the PR list for the remaining repos (pinned in Phase 2, Task 1).
2. **Dirty working tree during PR local checkout**: Clicking "Checkout PR Locally" on a repo with uncommitted changes must surface a clear non-destructive error instead of silently losing work (pinned in Phase 2, Task 3).
3. **Unauthenticated or missing `gh` CLI**: If `gh` is missing or logged out, the PR Hub must display an actionable setup state rather than spinning or throwing unhandled errors (pinned in Phase 2, Task 4).
4. **Binary, huge, or path-traversal file reads in Code Explorer**: Reading a binary file, a file over 1 MB, or a crafted `../` path must be rejected cleanly with a typed preview notice and never escape the repository root (pinned in Phase 3, Task 1).
5. **Partial failure during concurrent multi-repo history fetch**: If 1 of 6 selected repos has an unborn `HEAD` (zero commits yet) or a broken ref, `GetMultiRepoHistory` must still return commits from the other 5 repos plus per-repo error metadata (pinned in Phase 1, Task 1).

---

## Phase Index

| Phase | Plan File | Deliverable | Depends On |
| :--- | :--- | :--- | :--- |
| **Phase 0** | [`phase-0-impeccable-design-system.md`](./phase-0-impeccable-design-system.md) | Impeccable `PRODUCT.md` + `DESIGN.md`, warm dark/light Ocean Blue tokens, Inter Variable + Liberation Mono typography, refactored `settingsStore.ts`, redesigned `AppearanceSection.tsx`, 1-click theme toggle. | None |
| **Phase 1** | [`phase-1-shell-and-multi-repo-history.md`](./phase-1-shell-and-multi-repo-history.md) | Flexible shell (`ActivityRail`, Left/Right sidebar flip, `WorkspaceTabBar`), `workspaceStore.ts`, `backend/git/history.go`, `historyStore.ts`, Unified Activity Timeline, Grouped History, single-repo DAG integration, and stacked multi-repo Changes. | Phase 0 |
| **Phase 2** | [`phase-2-github-pr-review-hub.md`](./phase-2-github-pr-review-hub.md) | `backend/github/` (`gh` REST/GraphQL client, PR read/actions), `app_github.go`, `prStore.ts`, unified PR list, full PR detail & files diff with Viewed checkboxes, pending review + inline threads + resolve/unresolve, local checkout, and merge/squash/rebase + delete branch modal. | Phase 1 |
| **Phase 3** | [`phase-3-readonly-code-explorer.md`](./phase-3-readonly-code-explorer.md) | `backend/workspace/files.go`, `app_files.go`, `explorerStore.ts`, lazy multi-repo `CodeExplorerTree`, syntax-highlighted `CodeReaderView`, `Ctrl+P` `QuickOpenModal`, external editor handoff, and final verification + Impeccable polish pass. | Phase 1 |

---

## Verification Gate (Run After Every Phase)

- Backend tests with race detector: `go test -v -race ./backend/...`
- Backend vet: `go vet ./backend/...`
- Frontend typecheck: `cd frontend && pnpm check`
- Frontend lint: `cd frontend && pnpm lint`
- Frontend unit tests: `cd frontend && pnpm test`
- Desktop production build (final phase): `make build`
