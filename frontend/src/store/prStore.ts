import { batch, createMemo, createRoot, createSignal } from "solid-js";
import { createPrListState } from "./prListState";
import { githubBridge } from "../services/githubBridge";
import type {
  InlineCommentDraft,
  MergeMethod,
  PullRequestDetail,
  PRReviewThread,
  ReviewEvent,
} from "../types/github";

export function createPrStore() {
  const list = createPrListState();
  const [activePR, setActivePR] = createSignal<PullRequestDetail | null>(null);
  const [activePRDiff, setActivePRDiff] = createSignal("");
  const [activePRDiffError, setActivePRDiffError] = createSignal<string | null>(
    null,
  );
  const [refreshFailure, setRefreshFailure] = createSignal<string | null>(null);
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
      const detailPromise = githubBridge.getPullRequestDetail(repoPath, number);
      const diffPromise = githubBridge
        .getPullRequestDiff(repoPath, number)
        .then((diff) => ({ diff, error: null as string | null }))
        .catch((err: unknown) => ({
          diff: "",
          error: err instanceof Error ? err.message : String(err),
        }));
      const [detail, diffResult] = await Promise.all([
        detailPromise,
        diffPromise,
      ]);
      if (request !== detailRequest) return undefined;
      batch(() => {
        setRefreshFailure(null);
        setActivePR(detail);
        setActivePRDiff(diffResult.diff);
        setActivePRDiffError(diffResult.error);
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

  async function refreshDetail(
    pr: PullRequestDetail,
    apply: (
      current: PullRequestDetail,
      fresh: PullRequestDetail,
    ) => PullRequestDetail,
  ) {
    try {
      const fresh = await githubBridge.getPullRequestDetail(
        pr.repoPath,
        pr.number,
      );
      if (fresh.nodeId === pr.nodeId && activePR()?.nodeId === pr.nodeId) {
        batch(() => {
          updateActivePR(pr.nodeId, (current) => apply(current, fresh));
          setRefreshFailure(null);
        });
      }
    } catch {
      if (activePR()?.nodeId === pr.nodeId) setRefreshFailure(pr.nodeId);
    }
  }

  function refreshReview(pr: PullRequestDetail) {
    const before = new Map(
      pr.reviewThreads.map((thread) => [thread.nodeId, thread.isResolved]),
    );
    return refreshDetail(pr, (current, fresh) => {
      const localThreads = new Map(
        current.reviewThreads.map((thread) => [thread.nodeId, thread]),
      );
      const draftIds = new Set(
        current.pendingReview?.comments.map((comment) => comment.nodeId),
      );
      const freshIds = new Set(
        fresh.reviewThreads.flatMap((thread) =>
          thread.comments.map((comment) => comment.nodeId),
        ),
      );
      const localDrafts = (thread: PRReviewThread) =>
        thread.comments.filter(
          (comment) =>
            draftIds.has(comment.nodeId) && !freshIds.has(comment.nodeId),
        );
      const threads = fresh.reviewThreads.map((thread) => {
        const local = localThreads.get(thread.nodeId);
        localThreads.delete(thread.nodeId);
        if (!local) return thread;
        return {
          ...thread,
          isResolved:
            local.isResolved !== before.get(thread.nodeId)
              ? local.isResolved
              : thread.isResolved,
          comments: [...thread.comments, ...localDrafts(local)],
        };
      });
      for (const thread of localThreads.values()) {
        const comments = localDrafts(thread);
        if (comments.length) threads.push({ ...thread, comments });
      }
      return {
        ...current,
        reviewDecision: fresh.reviewDecision,
        reviewers: fresh.reviewers,
        reviewThreads: threads,
        conversation: fresh.conversation,
      };
    });
  }

  async function addGeneralComment(body: string) {
    const pr = activePR();
    if (!pr) return;
    await githubBridge.addIssueComment(pr.repoPath, pr.number, body);
    await refreshDetail(pr, (current, fresh) => ({
      ...current,
      conversation: fresh.conversation,
    }));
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
          reviewThreads: target.threadNodeId
            ? current.reviewThreads.map((thread) =>
                thread.nodeId === target.threadNodeId
                  ? { ...thread, comments: [...thread.comments, comment] }
                  : thread,
              )
            : [
                ...current.reviewThreads,
                {
                  nodeId: `pending:${comment.nodeId}`,
                  path: target.path,
                  line: target.line,
                  diffSide: target.side,
                  startDiffSide: "",
                  isResolved: false,
                  isOutdated: false,
                  comments: [comment],
                },
              ],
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
      } else {
        await refreshReview(pr);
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
        reviewThreads: current.reviewThreads.flatMap((thread) => {
          if (!thread.comments.some((comment) => comment.nodeId === id))
            return [thread];
          const remaining = thread.comments.filter(
            (comment) => comment.nodeId !== id,
          );
          return remaining.length ? [{ ...thread, comments: remaining }] : [];
        }),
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
      const draftIds = new Set(
        pr.pendingReview?.comments.map((comment) => comment.nodeId),
      );
      updateActivePR(pr.nodeId, (current) => ({
        ...current,
        pendingReview: undefined,
        reviewThreads: current.reviewThreads.flatMap((thread) => {
          const comments = thread.comments.filter(
            (comment) => !draftIds.has(comment.nodeId),
          );
          return comments.length ? [{ ...thread, comments }] : [];
        }),
      }));
      await refreshReview(pr);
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
    activePRDiffError,
    openPR,
    viewedProgress,
    pendingCommentsCount,
    refreshFailed: () =>
      Boolean(activePR() && refreshFailure() === activePR()?.nodeId),
    addGeneralComment,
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
