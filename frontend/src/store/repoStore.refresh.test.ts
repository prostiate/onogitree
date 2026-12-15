import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RepoStatus } from "../types/git";
import { WailsBridge } from "../services/wailsBridge";
import { repoStore } from "./repoStore";

vi.mock("../services/wailsBridge", () => ({
  WailsBridge: {
    getActiveWorkspace: vi.fn(),
    refreshAll: vi.fn(),
    getRecentCommits: vi.fn(),
    getFileDiff: vi.fn(),
  },
}));

const status = (overrides: Partial<RepoStatus> = {}): RepoStatus => ({
  id: "/r/a",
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
  files: [{ path: "x.ts", status: "modified", staged: false }],
  ...overrides,
});

describe("repoStore.refreshAll polling", () => {
  beforeEach(async () => {
    vi.resetAllMocks();
    vi.mocked(WailsBridge.getActiveWorkspace).mockResolvedValue({
      id: "ws",
      name: "ws",
    } as never);
    vi.mocked(WailsBridge.refreshAll).mockResolvedValue([status()]);
    vi.mocked(WailsBridge.getRecentCommits).mockResolvedValue([]);
    vi.mocked(WailsBridge.getFileDiff).mockResolvedValue("diff");
    await repoStore.loadWorkspace();
    await repoStore.getDiff("/r/a", "x.ts", false);
    vi.clearAllMocks();
  });

  it("keeps state, diff cache and commits untouched when a poll sees no change", async () => {
    const before = repoStore.repositories();
    await repoStore.refreshAll(true);

    expect(repoStore.repositories()).toBe(before);
    expect(WailsBridge.getRecentCommits).not.toHaveBeenCalled();
    await repoStore.getDiff("/r/a", "x.ts", false);
    expect(WailsBridge.getFileDiff).not.toHaveBeenCalled();
  });

  it("invalidates diffs and reloads commits when the selected repo changed", async () => {
    vi.mocked(WailsBridge.refreshAll).mockResolvedValue([
      status({ lastActivityUnix: 200 }),
    ]);
    await repoStore.refreshAll(true);

    expect(repoStore.repositories()[0].lastActivityUnix).toBe(200);
    expect(WailsBridge.getRecentCommits).toHaveBeenCalledWith("/r/a", 25);
    await repoStore.getDiff("/r/a", "x.ts", false);
    expect(WailsBridge.getFileDiff).toHaveBeenCalledTimes(1);
  });

  it("always reloads on an explicit (non-quiet) refresh", async () => {
    await repoStore.refreshAll();

    expect(WailsBridge.getRecentCommits).toHaveBeenCalledTimes(1);
    await repoStore.getDiff("/r/a", "x.ts", false);
    expect(WailsBridge.getFileDiff).toHaveBeenCalledTimes(1);
  });
});
