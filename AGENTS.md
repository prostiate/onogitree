# Repository Guidelines & AI Rules for OnoGitTree

> **ALWAYS READ THIS FIRST.** Before writing, editing, or reviewing any code in this repo, read this
> file in full AND [`docs/coding_standards_and_guidelines.md`](./docs/coding_standards_and_guidelines.md)
> (the extended version of the same rules). Agents: load both at the start of every session - do not
> rely on memory or on auto-loading. The code is authoritative; if a rule and the code disagree, fix
> the code or the rule, never silently ignore it. Reviewers reject changes that break the invariants below.

You are a Senior Desktop Systems & Frontend Engineer working on **OnoGitTree**, a native multi-repository
Git GUI built with **Go (Wails v2)**, **SolidJS + TypeScript**, **Tailwind CSS**, and **embedded SQLite**.
Implement requested features by strictly adhering to the guidelines, architecture, and workflows below.

---

## 1. Repository Architecture & Directory Map

- **Desktop App Entry & Wails IPC Facades**:
  - `main.go`: Wails v2 runtime bootstrap, embedded `frontend/dist` asset server, and embedded `build/appicon.png`
  - `app.go`, `app_ai.go`, `app_files.go`, `app_github.go`, `app_history.go`, `app_workspaces.go`: Thin typed Wails IPC bridges exposing Go services to SolidJS
- **Go Backend (`backend/`)**:
  - `backend/git/`: System Git CLI runner (`runner.go`), porcelain/diff/log parsers (`parser.go`), branch lifecycle (`branch.go`), concurrent multi-repo history (`history.go`), domain types (`types.go`)
  - `backend/github/`: GitHub CLI (`gh`) REST/GraphQL client (`client.go`), PR listing/detail/diffs/actions (`pr_read.go`, `pr_files.go`, `pr_actions.go`)
  - `backend/ai/`: Local CLI (`claude`, `codex`, `agy`) commit message generator (`commit.go`, `types.go`)
  - `backend/batch/`: Bounded goroutine worker pool for concurrent Pull/Fetch/Push/Refresh (`pool.go`)
  - `backend/db/`: Embedded SQLite persistence (`sqlite.go`, `workspaces.go`) for multi-workspace presets, repositories, and settings
  - `backend/workspace/`: Recursive `.git` discovery (`scanner.go`), `os.OpenRoot`-contained file explorer (`files.go`), and cross-repo search/replace (`search.go`)
  - `backend/system/`: Live memory/goroutine telemetry (`telemetry.go`) and persistent structured logging (`logger.go`)
- **SolidJS Frontend (`frontend/`, managed with `pnpm`)**:
  - `frontend/src/store/`: Fine-grained SolidJS stores (`repoStore.ts`, `batchStore.ts`, `settingsStore.ts`, `workspaceStore.ts`, `workspacePaneOps.ts`, `workspaceManagerStore.ts`, `historyStore.ts`, `prStore.ts`, `explorerStore.ts`, `aiSettingsStore.ts`)
  - `frontend/src/services/`: Typed wrappers over generated Wails bindings (`wailsBridge.ts`, `aiBridge.ts`, `explorerBridge.ts`, `githubBridge.ts`, `workspaceManagerBridge.ts`)
  - `frontend/src/components/`: Modular UI (`common/`, `explorer/`, `history/`, `layout/`, `modals/`, `pr/`, `repository/{changes,dashboard,diff,graph}/`)
  - `frontend/src/utils/`: Pure helpers (`fileTree.ts`, `syntaxHighlight.ts`, `unifiedDiff.ts`)
  - `frontend/src/types/`: Shared TypeScript domain contracts (`git.ts`, `ai.ts`, `explorer.ts`, `github.ts`, `workspace.ts`)

---

## 2. File & Component Size Limits (hard rule)

| Kind                                                                | Soft cap | Hard cap |
| :------------------------------------------------------------------ | :------- | :------- |
| Logic files - Go services/parsers/stores, TS stores/services/utils  | 300      | 400      |
| SolidJS components - views, panels, modals, layouts (`*.tsx`)       | 400      | 500      |

- **Soft cap**: plan the split; do not keep adding unrelated code.
- **Hard cap**: **review blocker on new and changed files.** Split by responsibility - sub-components,
  focused helper modules, domain Go files, or extracted SolidJS primitives. A file already over the
  cap must not grow beyond the minimal mechanical change required.
