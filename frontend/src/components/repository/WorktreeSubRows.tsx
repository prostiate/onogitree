import { Component, createSignal, For, Show } from "solid-js";
import {
  Copy,
  Eraser,
  FolderOpen,
  GitFork,
  LocateFixed,
  Plus,
  Trash2,
} from "../../icons";
import type { WorktreeInfo } from "../../types/git";
import { ContextMenu, type MenuItem } from "../common/ContextMenu";
import {
  copyWorktreePath,
  isWorktreeInWorkspace,
  openWorktree,
  pruneStaleWorktrees,
  removeWorktreeWithConfirm,
  worktreeLabel,
} from "./worktreeActions";
import { repoStore } from "../../store/repoStore";

interface WorktreeSubRowsProps {
  repoPath: string;
  worktrees: WorktreeInfo[];
}

const hoverAction =
  "shrink-0 cursor-pointer rounded p-0.5 text-theme-muted opacity-0 hover:bg-theme-hover hover:text-theme-text focus-visible:opacity-100 group-hover/wt:opacity-100 disabled:cursor-default disabled:opacity-0";

const pill = "shrink-0 rounded px-1 text-[10px] leading-4";

export const WorktreeSubRows: Component<WorktreeSubRowsProps> = (props) => {
  const [menu, setMenu] = createSignal<{
    x: number;
    y: number;
    wt: WorktreeInfo;
  } | null>(null);
  const [pruning, setPruning] = createSignal(false);

  const hasPrunable = () => props.worktrees.some((w) => w.isPrunable);
  const canRemove = (wt: WorktreeInfo) => !wt.isMain;

  const prune = async () => {
    setPruning(true);
    try {
      await pruneStaleWorktrees(props.repoPath);
    } finally {
      setPruning(false);
    }
  };

  const menuItems = (wt: WorktreeInfo): MenuItem[] => [
    {
      id: "wt-open",
      label: isWorktreeInWorkspace(wt.path)
        ? "Focus Worktree"
        : "Add to Workspace",
      icon: isWorktreeInWorkspace(wt.path) ? (
        <LocateFixed size={14} class="text-theme-accent" />
      ) : (
        <Plus size={14} class="text-theme-accent" />
      ),
      onClick: () => void openWorktree(wt),
    },
    {
      id: "wt-open-folder",
      label: "Open in File Manager",
      icon: <FolderOpen size={14} />,
      onClick: () => void repoStore.openPath(wt.path),
    },
    {
      id: "wt-copy",
      label: "Copy Path",
      icon: <Copy size={14} />,
      onClick: () => copyWorktreePath(wt),
    },
    { id: "wt-div", label: "", divider: true },
    {
      id: "wt-remove",
      label: "Remove Worktree...",
      icon: <Trash2 size={14} class="text-theme-deleted" />,
      danger: true,
      disabled: !canRemove(wt),
      onClick: () => void removeWorktreeWithConfirm(props.repoPath, wt),
    },
  ];

  return (
    <div
      role="group"
      aria-label="Linked worktrees"
      class="border-b border-theme-border bg-theme-canvas/40 py-0.5"
    >
      <For each={props.worktrees}>
        {(wt) => {
          const inWorkspace = () => isWorktreeInWorkspace(wt.path);
          return (
            <div
              class="group/wt flex min-w-0 cursor-pointer items-center gap-1.5 py-0.5 pl-[30px] pr-2 text-meta hover:bg-theme-hover/60"
              title={wt.path}
              onClick={() => void openWorktree(wt)}
              onContextMenu={(event) => {
                event.preventDefault();
                event.stopPropagation();
                setMenu({ x: event.clientX, y: event.clientY, wt });
              }}
            >
              <GitFork
                size={12}
                class="shrink-0 text-theme-accent"
                aria-hidden="true"
              />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void openWorktree(wt);
                }}
                aria-label={`${inWorkspace() ? "Focus" : "Add"} worktree ${worktreeLabel(wt)}`}
                class="min-w-0 shrink cursor-pointer truncate text-left font-mono text-theme-text"
              >
                {worktreeLabel(wt)}
              </button>
              <span class="min-w-0 flex-1 truncate text-theme-muted">
                {wt.name}
              </span>
              <Show when={wt.isMain}>
                <span class={`${pill} bg-theme-elevated text-theme-muted`}>
                  main
                </span>
              </Show>
              <Show when={wt.isLocked}>
                <span
                  class={`${pill} bg-theme-modified-bg text-theme-modified`}
                >
                  Locked
                </span>
              </Show>
              <Show when={wt.isPrunable}>
                <span class={`${pill} bg-theme-deleted-bg text-theme-deleted`}>
                  Prunable
                </span>
              </Show>
              <button
                type="button"
                class={hoverAction}
                onClick={(e) => {
                  e.stopPropagation();
                  void openWorktree(wt);
                }}
                aria-label={
                  inWorkspace() ? "Focus worktree" : "Add worktree to workspace"
                }
                title={inWorkspace() ? "Focus worktree" : "Add to workspace"}
              >
                <Show when={inWorkspace()} fallback={<Plus size={12} />}>
                  <LocateFixed size={12} />
                </Show>
              </button>
              <button
                type="button"
                class={hoverAction}
                onClick={(e) => {
                  e.stopPropagation();
                  copyWorktreePath(wt);
                }}
                aria-label="Copy worktree path"
                title="Copy path"
              >
                <Copy size={12} />
              </button>
              <button
                type="button"
                class={`${hoverAction} hover:text-theme-deleted`}
                disabled={!canRemove(wt)}
                onClick={(e) => {
                  e.stopPropagation();
                  void removeWorktreeWithConfirm(props.repoPath, wt);
                }}
                aria-label="Remove worktree"
                title="Remove worktree..."
              >
                <Trash2 size={12} />
              </button>
            </div>
          );
        }}
      </For>
      <Show when={hasPrunable()}>
        <div class="flex items-center py-0.5 pl-[30px] pr-2">
          <button
            type="button"
            disabled={pruning()}
            onClick={() => void prune()}
            title="Remove stale worktree records (git worktree prune)"
            class="flex cursor-pointer items-center gap-1 rounded px-1 text-meta text-theme-muted hover:bg-theme-hover hover:text-theme-text disabled:cursor-default disabled:opacity-60"
          >
            <Eraser size={12} aria-hidden="true" />
            Prune stale
          </button>
        </div>
      </Show>
      <Show when={menu()}>
        {(m) => (
          <ContextMenu
            x={m().x}
            y={m().y}
            isOpen
            items={menuItems(m().wt)}
            onClose={() => setMenu(null)}
          />
        )}
      </Show>
    </div>
  );
};
