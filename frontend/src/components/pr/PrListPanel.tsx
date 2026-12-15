import { For, Match, Show, Switch, type Component } from "solid-js";
import { RefreshCw } from "../../icons";
import { prStore } from "../../store/prStore";
import { workspaceStore } from "../../store/workspaceStore";
import type {
  PRFilter,
  PRStateFilter,
  PullRequestSummary,
} from "../../types/github";
import { RepoHistoryPill } from "../history/RepoHistoryPill";

const stateTabs: readonly { value: PRStateFilter; label: string }[] = [
  { value: "open", label: "Open" },
  { value: "closed", label: "Closed" },
  { value: "merged", label: "Merged" },
  { value: "all", label: "All" },
];

const filters: readonly { value: PRFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "review_requested", label: "Review Requested" },
  { value: "mine", label: "Created by Me" },
  { value: "drafts", label: "Drafts" },
];

const prStateBadges: Readonly<
  Record<string, { label: string; color: string }>
> = {
  MERGED: { label: "Merged", color: "bg-theme-accent-soft text-theme-accent" },
  CLOSED: {
    label: "Closed",
    color: "bg-theme-deleted-bg text-theme-deleted",
  },
};

const checkStatuses: Readonly<
  Record<string, { label: string; color: string }>
> = {
  SUCCESS: { label: "Checks passing", color: "bg-theme-added" },
  FAILURE: { label: "Checks failing", color: "bg-theme-deleted" },
  PENDING: { label: "Checks pending", color: "bg-theme-modified" },
};

const reviewDecisions: Readonly<
  Record<string, { label: string; color: string }>
> = {
  APPROVED: { label: "Approved", color: "bg-theme-added-bg text-theme-added" },
  CHANGES_REQUESTED: {
    label: "Changes requested",
    color: "bg-theme-deleted-bg text-theme-deleted",
  },
  REVIEW_REQUIRED: {
    label: "Review required",
    color: "bg-theme-modified-bg text-theme-modified",
  },
};

const noChecks = { label: "No checks", color: "bg-theme-muted" };
const draft = { label: "Draft", color: "bg-theme-elevated text-theme-muted" };
const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-theme-accent";

function prTabId(pr: PullRequestSummary) {
  return `pr:${pr.repoPath}:${pr.number}`;
}

function loadSelectedPRs() {
  return prStore.loadPRs(workspaceStore.effectiveRepoPaths());
}

