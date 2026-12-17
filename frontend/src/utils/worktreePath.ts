import type { WorktreeInfo } from "../types/git";

/** Turns a branch name into a single safe folder-name segment. */
export function sanitizeBranchForPath(branch: string): string {
  return branch
    .trim()
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/\.{2,}/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "");
}

/** Suggests `<parentDir>/<repoName>-wt-<branch>` next to the repo folder. */
export function suggestWorktreePath(repoPath: string, branch: string): string {
  const safeBranch = sanitizeBranchForPath(branch);
  if (!safeBranch) return "";
  const sep = repoPath.includes("\\") && !repoPath.includes("/") ? "\\" : "/";
  const trimmed = repoPath.replace(/[\\/]+$/, "");
  const cut = trimmed.lastIndexOf(sep);
  const parent = cut >= 0 ? trimmed.slice(0, cut) : "";
  const repoName = cut >= 0 ? trimmed.slice(cut + 1) : trimmed;
  return `${parent}${sep}${repoName}-wt-${safeBranch}`;
}

/** Worktrees sharing the repo's Git dir, excluding the repo itself and bare entries. */
export function otherWorktrees(
  worktrees: WorktreeInfo[] | undefined,
  repoPath: string,
): WorktreeInfo[] {
  return (worktrees ?? []).filter((w) => w.path !== repoPath && !w.isBare);
}

/** True when `git worktree remove` refused because the worktree has local changes. */
export function isDirtyWorktreeError(message: string): boolean {
  return /modified or untracked files|use --force/i.test(message);
}
