import { WorktreeBridge } from "../../services/worktreeBridge";
import { confirmStore } from "../../store/confirmStore";
import { repoStore } from "../../store/repoStore";
import { workspaceStore } from "../../store/workspaceStore";
import type { WorktreeInfo } from "../../types/git";
import { isDirtyWorktreeError } from "../../utils/worktreePath";

const errorMessage = (err: unknown) =>
  err instanceof Error ? err.message : String(err);

export const worktreeLabel = (wt: WorktreeInfo) =>
  wt.branch || (wt.isDetached ? wt.head.slice(0, 7) : wt.name);

export const isWorktreeInWorkspace = (wtPath: string) =>
  repoStore.repositories().some((r) => r.path === wtPath);

/** Focuses the worktree if it is already a workspace repo, otherwise adds it. */
export async function openWorktree(wt: WorktreeInfo): Promise<void> {
  if (!isWorktreeInWorkspace(wt.path)) {
    await repoStore.addRepository(wt.path);
  }
  workspaceStore.focusSingleRepo(wt.path);
}

export function copyWorktreePath(wt: WorktreeInfo): void {
  void navigator.clipboard.writeText(wt.path);
}

async function runRemove(
  repoPath: string,
  wt: WorktreeInfo,
  force: boolean,
): Promise<"done" | "dirty"> {
  try {
    await WorktreeBridge.removeWorktree(repoPath, wt.path, force);
    return "done";
  } catch (err: unknown) {
    const message = errorMessage(err);
    if (!force && isDirtyWorktreeError(message)) return "dirty";
    throw err;
  }
}

/**
 * Confirms and removes a linked worktree. If Git refuses because of local
 * changes, asks a second time before force removing. Returns true on removal.
 */
export async function removeWorktreeWithConfirm(
  repoPath: string,
  wt: WorktreeInfo,
): Promise<boolean> {
  const branchNote = wt.branch ? `\nThe branch "${wt.branch}" is kept.` : "";
  const ok = await confirmStore.confirm({
    title: "Remove Worktree",
    message: `Remove worktree "${wt.name}"?\n${wt.path}${branchNote}`,
    confirmLabel: "Remove",
    danger: true,
  });
  if (!ok) return false;

  try {
    const result = await runRemove(repoPath, wt, false);
    if (result === "dirty") {
      const force = await confirmStore.confirm({
        title: "Force Remove Worktree",
        message: `"${wt.name}" has modified or untracked files.\nForce removing it permanently discards those changes.`,
        confirmLabel: "Force Remove",
        danger: true,
      });
      if (!force) return false;
      await runRemove(repoPath, wt, true);
    }
  } catch (err: unknown) {
    repoStore.reportError({
      title: "Remove Worktree Failed",
      repoPath,
      command: `git worktree remove ${wt.path}`,
      message: errorMessage(err),
    });
    return false;
  }

  const listed = repoStore.repositories().find((r) => r.path === wt.path);
  if (listed) await repoStore.removeRepository(listed.id);
  await repoStore.refreshRepo(repoPath);
  return true;
}

export async function pruneStaleWorktrees(repoPath: string): Promise<void> {
  try {
    await WorktreeBridge.pruneWorktrees(repoPath);
  } catch (err: unknown) {
    repoStore.reportError({
      title: "Prune Worktrees Failed",
      repoPath,
      command: "git worktree prune",
      message: errorMessage(err),
    });
    return;
  }
  await repoStore.refreshRepo(repoPath);
}