- **Exempt**: test files (`*_test.go`, `*.test.ts`, `*.spec.ts`), generated files (`frontend/wailsjs/`,
  `frontend/dist/`), lockfiles (`pnpm-lock.yaml`, `go.sum`), and CSS theme token sheets.
- **Pre-existing large files (known tech debt - do NOT rewrite in an unrelated PR; split incrementally
  when you next work in them)**:
  - `frontend/src/store/repoStore.ts` (~585 lines) - split into repo state, diff state, and commit/graph actions
  - `frontend/src/components/modals/DiagnosticsModal.tsx` (~580 lines) - extract log viewer and telemetry tabs
  - `frontend/src/components/modals/OpenRepoModal.tsx` (~441 lines) - extract per-tab views
  - `frontend/src/components/modals/settings/AppearanceSection.tsx` (~413 lines) - extract theme/color pickers
  - `app.go` (~407 lines) - keep thin; delegate domain logic to `backend/*` services

---

## 3. UI/UX & Styling Guidelines

- **Design System & Theme Parity**:
  - Follow the dark carbon & warm eye-friendly light theme tokens defined in `frontend/src/index.css`
    and `frontend/tailwind.config.js`. Every new UI element MUST look crisp in **both dark and light mode**.
  - Reuse shared components in `frontend/src/components/common/` (`ContextMenu.tsx`, `CustomSelect.tsx`,
    `FileIcon.tsx`, `FileTypeBadge.tsx`, `GenericFileTree.tsx`, `RefBadgePills.tsx`, `StatusBadge.tsx`)
    before creating new ones.
  - Use `@kobalte/core` for accessible primitives, `@tanstack/solid-virtual` for long lists/trees,
    and `lucide-solid` for icons.
  - Apply the `frontend-design`, `impeccable`, and `antislop` skills for UI polish, density, and microcopy.
  - Keep layout compact, keyboard-accessible, and faithful to a high-density developer tool.

---

## 4. Architecture & Code Quality (SOLID + KISS + DRY + YAGNI + TDD are hard rules)

### SOLID - one reason to change per unit

1. **Single Responsibility**: one responsibility per file, struct, store, or component. `app.go` is a
   thin IPC facade; `backend/git/runner.go` runs Git; `parser.go` parses output; `sqlite.go` persists data;
   stores hold reactive state; components render UI and dispatch store actions.
2. **Open/Closed**: extend via small Go interfaces (`Runner`, `Scanner`, `RepositoryStore`) and SolidJS
   props/children rather than editing core primitives for one-off variants.
3. **Liskov & Interface Segregation**: keep Go interfaces and TypeScript types narrow and explicit.
4. **Dependency Inversion**: frontend components never call `window.go.*` directly - all IPC goes
   through `frontend/src/services/wailsBridge.ts` and the stores. Go services accept dependencies via
   constructors so unit tests can mock without spawning OS processes.

### KISS, DRY / SSOT, YAGNI & Strict TDD

- **KISS**: prefer simple, explicit Go error handling (`if err != nil { return ..., fmt.Errorf(...) }`)
  and direct SolidJS Signals (`createSignal`, `createMemo`, `createStore`). No premature abstraction,
  no speculative wrappers, and **no dead code** (delete unused exports, branches, and commented-out
  code in the same change).
- **DRY / SSOT**: declare Git/IPC types once (`backend/git/types.go` + `frontend/src/types/git.ts`);
  keep Wails IPC bindings centralized in `wailsBridge.ts`; keep theme tokens centralized in `index.css`.
- **YAGNI**: build only what the active task or spec requires.
- **Strict TDD (`test-driven-development`)**: write a failing test first (**Red -> Verify Red ->
  Minimal Green -> Verify Green -> Refactor**) for Go backend logic (`*_test.go`) and frontend
  stores/utils (`*.test.ts`).

### Go Backend & SQLite Rules

- **No shell injection**: execute Git via `exec.CommandContext(ctx, gitPath, args...)` with explicit
  argument slices - NEVER concatenate user input into a shell string (`sh -c`).
- **Explicit timeouts & cancellation**: every Git command and batch worker uses `context.Context` with
  a bounded timeout and non-interactive env (`GIT_TERMINAL_PROMPT=0`, `GIT_SSH_COMMAND="ssh -o BatchMode=yes"`).
