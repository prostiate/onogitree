# Coding Standards, Architecture Principles & Verification Rules

> [!NOTE]
> **Doc sync status: SYNCED** - last verified against code on `2026-12-14` (`AGENTS.md` + `CLAUDE.md`
> + `docs/README.md` sync registry). See [`docs/README.md`](./README.md) for the full docs map.

This document is the extended engineering reference for **OnoGitTree**. [`AGENTS.md`](../AGENTS.md) is
the concise enforceable version of these rules; keep both in sync.

> **Read before coding.** Every contributor and agent must read [`AGENTS.md`](../AGENTS.md) and this
> document before writing, editing, or reviewing code. The code is authoritative: if a rule and the
> code disagree, fix the code or the rule - never silently ignore it.

---

## 1. File & Component Size Limits (hard rule)

| Kind                                                                | Soft cap | Hard cap |
| :------------------------------------------------------------------ | :------- | :------- |
| Logic files - Go services/parsers/stores, TS stores/services/utils  | 300      | 400      |
| SolidJS components - views, panels, modals, layouts (`*.tsx`)       | 400      | 500      |

- **Soft cap**: plan the split; stop adding unrelated code.
- **Hard cap**: review blocker on new and changed files. Split by responsibility: sub-components,
  focused helper modules, domain Go files, or extracted SolidJS primitives. A file already over the
  hard cap must not grow beyond the minimal mechanical change required for the current task.
- **Exempt**: test files (`*_test.go`, `*.test.ts`, `*.spec.ts`), generated files (`frontend/wailsjs/`,
  `frontend/dist/`), lockfiles (`pnpm-lock.yaml`, `go.sum`), and CSS theme token sheets.

### Pre-existing large files (known tech debt)

Do NOT rewrite these in an unrelated PR; split them incrementally when you next work in them:

| File                                                            | Lines | Suggested split                                       |
| :-------------------------------------------------------------- | ----: | :---------------------------------------------------- |
| `frontend/src/store/repoStore.ts`                               |   585 | repo state, diff state, and commit/graph action slices |
| `frontend/src/components/modals/DiagnosticsModal.tsx`           |   580 | log viewer tab, telemetry tab, and export helpers     |
| `frontend/src/components/modals/OpenRepoModal.tsx`              |   441 | per-tab sub-components (local, scan, clone, recent)   |
| `frontend/src/components/modals/settings/AppearanceSection.tsx` |   413 | theme selector, color customizer, and font controls   |
| `app.go`                                                        |   407 | keep thin; move domain orchestration into `backend/*` |

Watch-list (between soft and hard cap): `frontend/src/services/wailsBridge.ts` (394),
`frontend/src/components/repository/diff/DiffHeader.tsx` (384),
`frontend/src/components/repository/changes/CommitChangesSection.tsx` (382),
`frontend/src/components/repository/changes/ChangesHeader.tsx` (365).

---

## 2. Core Architectural Philosophy: SOLID + KISS + DRY + YAGNI + TDD

Every component, service, and module in both the Go backend and SolidJS frontend must strictly adhere
to **SOLID**, **KISS**, **DRY/SSOT**, **YAGNI**, and **TDD**.

### Go Backend (`app.go`, `backend/*`)

1. **Single Responsibility (SRP)**:
   - `app.go`: Thin Wails IPC facade delegating to domain services.
   - `backend/git/runner.go`: Safe execution of system `git` with timeouts and per-repo locking.
   - `backend/git/parser.go`: Pure parsing of porcelain status, diff, and log output into Go structs.
   - `backend/git/branch.go`: Branch lifecycle operations (list, checkout, create, delete).
   - `backend/batch/pool.go`: Bounded goroutine worker pool and concurrency throttling.
   - `backend/db/sqlite.go`: Parameterized SQLite persistence and migrations.
   - `backend/workspace/scanner.go`: Recursive `.git` directory discovery.
   - `backend/system/`: Live telemetry (`telemetry.go`) and structured on-disk logging (`logger.go`).
2. **Open/Closed & Interface Segregation (OCP & ISP)**:
   - Define small, focused Go interfaces (`Runner`, `Scanner`, `RepositoryStore`) so unit tests can
     mock collaborators without spawning real OS processes.
3. **Dependency Inversion (DIP)**:
   - Higher-level services receive dependencies via constructors rather than global singletons.
4. **KISS**:
   - Prefer explicit Go error checking (`if err != nil { return nil, fmt.Errorf("...: %w", err) }`).
   - Avoid reflection or unnecessary meta-programming.
   - Keep goroutine lifecycles explicit with `context.Context` and clean cancellation.

### SolidJS Frontend (`frontend/src/*`)

1. **Single Responsibility (SRP)**:
   - Stores (`repoStore.ts`, `batchStore.ts`, `settingsStore.ts`) manage reactive state and IPC events.
   - Services (`wailsBridge.ts`) wrap Wails bindings in typed functions.
   - Components render UI and dispatch store actions; never call `window.go.*` directly in components.