export const PrListPanel: Component = () => {
  function openPR(pr: PullRequestSummary) {
    workspaceStore.openTab({
      id: prTabId(pr),
      kind: "pr",
      title: `#${pr.number} ${pr.title}`,
      repoPath: pr.repoPath,
      number: pr.number,
    });
  }

  return (
    <section
      aria-labelledby="pr-list-heading"
      class="flex min-h-0 flex-1 flex-col"
    >
      <header class="shrink-0 border-b border-theme-border px-3 pb-2 pt-1">
        <div class="flex min-h-9 items-center justify-between gap-2">
          <h2 id="pr-list-heading" class="text-section text-theme-text">
            Pull Requests
          </h2>
          <button
            type="button"
            class={`grid size-7 shrink-0 cursor-pointer place-items-center rounded text-theme-muted hover:bg-theme-hover hover:text-theme-text disabled:cursor-default disabled:opacity-50 ${focusRing}`}
            title="Refresh pull requests"
            aria-label="Refresh pull requests"
            disabled={prStore.listState() === "loading"}
            onClick={() => void loadSelectedPRs()}
          >
            <RefreshCw class="size-3.5" aria-hidden="true" />
          </button>
        </div>
        <Show when={prStore.authStatus()?.authenticated}>
          <div
            role="group"
            aria-label="Pull request state"
            class="mt-1 grid grid-cols-4 gap-1 rounded-md border border-theme-border bg-theme-canvas p-0.5"
          >
            <For each={stateTabs}>
              {(tab) => (
                <button
                  type="button"
                  aria-pressed={prStore.prState() === tab.value}
                  onClick={() => prStore.setPrState(tab.value)}
                  class={`cursor-pointer rounded py-1 text-center text-[11px] font-medium transition-colors ${focusRing}`}
                  classList={{
                    "bg-theme-elevated text-theme-text shadow-sm":
                      prStore.prState() === tab.value,
                    "text-theme-muted hover:text-theme-text":
                      prStore.prState() !== tab.value,
                  }}
                >
                  {tab.label}
                </button>
              )}
            </For>
          </div>
          <div
            role="group"
            aria-label="Pull request filters"
            class="mt-1.5 flex flex-wrap gap-1.5"
          >
            <For each={filters}>
              {(filter) => (
                <button
                  type="button"
                  aria-pressed={prStore.prFilter() === filter.value}
                  title={
                    filter.value === "review_requested"
                      ? "Open pull requests that require review"
                      : undefined
                  }
                  onClick={() => prStore.setPrFilter(filter.value)}
                  class={`min-h-7 cursor-pointer rounded-full border px-2.5 text-meta ${focusRing}`}
                  classList={{
                    "border-theme-accent bg-theme-accent-soft text-theme-text":
                      prStore.prFilter() === filter.value,
                    "border-theme-control-border text-theme-muted hover:bg-theme-hover hover:text-theme-text":
                      prStore.prFilter() !== filter.value,
                  }}
                >
                  {filter.label}
                </button>
              )}
            </For>
          </div>
        </Show>
      </header>

      <div class="min-h-0 flex-1 overflow-y-auto">
        <Switch>
          <Match when={prStore.listState() === "auth-required"}>
            <div class="m-3 space-y-2 rounded border border-theme-border bg-theme-canvas p-3">
              <h3 class="text-row font-semibold text-theme-text">
                Sign in to GitHub
              </h3>
              <Show when={prStore.authStatus()?.installed === false}>
                <p class="text-meta text-theme-muted">
                  Install GitHub CLI (gh) first.
                </p>
              </Show>
              <p class="text-meta text-theme-muted">
                Run this command in your terminal.
              </p>
              <code class="block select-text text-code text-theme-text">
                gh auth login
              </code>
              <button
                type="button"
                onClick={() => void loadSelectedPRs()}
                class={`min-h-7 cursor-pointer rounded bg-theme-accent px-2.5 text-meta text-theme-on-accent hover:opacity-90 ${focusRing}`}
              >
                Check sign-in
              </button>
            </div>
          </Match>
          <Match
            when={
              prStore.listState() === "idle" ||
              prStore.listState() === "loading"
            }
          >
            <p role="status" class="p-3 text-meta text-theme-muted">
              Loading pull requests…
            </p>
          </Match>
          <Match when={prStore.listState() === "error"}>
            <div role="alert" class="space-y-1 p-3 text-meta">
              <p class="font-semibold text-theme-deleted">
                Couldn’t load pull requests
              </p>
              <p class="break-words text-theme-muted">{prStore.listError()}</p>
            </div>
          </Match>
        </Switch>

        <Show when={prStore.repoErrors().length}>
          <ul
            aria-label="Repositories that could not be loaded"
            class="space-y-1 border-b border-theme-border p-3 text-meta text-theme-muted"
          >
            <For each={prStore.repoErrors()}>
              {(error) => (
                <li class="break-words">
                  <span class="font-semibold text-theme-deleted">
                    {error.repoPath.split(/[\\/]/).pop()}
                  </span>
                  {" · "}
                  {error.error}
                </li>
              )}
            </For>
          </ul>
        </Show>
        <Show
          when={
            prStore.listState() === "ready" && !prStore.filteredPRs().length
          }
        >
          <p class="p-3 text-meta text-theme-muted">
            {workspaceStore.effectiveRepoPaths().length === 0
              ? "Open a repository to see its pull requests."
              : prStore.prFilter() === "all"
                ? prStore.prState() === "all"
                  ? "No pull requests in the selected repositories."
                  : `No ${prStore.prState()} pull requests in the selected repositories.`
                : "No pull requests match this filter."}
          </p>
        </Show>

        <ul aria-label="Pull requests" class="divide-y divide-theme-border">
          <For each={prStore.filteredPRs()}>
            {(pr) => {
              const check = checkStatuses[pr.checkStatus] ?? noChecks;
              const stateBadge = prStateBadges[pr.state];
              const decision = pr.isDraft
                ? draft
                : reviewDecisions[pr.reviewDecision];
              const selected = () =>
                workspaceStore.activeTabId() === prTabId(pr);
              return (
                <li>
                  <button
                    type="button"
                    aria-current={selected() ? "true" : undefined}
                    onClick={() => openPR(pr)}
                    class="block w-full cursor-pointer border-l border-transparent px-3 py-2 text-left hover:bg-theme-hover focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-theme-accent"
                    classList={{
                      "border-l-theme-accent bg-theme-accent-soft": selected(),
                    }}
                  >
                    <span class="flex items-start gap-2 text-row">
                      <span
                        class={`mt-1.5 size-2 shrink-0 rounded-full ${check.color}`}
                        title={check.label}
                        aria-hidden="true"
                      />
                      <span class="sr-only">{check.label}</span>
                      <span class="shrink-0 tabular-nums text-theme-muted">
                        #{pr.number}
                      </span>
                      <span class="min-w-0 break-words font-medium text-theme-text">
                        {pr.title}
                      </span>
                    </span>
                    <span class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-meta text-theme-muted">
                      <RepoHistoryPill path={pr.repoPath} name={pr.repo} />
                      <Show when={pr.author}>
                        <span class="max-w-full truncate">{pr.author}</span>
                      </Show>
                      <Show when={stateBadge}>
                        {(badge) => (
                          <span
                            class={`rounded px-1.5 font-medium ${badge().color}`}
                          >
                            {badge().label}
                          </span>
                        )}
                      </Show>
                      <Show when={decision}>
                        {(status) => (
                          <span class={`rounded px-1.5 ${status().color}`}>
                            {status().label}
                          </span>
                        )}
                      </Show>
                    </span>
                  </button>
                </li>
              );
            }}
          </For>
        </ul>
      </div>
    </section>
  );
};
