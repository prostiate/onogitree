# Phase 2: Full GitHub Pull Request Review Hub

> **Parent Index:** [`README.md`](./README.md)
> **Spec:** [`docs/superpowers/specs/2026-12-14-multi-repo-command-center-design.md`](../../specs/2026-12-14-multi-repo-command-center-design.md) (§4.3, §5)

**Phase Goal:** Build the `backend/github/` service wrapping the authenticated `gh` CLI (REST + GraphQL) and the full SolidJS GitHub PR Review Hub: unified open PR list across selected repos, PR overview + CI checks + conversation, file-by-file diff with GitHub-synced "Viewed" checkboxes and progress indicator, full GitHub pending-review workflow + immediate comments + resolve/unresolve threads, local PR branch checkout, and merge/squash/rebase with optional branch deletion.

---

### Task 1: Backend GitHub CLI Client & Remote Slug Resolver (`backend/github/client.go`)

**Files:**
- Create: `backend/github/types.go`
- Create: `backend/github/client.go`
- Create: `backend/github/client_test.go`

**Interfaces:**
- Consumes: `backend/git/runner.go` (`Runner` interface) to read `git remote get-url origin`.
- Produces:
  - Interface: `GHRunner` (`RunGH(ctx context.Context, dir string, args ...string) (string, error)`).
  - Function: `ParseGitHubRemote(remoteURL string) (owner string, repo string, ok bool)` supporting `https://github.com/owner/repo(.git)` and `git@github.com:owner/repo(.git)`.
  - Method: `(c *Client) CheckAuth(ctx context.Context) (GHAuthStatus, error)` returning `Installed`, `Authenticated`, `Username`.
  - Method: `(c *Client) ResolveRepoSlug(ctx context.Context, repoPath string) (owner string, repo string, ok bool)`.

- [ ] **Step 1: Write failing unit tests in `backend/github/client_test.go`**
  Test cases: (a) parses HTTPS and SSH GitHub URLs with and without `.git`; (b) **Review Focus #1**: returns `ok = false` cleanly for GitLab URLs, local file paths, or missing `origin` remote without panicking or erroring out the batch; (c) parses `gh auth status` output into `GHAuthStatus` without leaking any token strings; (d) enforces non-interactive env and explicit context timeout.
- [ ] **Step 2: Run tests to verify failure**
  Run `go test -v -race ./backend/github/...` and confirm FAIL.
- [ ] **Step 3: Implement `backend/github/types.go` and `backend/github/client.go`**
  Define all PR domain structs (`PullRequestSummary`, `PullRequestDetail`, `PRCheckRun`, `PRFile`, `PRReviewThread`, `PRComment`, `PRPendingReview`, `MergeMethod`, `ReviewEvent`) and implement `GHRunner` via `exec.CommandContext(ctx, ghPath, args...)` with explicit argument slices.
- [ ] **Step 4: Run tests and vet**
  Run `go test -v -race ./backend/github/... && go vet ./backend/...` and confirm PASS.
- [ ] **Step 5: Commit**
  Stage `backend/github/types.go`, `backend/github/client.go`, and `backend/github/client_test.go` and commit with message `feat(github): add gh CLI client, PR types, and GitHub remote slug parser`.

---

### Task 2: Backend PR Read & GraphQL Fetchers (`backend/github/pr_read.go`)

**Files:**
- Create: `backend/github/pr_read.go`
- Create: `backend/github/pr_read_test.go`

