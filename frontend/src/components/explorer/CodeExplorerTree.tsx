import {
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  FilePlus,
  Folder,
  FolderOpen,
  FolderPlus,
  GitFork,
  Search,
} from "../../icons";
import {
  createEffect,
  createSignal,
  For,
  on,
  Show,
  type Component,
} from "solid-js";
import { confirmStore } from "../../store/confirmStore";
import { explorerFileTabId, explorerStore } from "../../store/explorerStore";
import { repoStore } from "../../store/repoStore";
import { workspaceStore } from "../../store/workspaceStore";
import type { FileEntry } from "../../types/explorer";
import { ContextMenu } from "../common/ContextMenu";
import { FileIcon } from "../common/FileIcon";
import {
  ExplorerPathModal,
  type ExplorerPromptState,
} from "./ExplorerPathModal";
import {
  buildExplorerMenuItems,
  type ExplorerMenuTarget,
} from "./explorerTreeMenu";

interface FolderProps {
  repoPath: string;
  relDir: string;
  name: string;
  depth: number;
  ignored?: boolean;
  onPrompt: (prompt: ExplorerPromptState) => void;
  onContextMenu: (target: ExplorerMenuTarget) => void;
}

const STICKY_ROW_PX = 28;
const MAX_STICKY_DEPTH = 5;

const row =
  "flex h-7 w-full min-w-0 cursor-pointer items-center gap-1.5 rounded px-1.5 text-left text-row hover:bg-theme-hover focus-visible:-outline-offset-2";

function joinRel(baseDir: string, name: string): string {
  const cleanName = name.replace(/^\/+/, "");
  return baseDir ? `${baseDir}/${cleanName}` : cleanName;
}

