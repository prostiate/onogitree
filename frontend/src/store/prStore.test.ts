import { createRoot } from "solid-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as App from "../../wailsjs/go/main/App";
import { createPrStore } from "./prStore";

vi.mock("../../wailsjs/go/main/App");

const repoPath = "/workspace/tree";
const summary = {
  repoPath,
  owner: "octo",
  repo: "tree",
  number: 1,
  title: "Fix the tree view",
  url: "https://github.com/octo/tree/pull/1",
  author: "contributor",
  state: "OPEN",
  isDraft: false,
  reviewDecision: "REVIEW_REQUIRED",
  checkStatus: "SUCCESS",
  createdAt: "2026-12-14T08:00:00Z",
  updatedAt: "2026-12-14T10:00:00Z",
};
const comment = {
  nodeId: "comment",
  author: "viewer",
  body: "Please add a test.",
  url: "",
  createdAt: "",
};
const detail: Awaited<ReturnType<typeof App.GetPullRequestDetail>> = {
  ...summary,
  nodeId: "pr-1",
  body: "",
  baseRefName: "main",
  headRefName: "fix/tree",
  mergeable: "MERGEABLE",
  checks: [],
  labels: [],
  reviewers: [],
  conversation: [],
  files: [
    {
      path: "tree.ts",
      additions: 2,
      deletions: 1,
      changeType: "MODIFIED",
      viewerViewedState: "DISMISSED",
    },
  ],
  reviewThreads: [],
  pendingReview: {
    nodeId: "pending",
    body: "",
    comments: [comment],
    convertValues: vi.fn(),
  },
  convertValues: vi.fn(),
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(App.CheckGHAuth).mockResolvedValue({
    installed: true,
    authenticated: true,
    username: "viewer",
  });
  vi.mocked(App.ListPullRequestsAcrossRepos).mockResolvedValue({
    prs: [
      summary,
      { ...summary, number: 2, author: "Viewer", reviewDecision: "APPROVED" },
      { ...summary, number: 3, isDraft: true, reviewDecision: "" },
    ],
    repoErrors: [],
    convertValues: vi.fn(),
  });
  vi.mocked(App.GetPullRequestDetail).mockResolvedValue(detail);
  vi.mocked(App.GetPullRequestDiff).mockResolvedValue(
    "diff --git a/tree.ts b/tree.ts",
  );
});

