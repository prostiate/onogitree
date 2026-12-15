# Documentation Map & Sync Registry

> **Status:** Authoritative documentation index
> **Updated At:** `2026-12-15`
> **Primary References:** [`README.md`](../README.md), [`AGENTS.md`](../AGENTS.md), [`coding_standards_and_guidelines.md`](./coding_standards_and_guidelines.md)

This is the entry point for all project documentation in **OnoGitTree**. It records what each document
is for, whether it still matches the code, and which source is authoritative when they disagree.

> **Rule of thumb:** the code is always the source of truth. If a document and the code disagree,
> fix the document (or annotate it with a status banner) - never trust a document over the code.

---

## 1. Sync Registry

Status legend: **Synced** = matches current code · **Reference / Blueprint** = original pre-implementation
spec (verify against code before acting) · **Historical** = dated snapshot, do not rewrite.

| Document | Status | Authoritative code source | Purpose |
| :--- | :--- | :--- | :--- |
| [`AGENTS.md`](../AGENTS.md) | **Synced** | `app.go`, `backend/*`, `frontend/src/*`, `Makefile` | Concise enforceable AI and contributor rules, size caps, security invariants, and verification commands. |
| [`coding_standards_and_guidelines.md`](./coding_standards_and_guidelines.md) | **Synced** | `AGENTS.md`, `frontend/package.json`, `Makefile` | Extended coding standards, SOLID/KISS/DRY/YAGNI/TDD rules, size-cap watch-list, and docs protocol. |
| [`overview.md`](./overview.md) | **Synced** | `README.md`, `wails.json`, `go.mod`, `frontend/package.json` | High-level project vision, goals, and tech stack summary. |
| [`architecture_design.md`](./architecture_design.md) | Reference / Blueprint | `app.go`, `backend/*`, `frontend/src/services/wailsBridge.ts` | Go Wails backend, SQLite store, worker pool, and IPC architecture blueprint. |
| [`feature_specifications.md`](./feature_specifications.md) | Reference / Blueprint | `frontend/src/components/*`, `frontend/src/store/*` | Multi-repo tree, diff viewer, git graph, source control, and modal blueprints. |
| [`design_system_and_ui_spec.md`](./design_system_and_ui_spec.md) | Reference / Blueprint | `frontend/src/index.css`, `frontend/tailwind.config.js` | Color tokens, typography, and layout hierarchy specification. |
| [`audit_and_clarifications.md`](./audit_and_clarifications.md) | Reference / Blueprint | `backend/git/*`, `frontend/src/components/modals/*` | Pre-implementation design decisions and operational workflows. |
| [`tech_stack_recommendation.md`](./tech_stack_recommendation.md) | Historical | `go.mod`, `frontend/package.json` | Initial stack evaluation (Go + Wails v2 + SolidJS rationale). |
| [`technical_challenges_and_considerations.md`](./technical_challenges_and_considerations.md) | Reference / Blueprint | `backend/batch/pool.go`, `backend/git/runner.go` | Concurrency, performance, and cross-platform considerations. |
| [Multi-Repo Command Center redesign](./superpowers/specs/2026-12-14-multi-repo-command-center-design.md) | Reference / Blueprint | [Current implementation map](#current-implementation-map) | Approved redesign for the workspace shell, multi-repo history and changes, GitHub pull request review, and read-only code explorer. Registered on 2026-12-14. |

### Current Implementation Map

| Area | Backend and desktop IPC | Frontend |
| :--- | :--- | :--- |
| Workspace shell, 4-way split grid, Output Console, and appearance | [Application](../app.go), [main](../main.go) | [App](../frontend/src/App.tsx), [layout](../frontend/src/components/layout/), [workspace store](../frontend/src/store/workspaceStore.ts), [pane ops](../frontend/src/store/workspacePaneOps.ts), [Output Console](../frontend/src/components/layout/OutputConsoleDrawer.tsx), [appearance controls](../frontend/src/components/modals/settings/), [settings store](../frontend/src/store/settingsStore.ts), [design tokens and usage](../frontend/DESIGN.md) |
| Multi-workspace manager and `.onogitree-workspace` files | [SQLite workspaces](../backend/db/workspaces.go), [workspace IPC](../app_workspaces.go) | [Workspace Switcher](../frontend/src/components/layout/WorkspaceSwitcher.tsx), [workspace manager store](../frontend/src/store/workspaceManagerStore.ts), [workspace manager bridge](../frontend/src/services/workspaceManagerBridge.ts), [Welcome screen](../frontend/src/components/layout/WorkspaceHistoryView.tsx) |
| Unified multi-repo history, diffs, branch audit, repo actions, and working changes | [Git history](../backend/git/history.go), [status polling](../backend/git/status.go), [branch and diff](../backend/git/branch.go), [branch audit](../backend/git/branch_audit.go), [repo actions](../backend/git/repo_actions.go), [repo actions IPC](../app_repo_actions.go), [history IPC](../app_history.go) | [History views](../frontend/src/components/history/), [history store](../frontend/src/store/historyStore.ts), [diff viewer](../frontend/src/components/repository/DiffViewer.tsx), [virtual diff rows](../frontend/src/components/repository/diff/VirtualDiffRows.tsx), [branch audit](../frontend/src/components/repository/BranchAuditView.tsx), [repo context menu](../frontend/src/components/repository/repoContextMenu.tsx), [unified diff parser](../frontend/src/utils/unifiedDiff.ts), [working changes](../frontend/src/components/repository/changes/), [repository store](../frontend/src/store/repoStore.ts) |
| GitHub pull request review hub | [GitHub client and PR operations](../backend/github/), [GitHub IPC](../app_github.go) | [Review views](../frontend/src/components/pr/), [PR store](../frontend/src/store/prStore.ts), [PR list state](../frontend/src/store/prListState.ts), [GitHub bridge](../frontend/src/services/githubBridge.ts), [GitHub types](../frontend/src/types/github.ts) |
| AI commit message generator | [AI CLI runner and prompts](../backend/ai/), [AI IPC](../app_ai.go) | [AI settings store](../frontend/src/store/aiSettingsStore.ts), [AI bridge](../frontend/src/services/aiBridge.ts), [AI settings tab](../frontend/src/components/modals/settings/AISection.tsx), [CommitComposer](../frontend/src/components/repository/changes/CommitComposer.tsx) |
| Code explorer and cross-repo search/replace | [Workspace files](../backend/workspace/files.go), [workspace search/replace](../backend/workspace/search.go), [file IPC](../app_files.go) | [Explorer and search views](../frontend/src/components/explorer/), [explorer store](../frontend/src/store/explorerStore.ts), [explorer bridge](../frontend/src/services/explorerBridge.ts), [explorer types](../frontend/src/types/explorer.ts) |

---

## 2. Single Source of Truth (SSOT) & DRY Rules

Every fact, rule, and contract has exactly one canonical home:

- Do not copy tables, checklists, or rule lists across multiple documents. Summarize in one or two
  sentences and link to the home document instead.
- When a rule or behavior changes, update only its canonical home (and its `Updated At` timestamp if
  present).
- Minor fixes and refactors belong in Conventional Commit messages, not new standalone markdown files.

---

## 3. Writing Rules

- **Relative links only**: use relative paths inside this repository (`./file.md`, `../README.md`).
  Never write local machine paths (`/home/...`, `/Users/...`).
- **No secrets or private data**: never write passwords, API keys, tokens, personal emails, or
  private/work repository names in docs. Never commit screenshots containing private repositories.
- **Style**: plain English, sentence case, avoid em/en dashes in new docs. State what was verified
  and how.
- **Dated records**: local `docs/prompts/` (gitignored) and any future `docs/superpowers/` plans or
  specs are dated records; do not rewrite historical entries to match the present.
