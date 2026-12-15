import { createMemo, For, Show, type Component } from "solid-js";
import { ChevronsDownUp, ChevronsUpDown, RefreshCw, Search } from "../../icons";
import {
  historyStore,
  type BranchScope,
  type HistoryLimit,
  type HistoryMode,
} from "../../store/historyStore";
import type { RepoStatus } from "../../types/git";
import { SearchableSelect } from "../common/SearchableSelect";

interface HistoryFilterBarProps {
  repositories: readonly Pick<RepoStatus, "path" | "name">[];
  onRefresh: () => void;
  showExpandToggle?: boolean;
  allCollapsed?: boolean;
  onToggleExpandAll?: () => void;
}

const layouts: { value: HistoryMode; label: string; title: string }[] = [
  {
    value: "timeline",
    label: "Timeline",
    title: "Chronological multi-repo commit timeline",
  },
  {
    value: "grouped",
    label: "Grouped",
    title: "Commits grouped by repository",
  },
  {
    value: "graph",
    label: "Graph",
    title: "Visual branch & merge commit graph with commit comparison",
  },
];
const scopes: { value: BranchScope; label: string; title: string }[] = [
  {
    value: "current",
    label: "Current",
    title: "Show commits on the active branch only",
  },
  {
    value: "all",
    label: "All branches",
    title: "Show commits across all local, remote, and tag refs",
  },
];
const limits: readonly HistoryLimit[] = [25, 50, 100, 250];

const segment =
  "px-2 py-1 whitespace-nowrap cursor-pointer rounded-sm hover:bg-theme-hover aria-pressed:bg-theme-accent-soft aria-pressed:font-semibold aria-pressed:text-theme-text";

export const HistoryFilterBar: Component<HistoryFilterBarProps> = (props) => {
  const repoOptions = createMemo(() => [
    { value: "", label: "All repos" },
    ...props.repositories.map((repo) => ({
      value: repo.path,
      label: repo.name,
      title: repo.path,
    })),
  ]);

  return (
    <div class="flex flex-wrap shrink-0 items-center gap-2 border-b border-theme-border bg-theme-surface px-3 py-2 text-meta">
      <div
        role="group"
        aria-label="History layout"
        class="flex gap-0.5 rounded border border-theme-control-border p-0.5"
      >
        <For each={layouts}>
          {(layout) => (
            <button
              type="button"
              class={segment}
              title={layout.title}
              aria-pressed={historyStore.historyMode() === layout.value}
              onClick={() => historyStore.setHistoryMode(layout.value)}
            >
              {layout.label}
            </button>
          )}
        </For>
      </div>
      <div
        role="group"
        aria-label="Branch scope"
        class="flex gap-0.5 rounded border border-theme-control-border p-0.5"
      >
        <For each={scopes}>
          {(scope) => (
            <button
              type="button"
              class={segment}
              title={scope.title}
              aria-pressed={historyStore.branchScope() === scope.value}
              onClick={() => void historyStore.setBranchScope(scope.value)}
            >
              {scope.label}
            </button>
          )}
        </For>
      </div>
      <SearchableSelect
        ariaLabel="Filter history by repository"
        class="min-w-0 w-44"
        options={repoOptions()}
        value={historyStore.repoFilter() ?? ""}
        onChange={(val) => historyStore.setRepoFilter(val || null)}
      />
      <label class="flex min-w-32 flex-1 items-center gap-1.5 rounded border border-theme-control-border bg-theme-canvas px-2 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-theme-accent">
        <Search
          size={14}
          class="shrink-0 text-theme-muted"
          aria-hidden="true"
        />
        <input
          type="search"
          aria-label="Search commits"
          placeholder="Search commits"
          class="min-w-0 flex-1 border-0 bg-transparent py-1.5 placeholder:text-theme-muted focus-visible:outline-none"
          value={historyStore.searchQuery()}
          onInput={(event) =>
            historyStore.setSearchQuery(event.currentTarget.value)
          }
        />
      </label>
      <div
        role="group"
        aria-label="Commits per repository"
        class="flex gap-0.5 rounded border border-theme-control-border p-0.5 shrink-0"
      >
        <For each={limits}>
          {(limit) => (
            <button
              type="button"
              class={segment}
              aria-pressed={historyStore.historyLimit() === limit}
              title={`Load up to ${limit} commits per repository`}
              onClick={() => void historyStore.setHistoryLimit(limit)}
            >
              {limit}
            </button>
          )}
        </For>
      </div>
      <Show when={props.showExpandToggle && props.onToggleExpandAll}>
        <button
          type="button"
          class="shrink-0 cursor-pointer rounded p-1.5 text-theme-muted hover:bg-theme-hover hover:text-theme-text"
          title={
            props.allCollapsed
              ? "Expand all repositories"
              : "Collapse all repositories"
          }
          aria-label={
            props.allCollapsed
              ? "Expand all repositories"
              : "Collapse all repositories"
          }
          onClick={() => props.onToggleExpandAll?.()}
        >
          <Show
            when={props.allCollapsed}
            fallback={<ChevronsDownUp size={15} aria-hidden="true" />}
          >
            <ChevronsUpDown size={15} aria-hidden="true" />
          </Show>
        </button>
      </Show>
      <button
        type="button"
        class="shrink-0 cursor-pointer rounded p-1.5 text-theme-muted hover:bg-theme-hover hover:text-theme-text disabled:cursor-default disabled:opacity-60"
        title="Refresh history"
        aria-label="Refresh history"
        disabled={historyStore.isLoadingHistory()}
        onClick={props.onRefresh}
      >
        <RefreshCw size={15} aria-hidden="true" />
      </button>
    </div>
  );
};
