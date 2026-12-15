import {
  createEffect,
  createMemo,
  createSignal,
  For,
  Show,
  type Component,
} from "solid-js";
import {
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  FolderTree,
  List,
} from "../../../icons";
import { repoStore } from "../../../store/repoStore";
import { settingsStore } from "../../../store/settingsStore";
import { workspaceStore } from "../../../store/workspaceStore";
import type { FileStatus, RepoStatus } from "../../../types/git";
import { buildFileTree, sortFiles } from "../../../utils/fileTree";
import { CommitComposer } from "./CommitComposer";
import { StagedSection } from "./StagedSection";
import { UnstagedSection } from "./UnstagedSection";
import {
  WorkingTreeFileMenu,
  type WorkingTreeFileTarget,
} from "./WorkingTreeFileMenu";

interface MultiRepoChangesPanelProps {
  isExpanded: boolean;
  onToggleAccordion: () => void;
}

const RepoChanges: Component<{
  repo: RepoStatus;
  isOpen: boolean;
  viewMode: "list" | "tree";
  onToggle: () => void;
}> = (props) => {
  const [hasOpened, setHasOpened] = createSignal(false);
  const [collapsedFolders, setCollapsedFolders] = createSignal<Set<string>>(
    new Set(),
  );
  const [contextMenu, setContextMenu] =
    createSignal<WorkingTreeFileTarget | null>(null);
  const files = createMemo(() => sortFiles(props.repo.files ?? [], "path"));
  const staged = createMemo(() => files().filter((file) => file.staged));
  const unstaged = createMemo(() => files().filter((file) => !file.staged));
  const stagedTree = createMemo(() => buildFileTree(staged()));
  const unstagedTree = createMemo(() => buildFileTree(unstaged()));
  const openContextMenu = (event: MouseEvent, file: FileStatus) =>
    setContextMenu({ x: event.clientX, y: event.clientY, file });
  const isFolderCollapsed = (id: string) => collapsedFolders().has(id);
  const toggleFolder = (id: string) => {
    setCollapsedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  createEffect(() => {
    if (props.isOpen) setHasOpened(true);
    else setContextMenu(null);
  });

  return (
    <div class="border-b border-theme-border">
      <button
        type="button"
        aria-expanded={props.isOpen}
        onClick={props.onToggle}
        class="flex w-full cursor-pointer items-center gap-2 px-3 py-1.5 text-left hover:bg-theme-hover focus-visible:outline-offset-[-2px]"
      >
        <ChevronRight
          size={14}
          class="shrink-0 text-theme-muted transition-transform"
          classList={{ "rotate-90": props.isOpen }}
          aria-hidden="true"
        />
        <span
          class="min-w-0 flex-1 truncate text-row font-medium"
          title={props.repo.path}
        >
          {props.repo.name}
        </span>
        <span class="shrink-0 tabular-nums text-meta text-theme-muted">
          {props.repo.changedFilesCount
            ? `${props.repo.changedFilesCount} changed`
            : "Clean"}
        </span>
      </button>
      <Show when={hasOpened()}>
        <div
          class="space-y-2.5 bg-theme-canvas px-3 pb-3 pt-2"
          hidden={!props.isOpen}
        >
          <CommitComposer repo={props.repo} stagedCount={staged().length} />
          <Show when={props.repo.hasConflicts}>
            <p class="text-meta text-theme-deleted">
              Resolve conflicts before committing.
            </p>
          </Show>
          <StagedSection
            repoPath={props.repo.path}
            files={staged()}
            tree={stagedTree()}
            viewMode={props.viewMode}
            isFolderCollapsed={isFolderCollapsed}
            onToggleFolder={toggleFolder}
            onContextMenu={openContextMenu}
          />
          <UnstagedSection
            repoPath={props.repo.path}
            files={unstaged()}
            tree={unstagedTree()}
            viewMode={props.viewMode}
            isFolderCollapsed={isFolderCollapsed}
            onToggleFolder={toggleFolder}
            onContextMenu={openContextMenu}
          />
          <Show when={contextMenu()}>
            {(target) => (
              <WorkingTreeFileMenu
                repoPath={props.repo.path}
                target={target()}
                onClose={() => setContextMenu(null)}
              />
            )}
          </Show>
        </div>
      </Show>
    </div>
  );
};

export const MultiRepoChangesPanel: Component<MultiRepoChangesPanelProps> = (
  props,
) => {
  const [openPaths, setOpenPaths] = createSignal<Set<string>>(new Set());
  const viewMode = () => settingsStore.settings().uncommittedChangesViewMode;
  const toggleViewMode = () =>
    settingsStore.updateSetting(
      "uncommittedChangesViewMode",
      viewMode() === "tree" ? "list" : "tree",
    );
  const repositories = createMemo(
    () => new Map(repoStore.repositories().map((repo) => [repo.path, repo])),
  );

  const toggleRepo = (path: string) => {
    setOpenPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const allExpanded = createMemo(() => {
    const paths = workspaceStore.checkedRepoPaths();
    return paths.length > 0 && paths.every((path) => openPaths().has(path));
  });

  const toggleExpandAll = () => {
    if (allExpanded()) {
      setOpenPaths(new Set<string>());
      return;
    }
    if (!props.isExpanded) props.onToggleAccordion();
    setOpenPaths(new Set(workspaceStore.checkedRepoPaths()));
  };

  return (
    <section
      aria-label="Changes"
      class="flex h-full min-h-0 flex-col bg-theme-surface"
    >
      <div class="flex shrink-0 items-center border-y border-theme-border hover:bg-theme-hover/50">
        <button
          type="button"
          class="flex min-w-0 flex-1 cursor-pointer items-center gap-2 px-3 py-2 text-left text-section focus-visible:outline-offset-[-2px]"
          aria-expanded={props.isExpanded}
          onClick={props.onToggleAccordion}
        >
          <ChevronRight
            size={14}
            class="shrink-0 text-theme-muted transition-transform"
            classList={{ "rotate-90": props.isExpanded }}
            aria-hidden="true"
          />
          <span>Changes</span>
        </button>
        <div class="flex shrink-0 items-center gap-0.5 pr-2">
          <button
            type="button"
            onClick={toggleViewMode}
            class="rounded p-1 text-theme-muted hover:bg-theme-hover hover:text-theme-text cursor-pointer transition-colors"
            aria-label={
              viewMode() === "tree"
                ? "Switch to list view"
                : "Switch to tree view"
            }
            title={
              viewMode() === "tree"
                ? "Switch to List View"
                : "Switch to Tree View"
            }
          >
            <Show
              when={viewMode() === "tree"}
              fallback={<FolderTree size={14} aria-hidden="true" />}
            >
              <List size={14} aria-hidden="true" />
            </Show>
          </button>
          <button
            type="button"
            onClick={toggleExpandAll}
            class="rounded p-1 text-theme-muted hover:bg-theme-hover hover:text-theme-text cursor-pointer transition-colors"
            aria-label={
              allExpanded()
                ? "Collapse all repositories"
                : "Expand all repositories"
            }
            title={allExpanded() ? "Collapse all" : "Expand all"}
          >
            <Show
              when={allExpanded()}
              fallback={<ChevronsUpDown size={14} aria-hidden="true" />}
            >
              <ChevronsDownUp size={14} aria-hidden="true" />
            </Show>
          </button>
        </div>
      </div>
      <div class="min-h-0 flex-1 overflow-y-auto" hidden={!props.isExpanded}>
        <For each={workspaceStore.checkedRepoPaths()}>
          {(path) => (
            <Show when={repositories().get(path)}>
              {(repo) => (
                <RepoChanges
                  repo={repo()}
                  isOpen={openPaths().has(path)}
                  viewMode={viewMode()}
                  onToggle={() => toggleRepo(path)}
                />
              )}
            </Show>
          )}
        </For>
      </div>
    </section>
  );
};
