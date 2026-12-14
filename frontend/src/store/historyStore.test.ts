import { createRoot } from "solid-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { WailsBridge } from "../services/wailsBridge";
import type { CommitDetail, MultiRepoCommit } from "../types/git";
import { createHistoryStore } from "./historyStore";

vi.mock("../services/wailsBridge", () => ({
  WailsBridge: {
    getRecentCommits: vi.fn(),
    getMultiRepoHistory: vi.fn(),
    getCommitDetails: vi.fn(),
    getCommitFileDiff: vi.fn(),
  },
}));

const alpha: MultiRepoCommit = {
  repoPath: "/alpha",
  repoName: "alpha",
  timestampUnix: 1733011200,
  hash: "alpha-hash",
  shortHash: "alpha",
  authorName: "Ada",
  authorEmail: "ada@example.test",
  date: "2024-12-01T00:00:00Z",
  relativeDate: "a day ago",
  subject: "Add workspace history",
  parents: [],
};
const beta: MultiRepoCommit = {
  ...alpha,
  repoPath: "/beta",
  repoName: "beta",
  hash: "beta-hash",
  shortHash: "beta",
  subject: "Repair repo selection",
};

describe("historyStore", () => {
  beforeEach(() => vi.resetAllMocks());

  it("serves single-repo commits synchronously until the repo is invalidated", async () => {
    const store = createRoot(createHistoryStore);
    const recent = vi.mocked(WailsBridge.getRecentCommits);
    recent.mockResolvedValueOnce([alpha]);
    await store.loadHistoryForSelection(["/alpha"]);
    await store.loadHistoryForSelection([]);
    const cached = store.loadHistoryForSelection(["/alpha"]);
    expect(store.timelineCommits()).toEqual([alpha]);
    expect(recent).toHaveBeenCalledTimes(1);
    await cached;

    store.invalidateRepoCache("/alpha");
    recent.mockResolvedValueOnce([{ ...alpha, subject: "Updated history" }]);
    await store.loadHistoryForSelection(["/alpha"]);
    expect(store.timelineCommits()[0]?.subject).toBe("Updated history");
    expect(recent).toHaveBeenCalledTimes(2);
  });

  it("combines a trimmed, case-insensitive search with a repository filter", async () => {
    const store = createRoot(createHistoryStore);
    vi.mocked(WailsBridge.getMultiRepoHistory).mockResolvedValue({
      commits: [alpha, beta],
      errors: [],
    });
    await store.loadHistoryForSelection(["/alpha", "/beta"]);
    store.setSearchQuery(" WORKSPACE ");
    expect(store.timelineCommits()).toEqual([alpha]);
    store.setRepoFilter("/beta");
    expect(store.timelineCommits()).toEqual([]);
    store.setSearchQuery("");
    expect(store.timelineCommits()).toEqual([beta]);
    expect(store.groupedCommits()).toEqual({ "/beta": [beta] });
  });

  it("reloads the selected repository when scope changes and reuses its current-branch cache on return", async () => {
    const store = createRoot(createHistoryStore);
    const recent = vi
      .mocked(WailsBridge.getRecentCommits)
      .mockResolvedValue([alpha]);
    const otherBranch = {
      ...alpha,
      hash: "other-branch",
      subject: "Other branch",
    };
    const allBranches = vi
      .mocked(WailsBridge.getMultiRepoHistory)
      .mockResolvedValue({
        commits: [otherBranch, alpha],
        errors: [],
      });
    await store.loadHistoryForSelection(["/alpha"]);
    await store.setBranchScope("all");
    expect(allBranches).toHaveBeenCalledWith(
      ["/alpha"],
      expect.any(Number),
      true,
    );
    expect(store.timelineCommits()).toEqual([otherBranch, alpha]);
    await store.setBranchScope("current");
    expect(store.timelineCommits()).toEqual([alpha]);
    expect(recent).toHaveBeenCalledTimes(1);
  });

  it("discards an invalidated result that resolves after a fresh request", async () => {
    const store = createRoot(createHistoryStore);
    let completeStale: (commits: MultiRepoCommit[]) => void = () => {};
    const stale = new Promise<MultiRepoCommit[]>((resolve) => {
      completeStale = resolve;
    });
    const updated = { ...alpha, subject: "Updated history" };
    vi.mocked(WailsBridge.getRecentCommits)
      .mockReturnValueOnce(stale)
      .mockResolvedValueOnce([updated]);
    const request = store.loadHistoryForSelection(["/alpha"]);
    store.invalidateRepoCache("/alpha");
    await store.loadHistoryForSelection(["/alpha"]);
    completeStale([alpha]);
    await request;
    await store.loadHistoryForSelection(["/alpha"]);
    expect(store.timelineCommits()).toEqual([updated]);
  });

  it("keeps the latest commit detail when an older repo request resolves last", async () => {
    const store = createRoot(createHistoryStore);
    const detail: CommitDetail = {
      ...alpha,
      body: "",
      parents: [],
      files: [],
      totalAdditions: 0,
      totalDeletions: 0,
    };
    let completeStale: (detail: CommitDetail) => void = () => {};
    const stale = new Promise<CommitDetail>((resolve) => {
      completeStale = resolve;
    });
    const next = { ...detail, subject: "Same hash in a different repo" };
    vi.mocked(WailsBridge.getCommitDetails)
      .mockReturnValueOnce(stale)
      .mockResolvedValueOnce(next);
    const request = store.selectCommit("/alpha", alpha.hash);
    await store.selectCommit("/beta", alpha.hash);
    completeStale(detail);
    await request;
    expect(store.selectedCommit()).toEqual({
      repoPath: "/beta",
      hash: alpha.hash,
    });
    expect(store.commitDetail()).toEqual(next);
    vi.mocked(WailsBridge.getCommitFileDiff).mockResolvedValue("diff");
    await expect(
      store.getCommitFileDiff("/beta", alpha.hash, "README"),
    ).resolves.toBe("diff");
    expect(WailsBridge.getCommitFileDiff).toHaveBeenCalledWith(
      "/beta",
      alpha.hash,
      "README",
    );
  });

  it("opens selection immediately and exposes detail failures in the inspector", async () => {
    const store = createRoot(createHistoryStore);
    vi.mocked(WailsBridge.getCommitDetails).mockRejectedValue(
      new Error("Commit unavailable"),
    );
    const request = store.selectCommit("/alpha", alpha.hash);
    expect(store.selectedCommit()?.repoPath).toBe("/alpha");
    await request;
    expect(store.commitDetailError?.()).toBe("Commit unavailable");
    store.clearSelectedCommit?.();
    expect(store.selectedCommit()).toBeNull();
  });

  it("reloads a visible timeline after a selected repository changes", async () => {
    const store = createRoot(createHistoryStore);
    const updated = { ...beta, subject: "New commit from beta" };
    vi.mocked(WailsBridge.getMultiRepoHistory)
      .mockResolvedValueOnce({ commits: [alpha, beta], errors: [] })
      .mockResolvedValueOnce({ commits: [updated, alpha], errors: [] });
    await store.loadHistoryForSelection(["/alpha", "/beta"]);
    const refresh = store.refreshHistoryForRepo?.("/beta");
    expect(store.timelineCommits()).toEqual([alpha, beta]);
    await refresh;
    expect(store.timelineCommits()).toEqual([updated, alpha]);
  });
});
