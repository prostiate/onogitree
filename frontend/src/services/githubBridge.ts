import * as App from "../../wailsjs/go/main/App";
import type { github } from "../../wailsjs/go/models";
import type {
  GHAuthStatus,
  MergeMethod,
  PRComment,
  PullRequestDetail,
  PullRequestListResult,
  ReviewEvent,
} from "../types/github";

export const githubBridge = {
  checkGHAuth(): Promise<GHAuthStatus> {
    return App.CheckGHAuth();
  },
  async listOpenPRs(repoPaths: string[]): Promise<PullRequestListResult> {
    const result = await App.ListPullRequestsAcrossRepos(repoPaths, "open");
    return { prs: result.prs ?? [], repoErrors: result.repoErrors ?? [] };
  },
  async getPullRequestDetail(
    repoPath: string,
    number: number,
  ): Promise<PullRequestDetail> {
    const detail = await App.GetPullRequestDetail(repoPath, number);
    const pending = detail.pendingReview;
    return {
      ...detail,
      labels: detail.labels ?? [],
      reviewers: detail.reviewers ?? [],
      conversation: detail.conversation ?? [],
      checks: detail.checks ?? [],
      files: detail.files ?? [],
      reviewThreads: (detail.reviewThreads ?? []).map((thread) => ({
        ...thread,
        comments: thread.comments ?? [],
      })),
      pendingReview: pending && {
        ...pending,
        comments: pending.comments ?? [],
      },
    };
  },
  getPullRequestDiff: App.GetPullRequestDiff,
  setFileViewed: App.SetFileViewed,
  addIssueComment: App.AddIssueComment,
  startPendingReview: App.StartPendingReview,
  addInlineReviewComment(input: github.InlineCommentInput): Promise<PRComment> {
    return App.AddInlineReviewComment(input);
  },
  deletePendingComment: App.DeletePendingComment,
  submitReview(
    prNodeId: string,
    pendingReviewId: string,
    event: ReviewEvent,
    body: string,
  ): Promise<void> {
    return App.SubmitReview(prNodeId, pendingReviewId, event, body);
  },
  setReviewThreadResolved: App.SetReviewThreadResolved,
  checkoutPRLocally: App.CheckoutPRLocally,
  mergePR(
    repoPath: string,
    number: number,
    method: MergeMethod,
    deleteBranch: boolean,
  ): Promise<void> {
    return App.MergePR(repoPath, number, method, deleteBranch);
  },
};
