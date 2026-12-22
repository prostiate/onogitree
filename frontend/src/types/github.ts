import type { github } from "../../wailsjs/go/models";

export type GHAuthStatus = github.GHAuthStatus;
export type PullRequestSummary = github.PullRequestSummary;
export type RepoPRError = github.RepoPRError;
export type PRComment = github.PRComment;
export type PRFile = github.PRFile;
export type PRLabel = github.PRLabel;
export type PRReviewerStatus = github.PRReviewerStatus;
export type PRCommit = github.PRCommit;

export type PRReviewThread = Omit<github.PRReviewThread, "convertValues">;
export type PRPendingReview = Omit<github.PRPendingReview, "convertValues">;
export type PullRequestDetail = Omit<
  github.PullRequestDetail,
  "convertValues" | "reviewThreads" | "pendingReview"
> & {
  reviewThreads: PRReviewThread[];
  pendingReview?: PRPendingReview;
};

export type PRStateFilter = "open" | "closed" | "merged" | "all";
export type PRFilter = "all" | "review_requested" | "mine" | "drafts";
export type ReviewEvent = "APPROVE" | "REQUEST_CHANGES" | "COMMENT";
export type MergeMethod = "merge" | "squash" | "rebase";

export interface PullRequestListResult {
  prs: PullRequestSummary[];
  repoErrors: RepoPRError[];
}

export type InlineCommentDraft = {
  body: string;
  publishImmediately?: boolean;
} & (
  | { path: string; line: number; side: "LEFT" | "RIGHT" }
  | { threadNodeId: string }
);
