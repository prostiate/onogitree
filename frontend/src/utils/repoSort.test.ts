import { describe, expect, it } from "vitest";
import type { RepoStatus } from "../types/git";
import { sortRepositories } from "./repoSort";

function makeRepo(
  overrides: Partial<RepoStatus> & { name: string },
): RepoStatus {
  return {
    id: overrides.name,
    path: `/repos/${overrides.name}`,
    currentBranch: "main",
    aheadCount: 0,
    behindCount: 0,
    lastFetchedAt: "1 hour ago",
    lastActivityUnix: 1000,
    isDirty: false,
    changedFilesCount: 0,
    hasConflicts: false,
    isPinned: false,
    autoFetchEnabled: false,
    ...overrides,
  };
}

describe("sortRepositories", () => {
  const repos: RepoStatus[] = [
    makeRepo({ name: "zeta", lastActivityUnix: 100, isDirty: false }),
    makeRepo({
      name: "alpha",
      lastActivityUnix: 500,
      isDirty: true,
      changedFilesCount: 2,
    }),
    makeRepo({
      name: "middle",
      lastActivityUnix: 900,
      isDirty: true,
      changedFilesCount: 8,
    }),
    makeRepo({
      name: "pinned-old",
      isPinned: true,
      lastActivityUnix: 50,
    }),
  ];

  it("sorts by last-modified descending while keeping pinned repos first", () => {
    const sorted = sortRepositories(repos, "last-modified");
    expect(sorted.map((r) => r.name)).toEqual([
      "pinned-old",
      "middle",
      "alpha",
      "zeta",
    ]);
  });

  it("sorts dirty-first by conflicts, dirty count, ahead/behind, then name", () => {
    const withConflict = [
      ...repos,
      makeRepo({
        name: "conflict-repo",
        hasConflicts: true,
        isDirty: true,
        changedFilesCount: 1,
      }),
      makeRepo({ name: "ahead-repo", aheadCount: 3 }),
    ];
    const sorted = sortRepositories(withConflict, "dirty-first");
    expect(sorted.map((r) => r.name)).toEqual([
      "pinned-old",
      "conflict-repo",
      "middle",
      "alpha",
      "ahead-repo",
      "zeta",
    ]);
  });

  it("sorts alphabetically ascending and descending while keeping pinned repos first", () => {
    expect(sortRepositories(repos, "name-asc").map((r) => r.name)).toEqual([
      "pinned-old",
      "alpha",
      "middle",
      "zeta",
    ]);
    expect(sortRepositories(repos, "name-desc").map((r) => r.name)).toEqual([
      "pinned-old",
      "zeta",
      "middle",
      "alpha",
    ]);
  });
});