2. **KISS & Fine-Grained Reactivity**:
   - Use SolidJS Signals (`createSignal`, `createMemo`, `createStore`) directly.
   - Components execute once: never destructure reactive props, keep `createEffect` minimal, and
     register cleanup handlers with `onCleanup`.
3. **DRY / SSOT & YAGNI**:
   - Reuse shared primitives in `frontend/src/components/common/` before creating new components.
   - Keep domain types in `frontend/src/types/git.ts` synchronized with `backend/git/types.go`.
   - Build only what the active task or spec requires; delete dead code in the same change.
4. **Strict TDD (`test-driven-development`)**:
   - Write a failing test first (**Red -> Verify Red -> Minimal Green -> Verify Green -> Refactor**)
     for Go backend logic (`*_test.go`) and frontend stores/utilities (`*.test.ts`).

---

## 3. Go Backend, SQLite & Security Invariants

- **No shell injection**: Always invoke Git via `exec.CommandContext(ctx, gitPath, args...)` with
  explicit argument slices. Never pass user-controlled paths, branch names, or commit messages to a
  shell (`sh -c`).
- **Non-interactive execution & bounded timeouts**: Set `GIT_TERMINAL_PROMPT=0` and
  `GIT_SSH_COMMAND="ssh -o BatchMode=yes"` on background/batch commands, and enforce explicit context
  timeouts so hung remotes cannot stall workers.
- **Concurrency safety**: Protect shared state with mutexes or channels and verify with `go test -race`.
- **Parameterized SQLite queries**: Every query in `backend/db/` must use `?` placeholders; string-concatenated
  SQL is banned. Run multi-write mutations inside a single SQLite transaction.
- **No secrets or sensitive leaks**: Never log credentials, auth tokens, or SSH keys. Never commit
  secrets, `.env` files, local `.db` files, or screenshots containing private/work repositories
  (see [`.gitignore`](../.gitignore)).

---

## 4. Package Manager & Strict TypeScript Policy

- **Package manager**: `pnpm` is mandated for `frontend/`.
- **Strict zero-`any` in production code (`frontend/src/**/*.{ts,tsx}`)**:
  - Compiler flags enforce `strict`, `noImplicitAny`, `strictNullChecks`, `noUnusedLocals`, and
    `noUnusedParameters`.
  - Every IPC payload, store model, diff object, and component prop must have an explicit TypeScript
    `interface` or `type`.
  - If an untyped third-party library or WebKit binding requires a cast, add an inline justification:
    ```typescript
    // JUSTIFICATION: Third-party library does not export typed global hook
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).SomeGlobal = ...;
    ```
  - **Test files exception**: unit tests (`*.test.ts`, `*.spec.ts`) may use loose mocks where needed
    to isolate edge cases.

---

## 5. Linting, Formatting & `.prettierignore`

- **Frontend**: `eslint` (`@typescript-eslint`) + `prettier` (`cd frontend && pnpm lint` / `pnpm format`).
- **Backend**: `go vet ./backend/...` + `gofmt`.
- **Markdown exclusion**: `.prettierignore` explicitly excludes `*.md` and `docs/**` so manual
  Markdown tables and ASCII diagrams are preserved intact.

---

## 6. Documentation Protocol (SSOT + DRY)

- **Code is authoritative**: Treat `docs/` as reference that may drift. Check [`docs/README.md`](./README.md)
  for each document's sync status and authoritative code source. When code diverges from a doc, update
  the doc or annotate it with a status banner.
- **Single source of truth (SSOT)**: Every rule, spec, and architecture decision has one canonical
  home in `docs/README.md`. Other docs summarize briefly and link to the home instead of copying lists.
- **Writing rules**:
  - Use relative links inside this repo (`./file.md`, `../README.md`). Never write local machine paths.
  - Never include secrets, tokens, personal emails, or private work repository names.
  - Plain English, sentence case, avoid em/en dashes in new docs.
  - Keep dated/historical records (`docs/prompts/`, `docs/superpowers/`) immutable.

---

## 7. Testing, Verification & Git Workflow

### Mandatory Verification Commands

- **Go backend tests (race detector)**: `go test -v -race ./backend/...`
- **Go vet**: `go vet ./backend/...`
- **Frontend typecheck**: `cd frontend && pnpm check`
- **Frontend lint**: `cd frontend && pnpm lint`
- **Frontend unit tests**: `cd frontend && pnpm test`
- **Full desktop build**: `make build`

### Git Protocol

1. Check the active Git branch before committing; use feature branches (`feat/...`, `fix/...`,
   `refactor/...`, `docs/...`, `chore/...`) for non-trivial changes and confirm before committing
   directly to `main`.
2. Write Conventional Commit messages (`feat:`, `fix:`, `refactor:`, `docs:`, `test:`, `chore:`);
   never add AI co-author lines.
3. Never run `git push` unless explicitly requested by the user.