const FolderRow: Component<FolderProps> = (props) => {
  const state = () => explorerStore.directory(props.repoPath, props.relDir);
  const padding = () => `${6 + props.depth * 14}px`;
  const stickyTop = () => `${Math.min(props.depth, MAX_STICKY_DEPTH) * STICKY_ROW_PX}px`;
  const stickyZ = () => 25 - Math.min(props.depth, 15);

  createEffect(
    on(explorerStore.showHidden, () => {
      if (state().expanded)
        void explorerStore.loadDirectory(props.repoPath, props.relDir);
    }),
  );

  return (
    <li>
      <div
        class="group/folder flex h-7 items-center min-w-0"
        classList={{
          "sticky bg-theme-surface border-b border-theme-border/40":
            state().expanded,
        }}
        style={
          state().expanded
            ? { top: stickyTop(), "z-index": stickyZ() }
            : undefined
        }
        onContextMenu={(e) => {
          e.preventDefault();
          props.onContextMenu({
            repoPath: props.repoPath,
            relPath: props.relDir,
            name: props.name,
            isDir: true,
            isRepoRoot: props.depth === 0,
            x: e.clientX,
            y: e.clientY,
          });
        }}
      >
        <button
          type="button"
          aria-expanded={state().expanded}
          class={`${row} flex-1`}
          style={{ "padding-left": padding() }}
          title={props.depth === 0 ? props.repoPath : props.relDir}
          onClick={() =>
            void explorerStore.toggleFolder(props.repoPath, props.relDir)
          }
        >
          <Show
            when={state().expanded}
            fallback={
              <ChevronRight
                class="size-3 shrink-0 text-theme-muted"
                aria-hidden="true"
              />
            }
          >
            <ChevronDown
              class="size-3 shrink-0 text-theme-muted"
              aria-hidden="true"
            />
          </Show>
          <Show
            when={props.depth === 0}
            fallback={
              <Show
                when={state().expanded}
                fallback={
                  <Folder
                    class="size-3.5 shrink-0 text-theme-muted"
                    aria-hidden="true"
                  />
                }
              >
                <FolderOpen
                  class="size-3.5 shrink-0 text-theme-muted"
                  aria-hidden="true"
                />
              </Show>
            }
          >
            <GitFork
              class="size-3.5 shrink-0 text-theme-accent"
              aria-hidden="true"
            />
          </Show>
          <span
            class="truncate"
            classList={{
              "font-semibold": props.depth === 0,
              "text-theme-muted": props.ignored,
            }}
          >
            {props.name}
          </span>
        </button>
        <div class="flex shrink-0 items-center gap-0.5 pr-1 opacity-0 group-hover/folder:opacity-100 focus-within:opacity-100 transition-opacity">
          <button
            type="button"
            title="New File"
            aria-label={`New file in ${props.name}`}
            class="rounded p-0.5 text-theme-muted hover:bg-theme-hover hover:text-theme-text cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              props.onPrompt({
                kind: "new-file",
                repoPath: props.repoPath,
                baseDir: props.relDir,
                initialValue: "",
              });
            }}
          >
            <FilePlus class="size-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            title="New Folder"
            aria-label={`New folder in ${props.name}`}
            class="rounded p-0.5 text-theme-muted hover:bg-theme-hover hover:text-theme-text cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              props.onPrompt({
                kind: "new-folder",
                repoPath: props.repoPath,
                baseDir: props.relDir,
                initialValue: "",
              });
            }}
          >
            <FolderPlus class="size-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            title="Expand all directories (in-depth)"
            aria-label={`Expand all directories in ${props.name}`}
            class="rounded p-0.5 text-theme-muted hover:bg-theme-hover hover:text-theme-text cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              void explorerStore.expandDeep(props.repoPath, props.relDir);
            }}
          >
            <ChevronsUpDown class="size-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            title="Collapse all directories"
            aria-label={`Collapse all directories in ${props.name}`}
            class="rounded p-0.5 text-theme-muted hover:bg-theme-hover hover:text-theme-text cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              explorerStore.collapseFolderTree(props.repoPath, props.relDir);
            }}
          >
            <ChevronsDownUp class="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
      <Show when={state().expanded}>
        <ul>
          <Show
            when={state().entries}
            fallback={
              <li
                class="py-1 pr-2 text-meta text-theme-muted"
                style={{ "padding-left": `${22 + props.depth * 14}px` }}
              >
                <Show
                  when={state().error}
                  fallback={<span role="status">Loading files…</span>}
                >
                  <span role="alert" title={state().error}>
                    Could not load folder.
                  </span>
                  <button
                    type="button"
                    class="ml-2 cursor-pointer rounded px-1 text-theme-accent hover:bg-theme-hover"
                    onClick={() =>
                      void explorerStore.loadDirectory(
                        props.repoPath,
                        props.relDir,
                      )
                    }
                  >
                    Retry
                  </button>
                </Show>
              </li>
            }
          >
            {(entries) => (
              <For
                each={entries()}
                fallback={
                  <li
                    class="py-1 text-meta text-theme-muted"
                    style={{ "padding-left": `${22 + props.depth * 14}px` }}
                  >
                    No visible files
                  </li>
                }
              >
                {(entry) => (
                  <Show
                    when={entry.isDir}
                    fallback={
                      <FileRow
                        entry={entry}
                        repoPath={props.repoPath}
                        depth={props.depth + 1}
                        onContextMenu={props.onContextMenu}
                      />
                    }
                  >
                    <FolderRow
                      repoPath={props.repoPath}
                      relDir={entry.relPath}
                      name={entry.name}
                      ignored={entry.isIgnored}
                      depth={props.depth + 1}
                      onPrompt={props.onPrompt}
                      onContextMenu={props.onContextMenu}
                    />
                  </Show>
                )}
              </For>
            )}
          </Show>
        </ul>
      </Show>
    </li>
  );
};

const FileRow: Component<{
  entry: FileEntry;
  repoPath: string;
  depth: number;
  onContextMenu: (target: ExplorerMenuTarget) => void;
}> = (props) => {
  let buttonRef: HTMLButtonElement | undefined;
  const active = () =>
    workspaceStore.activeTabId() ===
    explorerFileTabId(props.repoPath, props.entry.relPath);
  const revealed = () => {
    const h = explorerStore.highlightedFile();
    return h?.repoPath === props.repoPath && h.relPath === props.entry.relPath;
  };
  createEffect(() => {
    if (revealed() && buttonRef) {
      queueMicrotask(() => buttonRef?.scrollIntoView({ block: "center", behavior: "smooth" }));
    }
  });
  return (
    <li>
      <button
        ref={buttonRef}
        type="button"
        aria-current={active() ? "true" : undefined}
        title={props.entry.relPath}
        class={`${row} ${
          revealed()
            ? "bg-theme-accent-soft ring-1 ring-inset ring-theme-accent text-theme-text"
            : active()
              ? "bg-theme-accent-soft hover:bg-theme-accent-soft"
              : ""
        }`}
        style={{ "padding-left": `${24 + props.depth * 14}px` }}
        onClick={() => {
          explorerStore.clearHighlightedFile();
          void explorerStore.openFile(props.repoPath, props.entry.relPath);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          props.onContextMenu({
            repoPath: props.repoPath,
            relPath: props.entry.relPath,
            name: props.entry.name,
            isDir: false,
            isRepoRoot: false,
            x: e.clientX,
            y: e.clientY,
          });
        }}
      >
        <FileIcon filePath={props.entry.relPath} class="shrink-0" />
        <span
          class="truncate"
          classList={{ "text-theme-muted": props.entry.isIgnored && !active() }}
        >
          {props.entry.name}
        </span>
      </button>
    </li>
  );
};

