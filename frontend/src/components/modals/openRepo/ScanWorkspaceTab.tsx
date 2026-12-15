import { Component, createMemo, createSignal, For, Show } from "solid-js";
import { Check, FolderOpen, Loader2, Search, X } from "../../../icons";
import type { DiscoveredRepo } from "../../../types/git";
import { toggleRangeSelection } from "../../../utils/multiSelect";

interface ScanWorkspaceTabProps {
  scanPath: string;
  onScanPathChange: (value: string) => void;
  isScanning: boolean;
  onBrowse: () => void;
  onScan: () => void;
  discoveredRepos: readonly DiscoveredRepo[];
  openRepoPaths: ReadonlySet<string>;
  selectedPaths: ReadonlySet<string>;
  onSelectedPathsChange: (next: Set<string>) => void;
}

export const ScanWorkspaceTab: Component<ScanWorkspaceTabProps> = (props) => {
  const [filterQuery, setFilterQuery] = createSignal("");
  const [lastClickedPath, setLastClickedPath] = createSignal<string | null>(
    null,
  );

  const visibleRepos = createMemo(() => {
    const q = filterQuery().trim().toLowerCase();
    if (!q) return props.discoveredRepos;
    return props.discoveredRepos.filter(
      (r) =>
        r.name.toLowerCase().includes(q) || r.path.toLowerCase().includes(q),
    );
  });

  const selectableVisiblePaths = createMemo(() =>
    visibleRepos()
      .filter((r) => !props.openRepoPaths.has(r.path))
      .map((r) => r.path),
  );

  const isFiltered = () => filterQuery().trim().length > 0;

  const allVisibleSelected = createMemo(() => {
    const paths = selectableVisiblePaths();
    return paths.length > 0 && paths.every((p) => props.selectedPaths.has(p));
  });

  const anyVisibleSelected = createMemo(() =>
    selectableVisiblePaths().some((p) => props.selectedPaths.has(p)),
  );

  const handleRowClick = (path: string, event: MouseEvent) => {
    if (props.openRepoPaths.has(path)) return;
    const next = toggleRangeSelection(
      props.selectedPaths,
      selectableVisiblePaths(),
      path,
      lastClickedPath(),
      event.shiftKey,
    );
    props.onSelectedPathsChange(next);
    setLastClickedPath(path);
  };

  const handleSelectVisible = () => {
    const next = new Set(props.selectedPaths);
    for (const p of selectableVisiblePaths()) {
      next.add(p);
    }
    props.onSelectedPathsChange(next);
  };

  const handleUnselectVisible = () => {
    if (!isFiltered()) {
      props.onSelectedPathsChange(new Set());
      return;
    }
    const next = new Set(props.selectedPaths);
    for (const p of selectableVisiblePaths()) {
      next.delete(p);
    }
    props.onSelectedPathsChange(next);
  };

  const handleClearAll = () => {
    props.onSelectedPathsChange(new Set());
  };

  return (
    <div class="space-y-3">
      <p class="text-theme-muted text-xs">
        Select a parent directory to detect nested Git repositories. Use{" "}
        <span class="font-mono text-theme-text">Click</span> /{" "}
        <span class="font-mono text-theme-text">Ctrl+Click</span> to toggle or{" "}
        <span class="font-mono text-theme-text">Shift+Click</span> for a range.
      </p>

      <div class="flex gap-2">
        <input
          type="text"
          placeholder="/home/user/workspaces/my-projects"
          value={props.scanPath}
          onInput={(e) => props.onScanPathChange(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !props.isScanning &&
              props.scanPath.trim()
            ) {
              props.onScan();
            }
          }}
          class="flex-1 px-3 py-1.5 bg-theme-canvas border border-theme-control-border rounded text-theme-text font-mono text-xs focus:outline-none focus:border-theme-accent"
        />
        <button
          type="button"
          onClick={props.onBrowse}
          class="px-3 py-1.5 bg-theme-elevated hover:bg-theme-hover border border-theme-border text-theme-text font-medium rounded text-xs flex items-center gap-1.5 cursor-pointer"
          title="Browse directory on computer"
        >
          <FolderOpen class="w-3.5 h-3.5 text-theme-accent" />
          <span>Browse...</span>
        </button>
        <button
          type="button"
          onClick={props.onScan}
          disabled={props.isScanning || !props.scanPath.trim()}
          class="px-4 py-1.5 bg-theme-accent hover:opacity-90 disabled:opacity-40 text-theme-on-accent font-medium rounded text-xs flex items-center gap-1.5 cursor-pointer"
        >
          <Show
            when={props.isScanning}
            fallback={<Search class="w-3.5 h-3.5" />}
          >
            <Loader2 class="w-3.5 h-3.5 animate-spin" />
          </Show>
          <span>Scan Folder</span>
        </button>
      </div>

      {/* Discovered List */}
      <Show when={props.discoveredRepos.length > 0}>
        <div class="space-y-2">
          {/* Search Filter + Bulk Selection Controls */}
          <div class="flex flex-wrap items-center gap-2">
            <div class="relative flex-1 min-w-[180px]">
              <Search
                class="w-3.5 h-3.5 text-theme-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                aria-label="Filter discovered repositories"
                placeholder="Filter repositories by name or path..."
                value={filterQuery()}
                onInput={(e) => setFilterQuery(e.currentTarget.value)}
                class="w-full pl-8 pr-7 py-1 bg-theme-canvas border border-theme-control-border rounded text-theme-text text-xs focus:outline-none focus:border-theme-accent"
              />
              <Show when={filterQuery()}>
                <button
                  type="button"
                  onClick={() => setFilterQuery("")}
                  aria-label="Clear filter"
                  class="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-theme-muted hover:text-theme-text cursor-pointer"
                >
                  <X class="w-3 h-3" />
                </button>
              </Show>
            </div>

            <div class="flex items-center gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={handleSelectVisible}
                disabled={
                  selectableVisiblePaths().length === 0 || allVisibleSelected()
                }
                class="px-2 py-1 rounded border border-theme-control-border bg-theme-canvas text-theme-text hover:bg-theme-hover disabled:opacity-40 cursor-pointer"
              >
                {isFiltered()
                  ? `Select visible (${selectableVisiblePaths().length})`
                  : "Select all"}
              </button>
              <button
                type="button"
                onClick={handleUnselectVisible}
                disabled={!anyVisibleSelected()}
                class="px-2 py-1 rounded border border-theme-control-border bg-theme-canvas text-theme-muted hover:bg-theme-hover hover:text-theme-text disabled:opacity-40 cursor-pointer"
              >
                {isFiltered() ? "Unselect visible" : "Unselect all"}
              </button>
              <Show when={isFiltered() && props.selectedPaths.size > 0}>
                <button
                  type="button"
                  onClick={handleClearAll}
                  class="px-2 py-1 rounded text-theme-muted hover:bg-theme-hover hover:text-theme-text cursor-pointer"
                >
                  Clear all
                </button>
              </Show>
            </div>
          </div>

          <div class="flex items-center justify-between text-theme-muted font-medium text-[11px]">
            <span>
              <Show
                when={isFiltered()}
                fallback={
                  <>Discovered Repositories ({props.discoveredRepos.length})</>
                }
              >
                Showing {visibleRepos().length} of{" "}
                {props.discoveredRepos.length} repositories
              </Show>
            </span>
            <span class="text-theme-accent font-semibold tabular-nums">
              {props.selectedPaths.size} selected
            </span>
          </div>

          <div class="max-h-56 overflow-y-auto border border-theme-border rounded divide-y divide-theme-border bg-theme-canvas">
            <Show
              when={visibleRepos().length > 0}
              fallback={
                <div class="py-6 text-center text-theme-muted text-xs">
                  No repositories matching "{filterQuery().trim()}".
                </div>
              }
            >
              <For each={visibleRepos()}>
                {(repo) => {
                  const isOpen = () => props.openRepoPaths.has(repo.path);
                  const isChecked = () => props.selectedPaths.has(repo.path);
                  return (
                    <div
                      onClick={(e) => handleRowClick(repo.path, e)}
                      class={`px-3 py-2 flex items-center justify-between gap-2 transition-colors ${
                        isOpen()
                          ? "opacity-60 cursor-default"
                          : isChecked()
                            ? "bg-theme-accent-soft/50 hover:bg-theme-accent-soft cursor-pointer"
                            : "hover:bg-theme-hover cursor-pointer"
                      }`}
                    >
                      <div class="flex items-center gap-2 min-w-0">
                        <div
                          class={`w-4 h-4 shrink-0 rounded border flex items-center justify-center ${
                            isOpen()
                              ? "border-theme-border bg-theme-elevated text-theme-muted"
                              : isChecked()
                                ? "bg-theme-accent border-theme-accent text-theme-on-accent"
                                : "border-theme-control-border bg-theme-surface"
                          }`}
                        >
                          <Show when={isChecked() || isOpen()}>
                            <Check class="w-3 h-3 stroke-[3]" />
                          </Show>
                        </div>
                        <span class="font-medium text-theme-text truncate">
                          {repo.name}
                        </span>
                        <Show when={isOpen()}>
                          <span class="shrink-0 rounded bg-theme-elevated px-1.5 py-0.5 text-[10px] text-theme-muted">
                            Already open
                          </span>
                        </Show>
                      </div>
                      <span
                        class="text-theme-muted font-mono text-[11px] truncate max-w-xs"
                        title={repo.path}
                      >
                        {repo.path}
                      </span>
                    </div>
                  );
                }}
              </For>
            </Show>
          </div>
        </div>
      </Show>
    </div>
  );
};
