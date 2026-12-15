import type { RepoStatus } from "../types/git";

export type RepoSortMode =
  | "last-modified"
  | "dirty-first"
  | "name-asc"
  | "name-desc";

export interface RepoSortOption {
  value: RepoSortMode;
  label: string;
}

export const REPO_SORT_OPTIONS: readonly RepoSortOption[] = [
  { value: "last-modified", label: "Last modified" },
  { value: "dirty-first", label: "Dirty & changes first" },
  { value: "name-asc", label: "Name (A → Z)" },
  { value: "name-desc", label: "Name (Z → A)" },
];

export function isRepoSortMode(value: unknown): value is RepoSortMode {
  return (
    value === "last-modified" ||
    value === "dirty-first" ||
    value === "name-asc" ||
    value === "name-desc"
  );
}

function compareNameAsc(a: RepoStatus, b: RepoStatus): number {
  return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
}

export function sortRepositories(
  repos: readonly RepoStatus[],
  mode: RepoSortMode,
): RepoStatus[] {
  return [...repos].sort((a, b) => {
    // Pinned repositories always stay at the top.
    const pinDiff = (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0);
    if (pinDiff !== 0) return pinDiff;

    switch (mode) {
      case "last-modified": {
        const diff = (b.lastActivityUnix ?? 0) - (a.lastActivityUnix ?? 0);
        return diff !== 0 ? diff : compareNameAsc(a, b);
      }
      case "dirty-first": {
        const conflictDiff =
          (b.hasConflicts ? 1 : 0) - (a.hasConflicts ? 1 : 0);
        if (conflictDiff !== 0) return conflictDiff;

        const dirtyDiff = (b.isDirty ? 1 : 0) - (a.isDirty ? 1 : 0);
        if (dirtyDiff !== 0) return dirtyDiff;

        if (a.isDirty && b.isDirty) {
          const countDiff = b.changedFilesCount - a.changedFilesCount;
          if (countDiff !== 0) return countDiff;
        }

        const pendingA = a.aheadCount + a.behindCount > 0 ? 1 : 0;
        const pendingB = b.aheadCount + b.behindCount > 0 ? 1 : 0;
        if (pendingB !== pendingA) return pendingB - pendingA;

        return compareNameAsc(a, b);
      }
      case "name-desc":
        return compareNameAsc(b, a);
      case "name-asc":
      default:
        return compareNameAsc(a, b);
    }
  });
}
