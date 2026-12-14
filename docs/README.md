# Documentation Map & Sync Registry

> **Status:** Authoritative documentation index
> **Updated At:** `2026-12-14 14:20 WIB (UTC+7)`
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