describe("createPrStore", () => {
  it("filters all open PRs, review requests, the viewer's PRs, and drafts", async () => {
    const store = createRoot(createPrStore);
    await store.loadPRs([repoPath]);
    expect(App.ListPullRequestsAcrossRepos).toHaveBeenCalledWith(
      [repoPath],
      "open",
    );
    const numbers = () => store.filteredPRs().map((pr) => pr.number);

    expect(numbers()).toEqual([1, 2, 3]);
    store.setPrFilter("review_requested");
    expect(numbers()).toEqual([1]);
    store.setPrFilter("mine");
    expect(numbers()).toEqual([2]);
    store.setPrFilter("drafts");
    expect(numbers()).toEqual([3]);
  });

  it("clears a failed refresh after a later comment refresh succeeds", async () => {
    const store = createRoot(createPrStore);
    await store.openPR(repoPath, 1);
    vi.mocked(App.GetPullRequestDetail).mockRejectedValueOnce(
      new Error("Network unavailable"),
    );

    await store.addGeneralComment("First comment");
    expect(store.refreshFailed()).toBe(true);

    await store.addGeneralComment("Second comment");
    expect(store.refreshFailed()).toBe(false);
  });

  it("marks a file viewed optimistically and restores the original state on IPC failure", async () => {
    const store = createRoot(createPrStore);
    await store.openPR(repoPath, 1);
    let reject = (_error: Error) => {};
    vi.mocked(App.SetFileViewed).mockReturnValueOnce(
      new Promise<void>((_resolve, rejectRequest) => {
        reject = rejectRequest;
      }),
    );

    const mutation = store.toggleFileViewed("tree.ts");
    expect(store.activePR()?.files[0]?.viewerViewedState).toBe("VIEWED");
    expect(store.viewedProgress()).toEqual({ viewed: 1, total: 1 });
    expect(App.SetFileViewed).toHaveBeenCalledWith("pr-1", "tree.ts", true);
    reject(new Error("Network unavailable"));
    await expect(mutation).rejects.toThrow("Network unavailable");
    expect(store.activePR()?.files[0]?.viewerViewedState).toBe("DISMISSED");
    expect(store.viewedProgress()).toEqual({ viewed: 0, total: 1 });

    await store.toggleFileViewed("tree.ts");
    expect(store.viewedProgress()).toEqual({ viewed: 1, total: 1 });
  });

  it("counts active draft comments and clears the count after submitting a review", async () => {
    const store = createRoot(createPrStore);
    await store.openPR(repoPath, 1);
    expect(store.pendingCommentsCount()).toBe(1);
    vi.mocked(App.AddInlineReviewComment).mockResolvedValue({
      ...comment,
      nodeId: "second",
    });
    await store.addInlineComment({
      path: "tree.ts",
      line: 2,
      side: "RIGHT",
      body: "Looks good.",
    });
    expect(store.pendingCommentsCount()).toBe(2);
    await store.deletePendingComment("comment");
    expect(store.pendingCommentsCount()).toBe(1);

    vi.mocked(App.GetPullRequestDetail).mockResolvedValueOnce({
      ...detail,
      reviewDecision: "APPROVED",
      pendingReview: undefined,
      convertValues: vi.fn(),
    });
    await store.submitReview("APPROVE", "Please follow up.");
    expect(App.SubmitReview).toHaveBeenCalledWith(
      "pr-1",
      "pending",
      "APPROVE",
      "Please follow up.",
    );
    expect(store.pendingCommentsCount()).toBe(0);
    expect(store.activePR()?.reviewDecision).toBe("APPROVED");
  });

  it("refreshes threads after publishing an inline comment outside a pending review", async () => {
    const store = createRoot(createPrStore);
    await store.openPR(repoPath, 1);
    vi.mocked(App.AddInlineReviewComment).mockResolvedValue(comment);
    vi.mocked(App.GetPullRequestDetail).mockResolvedValueOnce({
      ...detail,
      convertValues: vi.fn(),
      reviewThreads: [
        {
          nodeId: "published",
          path: "tree.ts",
          line: 2,
          diffSide: "RIGHT",
          startDiffSide: "",
          isResolved: false,
          isOutdated: false,
          comments: [comment],
          convertValues: vi.fn(),
        },
      ],
    });
    await store.addInlineComment({
      path: "tree.ts",
      line: 2,
      side: "RIGHT",
      body: comment.body,
      publishImmediately: true,
    });
    expect(store.activePR()?.reviewThreads[0]?.nodeId).toBe("published");
    expect(store.pendingCommentsCount()).toBe(1);
  });

  it("shows auth-required state without listing PRs when gh is unauthenticated", async () => {
    vi.mocked(App.CheckGHAuth).mockResolvedValue({
      installed: true,
      authenticated: false,
      username: "",
    });
    const store = createRoot(createPrStore);
    await store.checkGHAuth();
    await expect(store.loadPRs([repoPath])).resolves.toBeUndefined();
    expect(store.authStatus()?.authenticated).toBe(false);
    expect(store.listState()).toBe("auth-required");
    expect(store.prs()).toEqual([]);
    expect(store.listError()).toBeNull();
    expect(App.ListPullRequestsAcrossRepos).not.toHaveBeenCalled();
  });

  it("keeps the latest PR selection when an older detail request completes later", async () => {
    const store = createRoot(createPrStore);
    let resolveFirst = (_value: typeof detail) => {};
    vi.mocked(App.GetPullRequestDetail)
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveFirst = resolve;
        }),
      )
      .mockResolvedValueOnce({
        ...detail,
        number: 2,
        nodeId: "pr-2",
        convertValues: vi.fn(),
      });
    vi.mocked(App.GetPullRequestDiff)
      .mockResolvedValueOnce("first")
      .mockResolvedValueOnce("second");

    const first = store.openPR(repoPath, 1);
    await store.openPR(repoPath, 2);
    resolveFirst(detail);
    await first;
    expect(store.activePR()?.number).toBe(2);
    expect(store.activePRDiff()).toBe("second");
  });
});