**Interfaces:**
- Consumes: `Client`, `GHRunner`, `ParseGitHubRemote` from Task 1.
- Produces:
  - `(c *Client) ListPullRequestsAcrossRepos(ctx context.Context, repoPaths []string, state string) ([]PullRequestSummary, []RepoPRError, error)` (concurrent bounded fetch across repos, skipping non-GitHub repos cleanly).
  - `(c *Client) GetPullRequestDetail(ctx context.Context, repoPath string, number int) (*PullRequestDetail, error)` (GraphQL query returning PR node ID, body, author, branches, mergeable state, CI statusCheckRollup, review threads with `isResolved` + line/side metadata, existing `PENDING` review ID + draft comments, and per-file `viewerViewedState` `VIEWED | UNVIEWED | DISMISSED`).
  - `(c *Client) GetPullRequestDiff(ctx context.Context, repoPath string, number int) (string, error)` (via `gh pr diff`).

- [ ] **Step 1: Write failing unit tests in `backend/github/pr_read_test.go`**
  Test with mocked `GHRunner`: (a) `ListPullRequestsAcrossRepos` aggregates PRs from 2 GitHub repos while skipping 1 non-GitHub repo and preserving sort order by `UpdatedAt` descending; (b) `GetPullRequestDetail` maps GraphQL `files.nodes[].viewerViewedState`, `reviewThreads.nodes[].isResolved`, `reviews` (extracting active `PENDING` review ID and draft comments), and `statusCheckRollup` accurately.
- [ ] **Step 2: Run tests to verify failure**
  Run `go test -v -race ./backend/github/...` and confirm FAIL.
- [ ] **Step 3: Implement `backend/github/pr_read.go`**
  Implement concurrent bounded repo PR listing and single-roundtrip GraphQL detail fetcher via `gh api graphql`. Keep file under 300 lines.
- [ ] **Step 4: Run tests and vet**
  Run `go test -v -race ./backend/github/... && go vet ./backend/...` and confirm PASS.
- [ ] **Step 5: Commit**
  Stage `backend/github/pr_read.go` and `backend/github/pr_read_test.go` and commit with message `feat(github): implement multi-repo PR listing and GraphQL detail fetcher`.

---

### Task 3: Backend PR Review, Viewed-State, Thread Resolution, Checkout & Merge Actions (`backend/github/pr_actions.go` + `app_github.go`)

**Files:**
- Create: `backend/github/pr_actions.go`
- Create: `backend/github/pr_actions_test.go`
- Create: `app_github.go`

**Interfaces:**
- Consumes: `Client`, `GHRunner`, `git.Runner` (to check dirty working tree before local PR checkout).
- Produces:
  - `(c *Client) SetFileViewed(ctx context.Context, prNodeID string, path string, viewed bool) error` (`markFileAsViewed` / `unmarkFileAsViewed` GraphQL mutations).
  - `(c *Client) AddIssueComment(ctx context.Context, repoPath string, number int, body string) error`.
  - `(c *Client) StartPendingReview(ctx context.Context, prNodeID string) (reviewID string, err error)` (`addPullRequestReview` without event).
  - `(c *Client) AddInlineReviewComment(ctx context.Context, input InlineCommentInput) (*PRComment, error)` (supports both immediate single comment and attaching to an existing `PENDING` review ID, plus replying to an existing thread ID).
  - `(c *Client) DeletePendingComment(ctx context.Context, commentNodeID string) error`.
  - `(c *Client) SubmitReview(ctx context.Context, prNodeID string, pendingReviewID string, event ReviewEvent, body string) error` (`submitPullRequestReview` if pending review exists, else `addPullRequestReview` with `APPROVE | REQUEST_CHANGES | COMMENT`).
  - `(c *Client) SetReviewThreadResolved(ctx context.Context, threadNodeID string, resolved bool) error` (`resolveReviewThread` / `unresolveReviewThread`).
  - `(c *Client) CheckoutPRLocally(ctx context.Context, repoPath string, number int) error` (checks working tree cleanliness first, then runs `gh pr checkout`).
  - `(c *Client) MergePR(ctx context.Context, repoPath string, number int, method MergeMethod, deleteBranch bool) error` (`gh pr merge` with `--merge | --squash | --rebase` and optional `--delete-branch`).
  - Wails IPC facade methods in `app_github.go` exposing all read and action methods cleanly.

