import type { FileStatus, RepoStatus } from "../types/git";

function fileStatusEqual(a: FileStatus, b: FileStatus): boolean {
  return (
    a.path === b.path &&
    a.oldPath === b.oldPath &&
    a.status === b.status &&
    a.staged === b.staged &&
    a.additions === b.additions &&
    a.deletions === b.deletions
  );
}

function fileListEqual(a?: FileStatus[], b?: FileStatus[]): boolean {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  return a.every((file, i) => fileStatusEqual(file, b[i]));
}

/** Structural equality for the fields a poll can change. */
export function repoStatusEqual(a: RepoStatus, b: RepoStatus): boolean {
  return (
    a.id === b.id &&
    a.name === b.name &&
    a.path === b.path &&
    a.currentBranch === b.currentBranch &&
    a.upstreamBranch === b.upstreamBranch &&
    a.aheadCount === b.aheadCount &&
    a.behindCount === b.behindCount &&
    a.lastFetchedAt === b.lastFetchedAt &&
    a.lastActivityUnix === b.lastActivityUnix &&
    a.isDirty === b.isDirty &&
    a.changedFilesCount === b.changedFilesCount &&
    a.hasConflicts === b.hasConflicts &&
    a.isPinned === b.isPinned &&
    a.autoFetchEnabled === b.autoFetchEnabled &&
    fileListEqual(a.files, b.files)
  );
}

export interface RepoStatusReconcileResult {
  /** `prev` itself when nothing changed, so signal setters can skip updates. */
  list: RepoStatus[];
  /** Paths of repositories that were added, removed, or changed. */
  changedPaths: Set<string>;
}

/**
 * Merges a fresh status snapshot into the previous one, reusing object
 * references for unchanged repositories so keyed UI does not re-render.
 */
export function reconcileRepoStatuses(
  prev: RepoStatus[],
  next: RepoStatus[],
): RepoStatusReconcileResult {
  const prevById = new Map(prev.map((repo) => [repo.id, repo]));
  const changedPaths = new Set<string>();
  const list = next.map((repo) => {
    const old = prevById.get(repo.id);
    prevById.delete(repo.id);
    if (old && repoStatusEqual(old, repo)) return old;
    changedPaths.add(repo.path);
    return repo;
  });
  for (const removed of prevById.values()) changedPaths.add(removed.path);

  const sameOrder =
    list.length === prev.length && list.every((repo, i) => repo === prev[i]);
  return { list: sameOrder ? prev : list, changedPaths };
}
