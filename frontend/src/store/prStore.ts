import { batch, createMemo, createRoot, createSignal } from "solid-js";
import { createPrListState } from "./prListState";
import { githubBridge } from "../services/githubBridge";
import type {
  InlineCommentDraft,
  MergeMethod,
  PullRequestDetail,
  ReviewEvent,
} from "../types/github";

export function createPrStore() {
  const list = createPrListState();
  const [activePR, setActivePR] = createSignal<PullRequestDetail | null>(null);
  const [activePRDiff, setActivePRDiff] = createSignal("");
  const viewedMutations = new Set<string>();
  const threadMutations = new Set<string>();
  const draftMutations = new Map<string, Promise<void>>();
  let detailRequest = 0;

  const viewedProgress = createMemo(() => {
    const files = activePR()?.files ?? [];
    return {
      viewed: files.filter((file) => file.viewerViewedState === "VIEWED")
        .length,
      total: files.length,
    };
  });
  const pendingCommentsCount = createMemo(
    () => activePR()?.pendingReview?.comments.length ?? 0,
  );

  async function openPR(repoPath: string, number: number) {
    const request = ++detailRequest;
    try {
      const [detail, diff] = await Promise.all([
        githubBridge.getPullRequestDetail(repoPath, number),
        githubBridge.getPullRequestDiff(repoPath, number),
      ]);
      if (request !== detailRequest) return undefined;
      batch(() => {
        setActivePR(detail);
        setActivePRDiff(diff);
      });
      return detail;
    } catch (error) {
      if (request === detailRequest) throw error;
      return undefined;
    }
  }

  function updateActivePR(
    nodeId: string,
    update: (pr: PullRequestDetail) => PullRequestDetail,
  ) {
    setActivePR((current) =>
      current?.nodeId === nodeId ? update(current) : current,
    );
  }

  async function toggleFileViewed(path: string) {
    const pr = activePR();
    const previous = pr?.files.find(
      (file) => file.path === path,
    )?.viewerViewedState;
    if (!pr || previous === undefined) return;
    const key = JSON.stringify([pr.nodeId, path]);
    if (viewedMutations.has(key)) return;
    viewedMutations.add(key);
    const viewed = previous !== "VIEWED";
    const setViewedState = (viewerViewedState: string) =>
      updateActivePR(pr.nodeId, (current) => ({
        ...current,
        files: current.files.map((file) =>
          file.path === path ? { ...file, viewerViewedState } : file,
        ),
      }));

    setViewedState(viewed ? "VIEWED" : "UNVIEWED");
    try {
      await githubBridge.setFileViewed(pr.nodeId, path, viewed);
      setViewedState(viewed ? "VIEWED" : "UNVIEWED");
    } catch (error) {
      setViewedState(previous);
      throw error;
    } finally {
      viewedMutations.delete(key);
    }
  }

  async function withActiveDraft(
    action: (pr: PullRequestDetail) => Promise<void>,
  ) {
    const pr = activePR();
    if (!pr) return;
    const run = () => {
      const current = activePR();
      if (current?.nodeId !== pr.nodeId)
        throw new Error("The active pull request changed.");
      return action(current);
    };
    const previous = draftMutations.get(pr.nodeId);
    const mutation = previous ? previous.catch(() => {}).then(run) : run();
    draftMutations.set(pr.nodeId, mutation);
    try {
      await mutation;
    } finally {
      if (draftMutations.get(pr.nodeId) === mutation)
        draftMutations.delete(pr.nodeId);
    }
  }

  function addInlineComment(input: InlineCommentDraft) {
    return withActiveDraft(async (pr) => {
      if (!input.body.trim())
        throw new Error("Enter a comment before posting.");
      let pendingReview = input.publishImmediately
        ? undefined
        : pr.pendingReview;
      if (!input.publishImmediately && !pendingReview) {
        const nodeId = await githubBridge.startPendingReview(pr.nodeId);
        pendingReview = { nodeId, body: "", comments: [] };
        updateActivePR(pr.nodeId, (current) => ({ ...current, pendingReview }));
      }

      const target =
        "threadNodeId" in input
          ? { threadNodeId: input.threadNodeId, path: "", line: 0, side: "" }
          : {
              threadNodeId: "",
              path: input.path,
              line: input.line,
              side: input.side,
            };
      const comment = await githubBridge.addInlineReviewComment({
        ...target,
        prNodeId: pr.nodeId,
        pendingReviewId: pendingReview?.nodeId ?? "",
        body: input.body,
      });
      if (pendingReview) {
        const draft = {
          ...pendingReview,
          comments: [...pendingReview.comments, comment],
        };
        updateActivePR(pr.nodeId, (current) => ({
          ...current,
          pendingReview: draft,
        }));
      } else if (target.threadNodeId) {
        updateActivePR(pr.nodeId, (current) => ({
          ...current,
          reviewThreads: current.reviewThreads.map((thread) =>
            thread.nodeId === target.threadNodeId
              ? { ...thread, comments: [...thread.comments, comment] }
              : thread,
          ),
        }));
      }
    });
  }

  function deletePendingComment(id: string) {
    return withActiveDraft(async (pr) => {
      const review = pr.pendingReview;
      if (!review?.comments.some((comment) => comment.nodeId === id)) return;
      await githubBridge.deletePendingComment(id);
      const comments = review.comments.filter(
        (comment) => comment.nodeId !== id,
      );
      updateActivePR(pr.nodeId, (current) => ({
        ...current,
        pendingReview: { ...review, comments },
      }));
    });
  }

  function submitReview(event: ReviewEvent, body: string) {
    return withActiveDraft(async (pr) => {
      await githubBridge.submitReview(
        pr.nodeId,
        pr.pendingReview?.nodeId ?? "",
        event,
        body,
      );
      updateActivePR(pr.nodeId, (current) => ({
        ...current,
        pendingReview: undefined,
      }));
    });
  }

  async function toggleThreadResolved(threadId: string) {
    const pr = activePR();
    const thread = pr?.reviewThreads.find(
      (candidate) => candidate.nodeId === threadId,
    );
    if (!pr || !thread || threadMutations.has(threadId)) return;

    threadMutations.add(threadId);
    try {
      const isResolved = !thread.isResolved;
      await githubBridge.setReviewThreadResolved(threadId, isResolved);
      updateActivePR(pr.nodeId, (current) => ({
        ...current,
        reviewThreads: current.reviewThreads.map((candidate) =>
          candidate.nodeId === threadId
            ? { ...candidate, isResolved }
            : candidate,
        ),
      }));
    } finally {
      threadMutations.delete(threadId);
    }
  }

  async function checkoutActivePR() {
    const pr = activePR();
    if (pr) await githubBridge.checkoutPRLocally(pr.repoPath, pr.number);
  }

  async function mergeActivePR(method: MergeMethod, deleteBranch: boolean) {
    const pr = activePR();
    if (!pr) return;
    await githubBridge.mergePR(pr.repoPath, pr.number, method, deleteBranch);
    updateActivePR(pr.nodeId, (current) => ({ ...current, state: "MERGED" }));
    await list.refreshAfterMerge(pr);
  }

  const { refreshAfterMerge: _refreshAfterMerge, ...listState } = list;
  return {
    ...listState,
    activePR,
    activePRDiff,
    openPR,
    viewedProgress,
    pendingCommentsCount,
    toggleFileViewed,
    addInlineComment,
    deletePendingComment,
    submitReview,
    toggleThreadResolved,
    checkoutActivePR,
    mergeActivePR,
  };
}

export const prStore = createRoot(createPrStore);
