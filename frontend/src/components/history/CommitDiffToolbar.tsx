import { Show, type Component } from "solid-js";
import { AlignJustify, Columns2, PanelLeft, Search } from "../../icons";
import { settingsStore } from "../../store/settingsStore";
import type { CommitDetail, MultiRepoCommit } from "../../types/git";
import { SearchableSelect } from "../common/SearchableSelect";
import {
  DiffCollapseButton,
  type DiffCollapseState,
} from "../repository/DiffViewer";
import { CommitNavButtons } from "./CommitNavButtons";

interface CommitDiffToolbarProps {
  repoPath: string;
  hash: string;
  tabId?: string;
  onNavigateCommit?: (commit: MultiRepoCommit) => void;
  showFileTree?: boolean;
  onToggleFileTree?: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  detail: CommitDetail | null;
  detailError: string | null;
  filePath: string;
  onFilePathChange: (path: string) => void;
  collapseState?: DiffCollapseState;
  onToggleCollapseAll: () => void;
}

export const CommitDiffToolbar: Component<CommitDiffToolbarProps> = (props) => {
  const fileOptions = () => {
    const files = props.detail?.files ?? [];
    return [
      { value: "__ALL__", label: `All changed files (${files.length})` },
      ...files.map((f) => ({
        value: f.path,
        label: f.path,
        badge: f.status,
      })),
    ];
  };

  return (
    <div class="flex flex-wrap items-center gap-1.5 text-meta">
      <CommitNavButtons
        repoPath={props.repoPath}
        hash={props.hash}
        tabId={props.tabId}
        onNavigate={props.onNavigateCommit}
      />

      <Show when={props.onToggleFileTree}>
        {(onToggle) => (
          <button
            type="button"
            aria-pressed={Boolean(props.showFileTree)}
            onClick={() => onToggle()()}
            title="Toggle changed files sidebar"
            aria-label="Toggle changed files sidebar"
            class="p-1.5 rounded border border-theme-control-border bg-theme-canvas text-theme-muted hover:bg-theme-hover hover:text-theme-text aria-pressed:bg-theme-accent-soft aria-pressed:text-theme-accent cursor-pointer"
          >
            <PanelLeft class="size-3.5" aria-hidden="true" />
          </button>
        )}
      </Show>

      <label class="flex w-40 sm:w-48 items-center gap-1.5 rounded border border-theme-control-border bg-theme-canvas px-2 py-1 focus-within:border-theme-accent">
        <Search
          class="size-3.5 shrink-0 text-theme-muted"
          aria-hidden="true"
        />
        <input
          type="search"
          value={props.searchQuery}
          onInput={(e) => props.onSearchChange(e.currentTarget.value)}
          placeholder="Search diff…"
          aria-label="Search inside commit diff"
          class="min-w-0 flex-1 bg-transparent text-meta text-theme-text placeholder:text-theme-muted focus:outline-none"
        />
      </label>

      <Show
        when={props.detail}
        fallback={
          <Show
            when={props.detailError}
            fallback={
              <span role="status" class="text-theme-muted">
                Loading files…
              </span>
            }
          >
            {(err) => (
              <span
                role="alert"
                class="max-w-xs truncate text-theme-deleted"
                title={err()}
              >
                {err()}
              </span>
            )}
          </Show>
        }
      >
        <SearchableSelect
          ariaLabel="Commit files"
          class="w-52"
          options={fileOptions()}
          value={props.filePath}
          onChange={(val) => props.onFilePathChange(val)}
        />
      </Show>

      <div
        role="group"
        aria-label="Diff layout"
        class="flex items-center gap-0.5 rounded border border-theme-control-border bg-theme-canvas p-0.5"
      >
        <button
          type="button"
          aria-pressed={
            (settingsStore.settings().diffViewLayout || "inline") === "inline"
          }
          onClick={() =>
            settingsStore.updateSetting("diffViewLayout", "inline")
          }
          title="Inline (Unified) diff"
          aria-label="Inline diff view"
          class="p-1 rounded-sm text-theme-muted hover:bg-theme-hover hover:text-theme-text aria-pressed:bg-theme-accent-soft aria-pressed:text-theme-accent cursor-pointer"
        >
          <AlignJustify class="size-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-pressed={settingsStore.settings().diffViewLayout === "split"}
          onClick={() => settingsStore.updateSetting("diffViewLayout", "split")}
          title="Side-by-side (Split) diff"
          aria-label="Side-by-side diff view"
          class="p-1 rounded-sm text-theme-muted hover:bg-theme-hover hover:text-theme-text aria-pressed:bg-theme-accent-soft aria-pressed:text-theme-accent cursor-pointer"
        >
          <Columns2 class="size-3.5" aria-hidden="true" />
        </button>
      </div>

      <Show when={(props.collapseState?.totalFiles ?? 0) > 1}>
        <DiffCollapseButton
          allExpanded={props.collapseState?.allExpanded ?? false}
          onToggle={props.onToggleCollapseAll}
        />
      </Show>
    </div>
  );
};
