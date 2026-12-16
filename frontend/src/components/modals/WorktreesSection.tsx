import { Component, createEffect, createSignal, For, Show } from "solid-js";
import { Copy, FolderOpen, GitFork, Plus } from "../../icons";
import { RepoActionsBridge } from "../../services/repoActionsBridge";
import { repoStore } from "../../store/repoStore";
import type { WorktreeInfo } from "../../types/git";

interface WorktreesSectionProps {
  repoPath: string;
  isOpen: boolean;
  onClose: () => void;
}

export const WorktreesSection: Component<WorktreesSectionProps> = (props) => {
  const [worktrees, setWorktrees] = createSignal<WorktreeInfo[]>([]);

  createEffect(() => {
    const path = props.repoPath;
    if (!props.isOpen || !path) return;
    void RepoActionsBridge.listWorktrees(path)
      .then((list) => setWorktrees(list))
      .catch(() => setWorktrees([]));
  });

  const isInWorkspace = (wtPath: string) =>
    repoStore.repositories().some((r) => r.path === wtPath);

  const openOrFocusWorktree = async (wt: WorktreeInfo) => {
    if (isInWorkspace(wt.path)) {
      repoStore.selectRepo(wt.path);
    } else {
      await repoStore.addRepository(wt.path);
      repoStore.selectRepo(wt.path);
    }
    props.onClose();
  };

  return (
    <Show when={worktrees().length > 1}>
      <div class="border-b border-theme-border bg-theme-canvas/60 px-3 py-2 space-y-1.5">
        <div class="flex items-center justify-between text-[11px] font-semibold text-theme-muted">
          <span class="inline-flex items-center gap-1.5">
            <GitFork class="w-3.5 h-3.5 text-theme-accent" />
            <span>Linked Worktrees ({worktrees().length})</span>
          </span>
          <span class="font-normal">Click to focus or add to workspace</span>
        </div>
        <div class="space-y-1 max-h-32 overflow-y-auto">
          <For each={worktrees()}>
            {(wt) => {
              const isCurrent = () => wt.path === props.repoPath;
              const added = () => isInWorkspace(wt.path);
              return (
                <div
                  class={`flex items-center justify-between gap-2 rounded border px-2 py-1 text-[11px] ${
                    isCurrent()
                      ? "border-theme-accent/50 bg-theme-accent-soft/40 text-theme-text"
                      : "border-theme-border bg-theme-surface text-theme-text hover:bg-theme-hover"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => void openOrFocusWorktree(wt)}
                    title={`${wt.path}${wt.branch ? ` (${wt.branch})` : ""}`}
                    class="flex min-w-0 flex-1 items-center gap-1.5 text-left cursor-pointer"
                  >
                    <span class="font-mono font-semibold truncate">
                      {wt.branch || (wt.isDetached ? wt.head.slice(0, 7) : wt.name)}
                    </span>
                    <span class="shrink-0 rounded bg-theme-elevated px-1 py-0.5 text-[10px] text-theme-muted">
                      {wt.isMain ? "main" : "worktree"}
                    </span>
                    <Show when={wt.isLocked}>
                      <span class="shrink-0 rounded bg-theme-modified-bg px-1 py-0.5 text-[10px] text-theme-modified">
                        locked
                      </span>
                    </Show>
                    <Show when={!added()}>
                      <span class="inline-flex shrink-0 items-center gap-0.5 rounded bg-theme-accent-soft px-1 py-0.5 text-[10px] text-theme-accent">
                        <Plus class="w-2.5 h-2.5" /> Add
                      </span>
                    </Show>
                  </button>
                  <div class="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void repoStore.openPath(wt.path)}
                      title={`Open folder: ${wt.path}`}
                      aria-label={`Open ${wt.name} in file manager`}
                      class="p-1 rounded text-theme-muted hover:bg-theme-hover hover:text-theme-text cursor-pointer"
                    >
                      <FolderOpen class="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void navigator.clipboard.writeText(wt.path)}
                      title={`Copy path: ${wt.path}`}
                      aria-label={`Copy path for ${wt.name}`}
                      class="p-1 rounded text-theme-muted hover:bg-theme-hover hover:text-theme-text cursor-pointer"
                    >
                      <Copy class="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            }}
          </For>
        </div>
      </div>
    </Show>
  );
};