- [ ] **Step 1: Write failing unit tests in `backend/github/pr_actions_test.go`**
  Test with mocked `GHRunner` and `git.Runner`: (a) `SetFileViewed` invokes `markFileAsViewed` when `viewed=true` and `unmarkFileAsViewed` when `viewed=false`; (b) `SetReviewThreadResolved` invokes `resolveReviewThread` / `unresolveReviewThread`; (c) `SubmitReview` uses `submitPullRequestReview` when `pendingReviewID != ""` and `addPullRequestReview` when empty; (d) `MergePR` passes `--squash --delete-branch` when `method="squash"` and `deleteBranch=true`; (e) **Review Focus #2**: `CheckoutPRLocally` returns a clear dirty-working-tree error and does NOT execute `gh pr checkout` when `git status` reports uncommitted changes.
- [ ] **Step 2: Run tests to verify failure**
  Run `go test -v -race ./backend/github/...` and confirm FAIL.
- [ ] **Step 3: Implement `backend/github/pr_actions.go` and `app_github.go`**
  Ensure every `gh` invocation uses explicit argument slices and bounded context timeouts. Keep both files under 300 lines.
- [ ] **Step 4: Run backend tests and vet**
  Run `go test -v -race ./backend/... && go vet ./backend/...` and confirm PASS.
- [ ] **Step 5: Commit**
  Stage `backend/github/pr_actions.go`, `backend/github/pr_actions_test.go`, and `app_github.go` and commit with message `feat(github): add PR viewed state, pending reviews, thread resolution, checkout, and merge`.

---

### Task 4: Frontend `prStore.ts` & Unified PR List Panel (`PrListPanel.tsx`)

**Files:**
- Create: `frontend/src/types/github.ts`
- Create: `frontend/src/store/prStore.ts`
- Create: `frontend/src/store/prStore.test.ts`
- Create: `frontend/src/components/pr/PrListPanel.tsx`
- Modify: `frontend/src/services/wailsBridge.ts`

**Interfaces:**
- Consumes: `app_github.go` bindings via `wailsBridge.ts`, `workspaceStore` (`effectiveRepoPaths`, `openTab`).
- Produces:
  - `prStore.ts`: `authStatus()`, `prs()`, `prFilter()` (`"all" | "review_requested" | "mine" | "drafts"`), `activePR()`, `activePRDiff()`, `viewedProgress()` (`{ viewed: number, total: number }`), `pendingCommentsCount()`, plus actions `checkGHAuth()`, `loadPRs(repoPaths)`, `openPR(repoPath, number)`, `toggleFileViewed(path)`, `addInlineComment(...)`, `deletePendingComment(id)`, `submitReview(event, body)`, `toggleThreadResolved(threadId)`, `checkoutActivePR()`, `mergeActivePR(method, deleteBranch)`.
  - `PrListPanel.tsx`: sidebar panel when Pull Requests activity is active, showing filter pills, CI status dots, review decision badges, repo pills, and **Review Focus #3** actionable `gh auth login` empty/setup banner when `authStatus().authenticated` is false.

- [ ] **Step 1: Write failing tests in `frontend/src/store/prStore.test.ts`**
  Test cases: (a) `filteredPRs()` filters accurately by `all`, `review_requested`, `mine`, and `drafts`; (b) `toggleFileViewed(path)` optimistically updates `viewerViewedState` and `viewedProgress()`, and rolls back on IPC error; (c) `pendingCommentsCount()` reflects active pending review draft count and resets to 0 after `submitReview`; (d) **Review Focus #3**: when `checkGHAuth()` reports `authenticated: false`, `loadPRs` sets a clean auth-required state without throwing.
- [ ] **Step 2: Run tests to verify failure**
  Run `cd frontend && pnpm test src/store/prStore.test.ts` and confirm FAIL.
