import { describe, expect, it } from "vitest";
import type { RepoStatus } from "../types/git";
import { reconcileRepoStatuses, repoStatusEqual } from "./repoStatusReconcile";

const repo = (overrides: Partial<RepoStatus> = {}): RepoStatus => ({
  id: "a",
  name: "a",
  path: "/r/a",
  currentBranch: "main",
  aheadCount: 0,
  behindCount: 0,
  lastFetchedAt: "",
  lastActivityUnix: 100,
  isDirty: true,
  changedFilesCount: 1,
  hasConflicts: false,
  isPinned: false,
  autoFetchEnabled: true,
  files: [{ path: "x.ts", status: "modified", staged: false, additions: 1 }],
  ...overrides,
});

describe("repoStatusEqual", () => {
  it("treats structurally identical statuses as equal", () => {
    expect(repoStatusEqual(repo(), repo())).toBe(true);
  });

  it("detects scalar, file list and file field changes", () => {
    expect(repoStatusEqual(repo(), repo({ currentBranch: "dev" }))).toBe(false);
    expect(repoStatusEqual(repo(), repo({ lastActivityUnix: 101 }))).toBe(
      false,
    );
    expect(repoStatusEqual(repo(), repo({ files: [] }))).toBe(false);
    expect(repoStatusEqual(repo(), repo({ files: undefined }))).toBe(false);
    expect(
      repoStatusEqual(
        repo(),
        repo({
          files: [
            { path: "x.ts", status: "modified", staged: false, additions: 2 },
          ],
        }),
      ),
    ).toBe(false);
  });
});

describe("reconcileRepoStatuses", () => {
  it("returns the previous array when nothing changed", () => {
    const prev = [repo(), repo({ id: "b", path: "/r/b" })];
    const next = [repo(), repo({ id: "b", path: "/r/b" })];
    const result = reconcileRepoStatuses(prev, next);
    expect(result.list).toBe(prev);
    expect(result.changedPaths.size).toBe(0);
  });

  it("reuses unchanged entries and reports only changed paths", () => {
    const prev = [repo(), repo({ id: "b", path: "/r/b" })];
    const next = [repo(), repo({ id: "b", path: "/r/b", aheadCount: 2 })];
    const result = reconcileRepoStatuses(prev, next);
    expect(result.list).not.toBe(prev);
    expect(result.list[0]).toBe(prev[0]);
    expect(result.list[1]).toBe(next[1]);
    expect([...result.changedPaths]).toEqual(["/r/b"]);
  });

  it("reports added and removed repositories", () => {
    const prev = [repo(), repo({ id: "b", path: "/r/b" })];
    const next = [repo(), repo({ id: "c", path: "/r/c" })];
    const result = reconcileRepoStatuses(prev, next);
    expect(result.list.map((r) => r.id)).toEqual(["a", "c"]);
    expect(result.list[0]).toBe(prev[0]);
    expect([...result.changedPaths].sort()).toEqual(["/r/b", "/r/c"]);
  });

  it("returns a new array when only the order changed", () => {
    const prev = [repo(), repo({ id: "b", path: "/r/b" })];
    const next = [repo({ id: "b", path: "/r/b" }), repo()];
    const result = reconcileRepoStatuses(prev, next);
    expect(result.list).not.toBe(prev);
    expect(result.list[0]).toBe(prev[1]);
    expect(result.changedPaths.size).toBe(0);
  });
});