export const CodeExplorerTree: Component = () => {
  const [promptState, setPromptState] = createSignal<ExplorerPromptState | null>(
    null,
  );
  const [menuTarget, setMenuTarget] = createSignal<ExplorerMenuTarget | null>(
    null,
  );

  const handlePromptSubmit = async (
    state: ExplorerPromptState,
    value: string,
  ) => {
    if (state.kind === "new-file") {
      await explorerStore.createFile(
        state.repoPath,
        joinRel(state.baseDir, value),
      );
    } else if (state.kind === "new-folder") {
      await explorerStore.createDirectory(
        state.repoPath,
        joinRel(state.baseDir, value),
      );
    } else if (state.kind === "rename" && state.targetPath) {
      await explorerStore.renamePath(
        state.repoPath,
        state.targetPath,
        value,
        Boolean(state.isDir),
      );
    }
    void repoStore.refreshRepo(state.repoPath);
  };

  const handleDelete = async (target: ExplorerMenuTarget) => {
    const ok = await confirmStore.confirm({
      title: target.isDir ? "Delete Folder" : "Delete File",
      message: `Permanently delete "${target.relPath}"${target.isDir ? " and all its contents" : ""}?`,
      confirmLabel: "Delete",
      danger: true,
    });
    if (!ok) return;
    await explorerStore.deletePath(target.repoPath, target.relPath, target.isDir);
    void repoStore.refreshRepo(target.repoPath);
  };

  return (
    <section
      aria-labelledby="code-explorer-title"
      class="flex min-h-0 flex-1 flex-col"
    >
      <header class="flex min-h-9 shrink-0 items-center justify-between gap-2 border-b border-theme-border px-3 py-1">
        <h2 id="code-explorer-title" class="text-section">
          Code Explorer
        </h2>
        <div class="flex items-center gap-0.5">
          <button
            type="button"
            title="Expand all repos 1 level"
            aria-label="Expand all repositories 1 level"
            class="cursor-pointer rounded p-1 text-theme-muted hover:bg-theme-hover hover:text-theme-text"
            onClick={() =>
              void explorerStore.expandAllOneLevel(workspaceStore.repoPaths())
            }
          >
            <ChevronsUpDown class="size-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            title="Collapse all folders"
            aria-label="Collapse all folders"
            class="cursor-pointer rounded p-1 text-theme-muted hover:bg-theme-hover hover:text-theme-text"
            onClick={() => explorerStore.collapseAllRepos()}
          >
            <ChevronsDownUp class="size-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            title="Quick Open (Ctrl+P)"
            aria-label="Quick Open"
            aria-keyshortcuts="Control+p Meta+p"
            class="cursor-pointer rounded p-1 text-theme-muted hover:bg-theme-hover hover:text-theme-text"
            onClick={() => explorerStore.setQuickOpenVisible(true)}
          >
            <Search class="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </header>
      <label class="flex min-h-8 shrink-0 cursor-pointer items-center gap-2 px-3 text-meta text-theme-muted hover:text-theme-text">
        <input
          type="checkbox"
          class="accent-theme-accent"
          checked={explorerStore.showHidden()}
          onChange={(event) =>
            explorerStore.setShowHidden(event.currentTarget.checked)
          }
        />
        Show hidden and ignored files
      </label>
      <ul class="relative min-h-0 flex-1 overflow-auto px-1 pb-2">
        <For
          each={workspaceStore.repoPaths()}
          fallback={
            <li class="px-2 py-2 text-meta text-theme-muted">
              Add a repository to browse its files.
            </li>
          }
        >
          {(path) => (
            <FolderRow
              repoPath={path}
              relDir=""
              name={
                repoStore.repositories().find((repo) => repo.path === path)
                  ?.name ?? path
              }
              depth={0}
              onPrompt={setPromptState}
              onContextMenu={setMenuTarget}
            />
          )}
        </For>
      </ul>
      <ContextMenu
        isOpen={menuTarget() !== null}
        x={menuTarget()?.x ?? 0}
        y={menuTarget()?.y ?? 0}
        onClose={() => setMenuTarget(null)}
        items={
          menuTarget()
            ? buildExplorerMenuItems(menuTarget()!, setPromptState, (t) => void handleDelete(t))
            : []
        }
      />
      <ExplorerPathModal
        state={promptState()}
        onClose={() => setPromptState(null)}
        onSubmit={handlePromptSubmit}
      />
    </section>
  );
};
