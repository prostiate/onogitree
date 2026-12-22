import { createMemo, createSignal, For, Show, type Component } from "solid-js";
import { ChevronDown, ChevronRight, GitBranch, Search } from "../../icons";
import { repoStore } from "../../store/repoStore";
import { workspaceStore } from "../../store/workspaceStore";

export const PrRepoSelector: Component = () => {
  const [expanded, setExpanded] = createSignal(true);
  const [query, setQuery] = createSignal("");

  const repos = () => repoStore.repositories();
  const focused = () => workspaceStore.focusedRepoPath();
  const checked = () => workspaceStore.checkedRepoPaths();
  const effective = () => workspaceStore.effectiveRepoPaths();

  const filteredRepos = createMemo(() => {
    const term = query().trim().toLowerCase();
    if (!term) return repos();
    return repos().filter(
      (r) =>
        r.name.toLowerCase().includes(term) ||
        r.currentBranch.toLowerCase().includes(term),
    );
  });

  const scopeLabel = createMemo(() => {
    const f = focused();
    if (f) {
      const match = repos().find((r) => r.path === f);
      return match?.name ?? f.split(/[\\/]/).pop() ?? "1 repo";
    }
    const c = checked();
    if (c.length === 0 || c.length === repos().length) {
      return `All (${repos().length})`;
    }
    return `${c.length} selected`;
  });

  return (
    <div class="shrink-0 border-b border-theme-border bg-theme-surface/60">
      <div class="flex min-h-8 items-center justify-between gap-2 px-2.5 py-1">
        <button
          type="button"
          aria-expanded={expanded()}
          onClick={() => setExpanded((v) => !v)}
          class="flex min-w-0 flex-1 items-center gap-1.5 text-left text-[11px] font-semibold uppercase tracking-wide text-theme-muted hover:text-theme-text cursor-pointer"
        >
          <Show
            when={expanded()}
            fallback={<ChevronRight class="size-3.5 shrink-0" />}
          >
            <ChevronDown class="size-3.5 shrink-0" />
          </Show>
          <span class="shrink-0">Repositories</span>
          <span class="truncate rounded-full bg-theme-accent-soft px-1.5 py-0.25 text-[10px] font-medium normal-case tracking-normal text-theme-accent">
            {scopeLabel()}
          </span>
        </button>
        <div class="flex shrink-0 items-center gap-1 text-[11px]">
          <button
            type="button"
            onClick={() => workspaceStore.selectAllRepos()}
            class="rounded px-1.5 py-0.5 text-theme-muted hover:bg-theme-hover hover:text-theme-text cursor-pointer"
            title="Show pull requests from all repositories"
          >
            All
          </button>
          <Show when={focused() || checked().length > 0}>
            <button
              type="button"
              onClick={() => workspaceStore.clearRepoSelection()}
              class="rounded px-1.5 py-0.5 text-theme-muted hover:bg-theme-hover hover:text-theme-text cursor-pointer"
              title="Reset repository filter to show all repositories"
            >
              Reset
            </button>
          </Show>
        </div>
      </div>

      <Show when={expanded() && repos().length > 0}>
        <div class="px-2 pb-2 space-y-1.5">
          <Show when={repos().length > 6}>
            <div class="relative">
              <Search
                class="pointer-events-none absolute left-2 top-1/2 size-3 -translate-y-1/2 text-theme-muted"
                aria-hidden="true"
              />
              <input
                type="text"
                value={query()}
                onInput={(e) => setQuery(e.currentTarget.value)}
                placeholder="Filter repositories…"
                class="w-full rounded border border-theme-border bg-theme-canvas py-1 pl-6 pr-2 text-[11px] text-theme-text placeholder:text-theme-muted focus:border-theme-accent focus:outline-none"
              />
            </div>
          </Show>

          <Show when={focused() && workspaceStore.previousCheckedRepoPaths().length > 0}>
            <button
              type="button"
              onClick={() => workspaceStore.restoreMultiSelect()}
              class="rounded-full border border-theme-border bg-theme-elevated px-2 py-0.5 text-[10.5px] text-theme-text hover:bg-theme-hover cursor-pointer"
            >
              Back to {workspaceStore.previousCheckedRepoPaths().length} selected
            </button>
          </Show>

          <ul
            aria-label="Filter pull requests by repository"
            class="max-h-44 space-y-0.5 overflow-y-auto pr-0.5"
          >
            <For each={filteredRepos()}>
              {(repo) => {
                const isFocused = () => focused() === repo.path;
                const isChecked = () => checked().includes(repo.path);
                const isActive = () =>
                  isFocused() ||
                  (focused() === null &&
                    (checked().length === 0 || isChecked()));
                return (
                  <li
                    class={`group flex items-center gap-1.5 rounded px-1.5 py-1 text-[11.5px] transition-colors ${
                      isFocused()
                        ? "bg-theme-accent-soft text-theme-text ring-1 ring-inset ring-theme-accent/40"
                        : isChecked()
                          ? "bg-theme-elevated/70 text-theme-text"
                          : "text-theme-muted hover:bg-theme-hover hover:text-theme-text"
                    }`}
                  >
                    <input
                      type="checkbox"
                      aria-label={`Include ${repo.name} pull requests`}
                      checked={isChecked()}
                      onChange={() =>
                        workspaceStore.toggleRepoChecked(repo.path)
                      }
                      class="size-3.5 shrink-0 cursor-pointer accent-theme-accent"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (isFocused()) {
                          workspaceStore.clearRepoSelection();
                        } else {
                          workspaceStore.focusSingleRepo(repo.path);
                        }
                      }}
                      title={
                        isFocused()
                          ? `Showing ${repo.name} only — click to show all`
                          : `Click to show only ${repo.name} pull requests`
                      }
                      class="flex min-w-0 flex-1 items-center justify-between gap-1.5 text-left cursor-pointer"
                    >
                      <span
                        class={`truncate ${isActive() ? "font-medium text-theme-text" : ""}`}
                      >
                        {repo.name}
                      </span>
                      <span class="inline-flex shrink-0 items-center gap-1 rounded bg-theme-canvas/70 px-1.5 py-0.25 font-mono text-[10px] text-theme-muted max-w-28 truncate">
                        <GitBranch class="size-2.5 shrink-0" aria-hidden="true" />
                        <span class="truncate">{repo.currentBranch}</span>
                      </span>
                    </button>
                  </li>
                );
              }}
            </For>
          </ul>

          <div class="flex items-center justify-between px-1 text-[10.5px] text-theme-muted">
            <span>
              Showing PRs from {effective().length} of {repos().length}{" "}
              {repos().length === 1 ? "repo" : "repos"}
            </span>
          </div>
        </div>
      </Show>
    </div>
  );
};