- **Concurrency safety**: protect shared mutable state with mutexes or channels; verify with `go test -race`.
- **Parameterized SQL only**: all SQLite queries in `backend/db/` use `?` placeholders; string-concatenated
  SQL is banned. Wrap multi-statement writes in a single transaction.

### SolidJS Frontend & Strict TypeScript Rules

- **Strict zero-`any` in production code** (`frontend/src/**/*.{ts,tsx}`): every IPC payload, store
  slice, and component prop must have explicit types. If an untyped third-party binding forces a cast,
  add an inline `// JUSTIFICATION:` comment explaining why. Test files (`*.test.ts`) are exempt.
- **SolidJS reactivity correctness**: components run once; never destructure reactive props; keep
  `createEffect` minimal and pure of unintended loops; clean up listeners with `onCleanup`.

### Security Rules

- **Never commit secrets, credentials, tokens, `.env` files, local `.db` files, or screenshots**
  containing work or personal repo names (enforced by `.gitignore`).
- Never log raw auth tokens, SSH keys, or credential helper output in `backend/system/logger.go` or
  the Diagnostics modal.

---

## 5. Documentation Protocol (SSOT + DRY)

- **Code is authoritative, never the docs.** Treat `docs/` as reference that may drift - check
  [`docs/README.md`](./docs/README.md) (the documentation map and sync registry) before relying on a doc.
  When code and a doc disagree, update the doc (or add a status banner) - never trust the doc over code.
- **SSOT + DRY**: every fact, rule, and spec has one canonical home listed in `docs/README.md`. Other
  docs summarize briefly and link to the home instead of copying tables or checklists.
- **Writing rules**:
  - Use relative links inside this repository (`./file.md`, `../README.md`). Never write local machine paths.
  - Never write secrets, tokens, private repo names, or personal emails in docs.
  - Plain English, sentence case, avoid em/en dashes in new docs.
  - Dated records (`docs/prompts/`, `docs/superpowers/`) are immutable snapshots; do not rewrite history.
- **Minor fixes / refactors**: rely on Conventional Commit messages rather than creating redundant docs.

---

## 6. Validation, Workflow & Git Protocol

- **Installed Agent Skills (`.agents/skills/`)**:
  - Use the structured workflows of installed skills: `brainstorming`, `writing-plans`, `executing-plans`,
    `subagent-driven-development`, `test-driven-development`, `systematic-debugging`,
    `verification-before-completion`, `writing-skills`, `frontend-design`, `ui-ux-pro-max`, `impeccable`,
    and the `antislop` suite (`antislop`, `antislop-ui`, `antislop-copywriting`, `antislop-human`,
    `antislop-layoutmobile`).
- **Mandatory Verification Before Completion**:
  - Backend tests (with race detector): `go test -v -race ./backend/...`
  - Backend vet: `go vet ./backend/...`
  - Frontend typecheck: `cd frontend && pnpm check`
  - Frontend lint: `cd frontend && pnpm lint`
  - Frontend unit tests: `cd frontend && pnpm test`
  - Format frontend code: `cd frontend && pnpm format` (note: `.prettierignore` excludes `*.md` and `docs/`)
- **Git Branch & Commit Protocol**:
  1. Check current branch before committing. Use feature branches (`feat/...`, `fix/...`, `refactor/...`,
     `docs/...`, `chore/...`) for non-trivial changes; ask the user before committing directly to `main`.
  2. Use Conventional Commits (`feat:`, `fix:`, `refactor:`, `docs:`, `test:`, `chore:`); never add AI
     co-author lines.
  3. **DO NOT PUSH** (`git push` is forbidden unless explicitly requested by the user).

---

## 7. Tech Stack Documentation & References

- **Wails v2**: <https://wails.io/docs/introduction>
- **SolidJS**: <https://docs.solidjs.com>
- **Go Standard Library**: <https://pkg.go.dev/std>
- **Tailwind CSS v3**: <https://v3.tailwindcss.com/docs>
- **Kobalte UI**: <https://kobalte.dev/docs/core/overview/introduction>
- **TanStack Solid Virtual**: <https://tanstack.com/virtual/latest>
- **Vitest**: <https://vitest.dev>
