import {
  Component,
  createMemo,
  createSignal,
  For,
  onCleanup,
  onMount,
  Show,
} from "solid-js";
import {
  ArrowUpDown,
  Check,
  ChevronRight,
  FolderGit2,
  FolderPlus,
  Plus,
  RefreshCw,
  Search,
  X,
} from "../../icons";
import type { RepoStatus } from "../../types/git";
import { repoStore } from "../../store/repoStore";
import { settingsStore } from "../../store/settingsStore";
import { workspaceStore } from "../../store/workspaceStore";
import { REPO_SORT_OPTIONS } from "../../utils/repoSort";
import { RepoRow } from "./RepoRow";
import { CreateWorktreeModal } from "../modals/CreateWorktreeModal";
import { ContextMenu, type MenuItem } from "../common/ContextMenu";

interface RepoTreeProps {
  onOpenRepoModal: () => void;
  onFocusRepo: () => void;
  onBranchPickerOpen: (repo: RepoStatus) => void;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
}

const action =
  "rounded px-2 py-0.5 cursor-pointer hover:bg-theme-hover disabled:cursor-default disabled:opacity-60";

export const RepoTree: Component<RepoTreeProps> = (props) => {
  const [emptyContextMenuPos, setEmptyContextMenuPos] = createSignal<{
    x: number;
    y: number;
  } | null>(null);
  const [sortMenuOpen, setSortMenuOpen] = createSignal(false);
  const [worktreeModalRepo, setWorktreeModalRepo] =
    createSignal<RepoStatus | null>(null);
  const [repoSearch, setRepoSearch] = createSignal("");
  let sortMenuRef: HTMLDivElement | undefined;

  const currentSortMode = () => settingsStore.settings().repoSortMode;
  const currentSortLabel = () =>
    REPO_SORT_OPTIONS.find((opt) => opt.value === currentSortMode())?.label ??
    "Last modified";

  onMount(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        sortMenuOpen() &&
        sortMenuRef &&
        !sortMenuRef.contains(e.target as Node)
      ) {
        setSortMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && sortMenuOpen()) setSortMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    onCleanup(() => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    });
  });
  const repositories = createMemo(
    () =>
      new Map(
        repoStore.filteredRepositories().map((repo) => [repo.path, repo]),
      ),
  );
  const paths = createMemo(() => {
    const q = repoSearch().trim().toLowerCase();
    const map = repositories();
    if (!q) return [...map.keys()];
    return [...map.entries()]
      .filter(
        ([, repo]) =>
          repo.name.toLowerCase().includes(q) ||
          repo.currentBranch.toLowerCase().includes(q),
      )
      .map(([path]) => path);
  });
  const isExpanded = () => props.isExpanded ?? true;
  const checked = createMemo(
    () =>
      new Set(
        workspaceStore.focusedRepoPath() === null
          ? workspaceStore.checkedRepoPaths()
          : workspaceStore.previousCheckedRepoPaths(),
      ),
  );
  const returnCount = () => workspaceStore.previousEffectiveRepoPaths().length;
  const hasDirtyRepos = () =>
    repoStore.repositories().some((repo) => repo.isDirty);
  const actionsDisabled = () => !repoStore.repositories().length;

  const emptyMenuItems = (): MenuItem[] => [
    {
      id: "open-repo",
      label: "Open or Scan Repositories...",
      icon: <FolderPlus size={14} class="text-theme-accent" />,
      onClick: props.onOpenRepoModal,
    },
    {
      id: "refresh-all",
      label: "Refresh All Repositories",
      icon: <RefreshCw size={14} class="text-theme-accent" />,
      onClick: () => repoStore.refreshAll(),
    },
  ];

  return (
    <div class="relative flex h-full flex-col overflow-hidden bg-theme-surface">
      <div class="flex shrink-0 items-center justify-between border-b border-theme-border px-2 py-1">
        <button
          type="button"
          aria-expanded={isExpanded()}
          onClick={props.onToggleExpand}
          title={
            isExpanded()
              ? "Collapse Repositories list"
              : "Expand Repositories list"
          }
          class="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded p-1 text-left text-section hover:bg-theme-hover"
        >
          <ChevronRight
            size={14}
            class="shrink-0 text-theme-muted"
            classList={{ "rotate-90": isExpanded() }}
            aria-hidden="true"
          />
          <span class="truncate">Repositories ({paths().length})</span>
        </button>
        <div class="flex shrink-0 items-center gap-1">
          <div ref={sortMenuRef} class="relative">
            <button
              type="button"
              onClick={() => setSortMenuOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={sortMenuOpen()}
              class="cursor-pointer rounded p-1 text-theme-muted hover:bg-theme-hover hover:text-theme-text"
              title={`Sort repositories: ${currentSortLabel()}`}
              aria-label={`Sort repositories (${currentSortLabel()})`}
            >
              <ArrowUpDown size={14} aria-hidden="true" />
            </button>
            <Show when={sortMenuOpen()}>
              <div
                role="menu"
                aria-label="Sort repositories"
                class="absolute right-0 top-full z-40 mt-1 w-48 rounded-lg border border-theme-border bg-theme-elevated py-1 shadow-xl text-meta"
              >
                <div class="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-theme-muted">
                  Sort by
                </div>
                <For each={REPO_SORT_OPTIONS}>
                  {(option) => {
                    const active = () => currentSortMode() === option.value;
                    return (
                      <button
                        type="button"
                        role="menuitemradio"
                        aria-checked={active()}
                        onClick={() => {
                          settingsStore.updateSetting(
                            "repoSortMode",
                            option.value,
                          );
                          setSortMenuOpen(false);
                        }}
                        class={`flex w-full cursor-pointer items-center justify-between gap-2 px-2.5 py-1.5 text-left transition-colors ${
                          active()
                            ? "bg-theme-accent-soft text-theme-accent font-medium"
                            : "text-theme-text hover:bg-theme-hover"
                        }`}
                      >
                        <span class="truncate">{option.label}</span>
                        <Show when={active()}>
                          <Check
                            size={13}
                            class="shrink-0"
                            aria-hidden="true"
                          />
                        </Show>
                      </button>
                    );
                  }}
                </For>
              </div>
            </Show>
          </div>
          <button
            type="button"
            onClick={() => void repoStore.refreshAll()}
            class="cursor-pointer rounded p-1 text-theme-muted hover:bg-theme-hover hover:text-theme-text"
            title="Refresh repositories"
            aria-label="Refresh repositories"
          >
            <RefreshCw
              size={14}
              classList={{ "motion-safe:animate-spin": repoStore.isLoading() }}
            />
          </button>
          <button
            type="button"
            onClick={props.onOpenRepoModal}
            class="cursor-pointer rounded p-1 text-theme-muted hover:bg-theme-hover hover:text-theme-text"
            title="Add repository"
            aria-label="Add repository"
          >
            <Plus size={15} />
          </button>
        </div>
      </div>

      <Show when={isExpanded()}>
        <div class="shrink-0 border-b border-theme-border px-2 py-1.5">
          <div class="relative flex items-center">
            <Search
              size={12}
              class="pointer-events-none absolute left-2 text-theme-muted"
              aria-hidden="true"
            />
            <input
              type="text"
              value={repoSearch()}
              onInput={(e) => setRepoSearch(e.currentTarget.value)}
              placeholder="Filter repositories or branch..."
              title="Filter repositories by name or current branch"
              aria-label="Filter repositories"
              class="w-full rounded border border-theme-control-border bg-theme-canvas py-1 pl-6 pr-6 text-xs text-theme-text placeholder:text-theme-muted focus:border-theme-accent focus:outline-none"
            />
            <Show when={repoSearch()}>
              <button
                type="button"
                onClick={() => setRepoSearch("")}
                title="Clear repository filter"
                aria-label="Clear repository filter"
                class="absolute right-1.5 cursor-pointer rounded p-0.5 text-theme-muted hover:bg-theme-hover hover:text-theme-text"
              >
                <X size={11} />
              </button>
            </Show>
          </div>
        </div>
        <div class="flex shrink-0 flex-wrap items-center gap-1 border-b border-theme-border px-2 py-1.5 text-meta">
          <button
            type="button"
            class={action}
            disabled={actionsDisabled()}
            title="Select all repositories in workspace"
            onClick={workspaceStore.selectAllRepos}
          >
            Select All
          </button>
          <button
            type="button"
            class={action}
            disabled={!hasDirtyRepos()}
            title="Select only repositories with uncommitted changes"
            aria-label="Select dirty repositories"
            onClick={workspaceStore.selectDirtyRepos}
          >
            Dirty
          </button>
          <button
            type="button"
            class={action}
            disabled={!checked().size && !workspaceStore.focusedRepoPath()}
            title="Clear repository selection"
            onClick={workspaceStore.clearRepoSelection}
          >
            Clear
          </button>
          <span
            class="ml-auto px-1 text-theme-muted tabular-nums"
            title="Current repository filter scope"
          >
            {workspaceStore.focusedRepoPath()
              ? "Single repo"
              : checked().size
                ? `${checked().size} selected`
                : paths().length
                  ? "All repos"
                  : ""}
          </span>
        </div>
        <Show when={returnCount() > 1}>
          <div class="shrink-0 border-b border-theme-border px-3 py-1.5">
            <button
              type="button"
              title={`Return to multi-repo view (${returnCount()} selected)`}
              onClick={workspaceStore.restoreMultiSelect}
              class="cursor-pointer rounded-full border border-theme-control-border bg-theme-accent-soft px-2 py-0.5 text-meta text-theme-text hover:bg-theme-hover"
            >
              Back to {returnCount()} selected
            </button>
          </div>
        </Show>
        <div
          class="min-h-0 flex-1 overflow-y-auto"
          onContextMenu={(event) => {
            event.preventDefault();
            setEmptyContextMenuPos({ x: event.clientX, y: event.clientY });
          }}
        >
          <Show
            when={paths().length}
            fallback={
              <div class="flex flex-col items-center gap-2 p-5 text-center text-meta text-theme-muted">
                <FolderGit2 size={24} aria-hidden="true" />
                <p>
                  {actionsDisabled()
                    ? "No repositories in workspace."
                    : "No matching repositories."}
                </p>
                <Show when={actionsDisabled()}>
                  <button
                    type="button"
                    onClick={props.onOpenRepoModal}
                    class="cursor-pointer rounded border border-theme-control-border px-2 py-1 text-theme-text hover:bg-theme-hover"
                  >
                    Add or Scan Repositories
                  </button>
                </Show>
              </div>
            }
          >
            <For each={paths()}>
              {(path) => (
                <Show when={repositories().get(path)}>
                  {(repo) => (
                    <RepoRow
                      repo={repo()}
                      isSelected={
                        workspaceStore.effectiveRepoPaths().length === 1 &&
                        workspaceStore.effectiveRepoPaths()[0] === path
                      }
                      isChecked={checked().has(path)}
                      onToggleChecked={() =>
                        workspaceStore.toggleRepoChecked(path)
                      }
                      onSelect={() => {
                        workspaceStore.focusSingleRepo(path);
                        props.onFocusRepo();
                      }}
                      onBranchClick={() => props.onBranchPickerOpen(repo())}
                      onNewWorktree={() => setWorktreeModalRepo(repo())}
                    />
                  )}
                </Show>
              )}
            </For>
          </Show>
        </div>
      </Show>

      <Show when={emptyContextMenuPos()}>
        {(position) => (
          <ContextMenu
            x={position().x}
            y={position().y}
            isOpen
            items={emptyMenuItems()}
            onClose={() => setEmptyContextMenuPos(null)}
          />
        )}
      </Show>
      <CreateWorktreeModal
        repo={worktreeModalRepo()}
        onClose={() => setWorktreeModalRepo(null)}
      />
    </div>
  );
};
