import { Component, createSignal, Show } from "solid-js";
import {
  Pin,
  GitBranch,
  GitFork,
  GitMerge,
  Radio,
  RefreshCw,
  X,
  AlertTriangle,
  Key,
} from "../../icons";
import type { RepoStatus } from "../../types/git";
import { repoStore } from "../../store/repoStore";
import { batchStore } from "../../store/batchStore";
import { workspaceStore } from "../../store/workspaceStore";
import { ContextMenu } from "../common/ContextMenu";
import { buildRepoContextMenuItems } from "./repoContextMenu";
import { WorktreeSubRows } from "./WorktreeSubRows";
import { otherWorktrees } from "../../utils/worktreePath";

interface RepoRowProps {
  repo: RepoStatus;
  isSelected: boolean;
  isChecked: boolean;
  onToggleChecked: () => void;
  onSelect: () => void;
  onBranchClick: () => void;
  onNewWorktree: () => void;
}

const iconButton =
  "shrink-0 cursor-pointer rounded p-0.5 text-theme-muted hover:bg-theme-hover hover:text-theme-text";

export const RepoRow: Component<RepoRowProps> = (props) => {
  const [contextMenuPos, setContextMenuPos] = createSignal<{
    x: number;
    y: number;
  } | null>(null);
  const [worktreesOpen, setWorktreesOpen] = createSignal(false);
  const linkedWorktrees = () =>
    otherWorktrees(props.repo.worktrees, props.repo.path);
  const worktreeCount = () => linkedWorktrees().length;
  const worktreesExpanded = () => worktreesOpen() && worktreeCount() > 0;
  const batchEvent = () => batchStore.progressEvents()[props.repo.id];
  const pinLabel = () =>
    props.repo.isPinned ? "Unpin repository" : "Pin repository to top";
  const autoFetchLabel = () =>
    props.repo.autoFetchEnabled ? "Disable auto-fetch" : "Enable auto-fetch";

  const menuItems = () =>
    buildRepoContextMenuItems({
      repo: props.repo,
      onBranchClick: props.onBranchClick,
      onNewWorktree: props.onNewWorktree,
    });

  return (
    <>
      <div
        onClick={props.onSelect}
        onContextMenu={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setContextMenuPos({ x: event.clientX, y: event.clientY });
        }}
        title={props.repo.path}
        class="group grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-2 gap-y-1 border-b border-l border-theme-border px-2 py-1.5 cursor-pointer transition-colors"
        classList={{
          "bg-theme-accent-soft border-l-theme-accent": props.isSelected,
          "border-l-transparent hover:bg-theme-hover/60": !props.isSelected,
        }}
      >
        <input
          type="checkbox"
          aria-label={`Select ${props.repo.name}`}
          title={props.repo.path}
          checked={props.isChecked}
          onClick={(e) => e.stopPropagation()}
          onChange={props.onToggleChecked}
          class="size-3.5 self-center cursor-pointer accent-theme-accent"
        />
        <div class="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            aria-current={props.isSelected ? "true" : undefined}
            onClick={(e) => {
              e.stopPropagation();
              props.onSelect();
            }}
            class="min-w-0 flex-1 cursor-pointer truncate text-left text-row font-semibold"
          >
            {props.repo.name}
          </button>
          <Show when={props.repo.isDirty}>
            <span
              class="size-1.5 shrink-0 rounded-full bg-theme-modified"
              role="img"
              aria-label="Uncommitted changes"
              title="Uncommitted changes"
            />
          </Show>
          <Show when={worktreeCount() > 0}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setWorktreesOpen((open) => !open);
              }}
              aria-expanded={worktreesExpanded()}
              aria-label={`${worktreesExpanded() ? "Hide" : "Show"} ${worktreeCount()} linked worktrees`}
              title={`${worktreeCount()} linked worktree${worktreeCount() === 1 ? "" : "s"}`}
              class="flex shrink-0 cursor-pointer items-center gap-0.5 rounded border px-1 text-meta tabular-nums leading-4 transition-colors"
              classList={{
                "border-theme-accent/50 bg-theme-accent-soft text-theme-accent":
                  worktreesExpanded(),
                "border-theme-border text-theme-muted hover:bg-theme-hover hover:text-theme-text":
                  !worktreesExpanded(),
              }}
            >
              <GitFork size={11} aria-hidden="true" />
              {worktreeCount()} wt
            </button>
          </Show>
          <Show when={batchEvent()?.status === "running"}>
            <span
              title={batchEvent()?.message}
              aria-label="Git operation running"
              role="status"
            >
              <RefreshCw
                size={13}
                class="motion-safe:animate-spin text-theme-accent"
              />
            </span>
          </Show>
          <Show
            when={
              props.repo.hasConflicts || batchEvent()?.status === "conflict"
            }
          >
            <span class="flex items-center gap-1 rounded bg-theme-deleted-bg px-1 text-meta text-theme-deleted">
              <AlertTriangle size={12} aria-hidden="true" />
              Conflict
            </span>
          </Show>
          <Show when={batchEvent()?.status === "auth_required"}>
            <span
              title="Authentication required"
              class="flex items-center gap-1 rounded bg-theme-modified-bg px-1 text-meta text-theme-modified"
            >
              <Key size={12} aria-hidden="true" />
              Auth
            </span>
          </Show>
          <button
            type="button"
            class={iconButton}
            onClick={(e) => {
              e.stopPropagation();
              workspaceStore.openTab({
                id: `branches:${props.repo.path}`,
                kind: "branches",
                title: `Branches: ${props.repo.name}`,
                repoPath: props.repo.path,
                repoName: props.repo.name,
              });
            }}
            aria-label={`Branch audit for ${props.repo.name}`}
            title="Branch Audit (merged into main/staging, created at, origin base)"
          >
            <GitMerge size={13} />
          </button>
          <button
            type="button"
            class={iconButton}
            onClick={(e) => {
              e.stopPropagation();
              void repoStore.togglePin(props.repo.id);
            }}
            aria-pressed={props.repo.isPinned}
            aria-label={pinLabel()}
            title={pinLabel()}
          >
            <Pin
              size={13}
              classList={{ "text-theme-accent": props.repo.isPinned }}
            />
          </button>
          <button
            type="button"
            class={iconButton}
            onClick={(e) => {
              e.stopPropagation();
              void repoStore.refreshRepo(props.repo.path);
            }}
            aria-label="Refresh repository status"
            title="Refresh repository status"
          >
            <RefreshCw
              size={13}
              classList={{
                "motion-safe:animate-spin text-theme-accent":
                  repoStore.isRefreshingRepo(props.repo.path),
              }}
            />
          </button>
          <button
            type="button"
            class={iconButton}
            onClick={(e) => {
              e.stopPropagation();
              void repoStore.removeRepository(props.repo.id);
            }}
            aria-label="Remove repository"
            title="Remove repository"
          >
            <X size={13} />
          </button>
        </div>

        <div class="col-start-2 flex min-w-0 items-center gap-1.5 text-meta">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              props.onBranchClick();
            }}
            class="flex min-w-0 max-w-40 cursor-pointer items-center gap-1 rounded bg-theme-elevated px-1.5 py-0.5 font-mono text-theme-text hover:bg-theme-hover"
            title={`Switch branch from ${props.repo.currentBranch}`}
          >
            <GitBranch
              size={13}
              class="shrink-0 text-theme-accent"
              aria-hidden="true"
            />
            <span class="truncate">{props.repo.currentBranch}</span>
          </button>
          <Show when={props.repo.aheadCount > 0}>
            <span
              class="shrink-0 tabular-nums text-theme-added"
              title={`${props.repo.aheadCount} unpushed commits`}
            >
              +{props.repo.aheadCount}↑
            </span>
          </Show>
          <Show when={props.repo.behindCount > 0}>
            <span
              class="shrink-0 tabular-nums text-theme-modified"
              title={`${props.repo.behindCount} commits behind`}
            >
              ~{props.repo.behindCount}↓
            </span>
          </Show>
          <span
            class="ml-auto min-w-0 truncate text-theme-muted"
            title={props.repo.lastFetchedAt}
          >
            {props.repo.lastFetchedAt}
          </span>
          <button
            type="button"
            class={iconButton}
            aria-pressed={props.repo.autoFetchEnabled}
            aria-label={autoFetchLabel()}
            title={autoFetchLabel()}
            onClick={(e) => {
              e.stopPropagation();
              void repoStore.toggleAutoFetch(props.repo.id);
            }}
          >
            <Radio
              size={13}
              classList={{ "text-theme-accent": props.repo.autoFetchEnabled }}
            />
          </button>
        </div>

        <Show when={contextMenuPos()}>
          {(position) => (
            <ContextMenu
              x={position().x}
              y={position().y}
              isOpen
              items={menuItems()}
              onClose={() => setContextMenuPos(null)}
            />
          )}
        </Show>
      </div>
      <Show when={worktreesExpanded()}>
        <WorktreeSubRows
          repoPath={props.repo.path}
          worktrees={linkedWorktrees()}
        />
      </Show>
    </>
  );
};