- [ ] **Step 3: Implement `github.ts`, `wailsBridge.ts` bindings, `prStore.ts`, and `PrListPanel.tsx`**
  Keep every file under 300 lines with zero `any`.
- [ ] **Step 4: Run tests, typecheck, and lint**
  Run `cd frontend && pnpm test && pnpm check && pnpm lint` and confirm PASS.
- [ ] **Step 5: Commit**
  Stage the new PR types, store, test, bridge, and list panel files and commit with message `feat(pr): add prStore and unified multi-repo GitHub PR list panel`.

---

### Task 5: Full PR Detail View, Files Diff with Viewed Checkboxes, Inline Threads & Merge Modal

**Files:**
- Create: `frontend/src/components/pr/PrDetailView.tsx`
- Create: `frontend/src/components/pr/PrOverviewTab.tsx`
- Create: `frontend/src/components/pr/PrFilesDiffView.tsx`
- Create: `frontend/src/components/pr/PrInlineCommentThread.tsx`
- Create: `frontend/src/components/pr/PrReviewBar.tsx`
- Create: `frontend/src/components/pr/PrMergeModal.tsx`
- Modify: `frontend/src/App.tsx` (wire `"pr"` tab kind to `PrDetailView`)

**Interfaces:**
- Consumes: `prStore.ts`, `settingsStore.ts` (`diffViewLayout`, `wordWrap`), `DiffInlineRow.tsx` / `DiffSplitRow.tsx`.
- Produces:
  - `PrDetailView.tsx`: main-canvas PR tab container with header (title, number, repo pill, `head -> base`, `Checkout Locally` button, `Merge` button, `Submit Review (N pending)` button) and `Overview | Files Changed (X/Y viewed)` sub-tabs.
  - `PrOverviewTab.tsx`: PR description, labels, reviewers, CI checks list, conversation timeline, and general comment form.
  - `PrFilesDiffView.tsx`: file list + diff viewer with per-file **Viewed** checkbox (auto-collapses file when checked, updates progress bar) and line-gutter `+` button to start/add inline comments.
  - `PrInlineCommentThread.tsx`: renders inline comment threads on diff lines, showing `Pending` badge on draft comments (with delete button), reply composer (supporting both "Add single comment" and "Add to pending review"), and **Resolve / Unresolve conversation** button.
  - `PrReviewBar.tsx`: review submission popover (`Comment`, `Approve`, `Request Changes`) displaying pending draft count.
  - `PrMergeModal.tsx`: merge strategy selector (`Merge commit`, `Squash and merge`, `Rebase and merge`) + `Delete branch after merge` checkbox + confirmation action.

- [ ] **Step 1: Build `PrOverviewTab.tsx` and `PrInlineCommentThread.tsx`**
  Ensure crisp warm dark and warm light contrast, clear `Pending` and `Resolved` thread states, and keyboard-accessible controls. Keep each under 300 lines.
- [ ] **Step 2: Build `PrFilesDiffView.tsx`, `PrReviewBar.tsx`, `PrMergeModal.tsx`, and `PrDetailView.tsx`**
  Wire per-file Viewed checkbox with auto-collapse, progress bar (`X / Y viewed`), gutter `+` inline comment trigger, `Checkout Locally` with dirty-tree feedback toast, and `PrMergeModal`. Keep each `.tsx` file under 400 lines.
- [ ] **Step 3: Wire `"pr"` tabs in `App.tsx` and `ActivityRail.tsx`**
  Clicking a PR in `PrListPanel` opens or focuses its tab in `WorkspaceTabBar`.
- [ ] **Step 4: Run full frontend and backend verification**
  Run `go test -v -race ./backend/... && cd frontend && pnpm check && pnpm lint && pnpm test` and confirm PASS.
- [ ] **Step 5: Commit**
  Stage all PR UI components and commit with message `feat(pr): add PR detail workspace, viewed checkboxes, inline pending reviews, and merge modal`.
