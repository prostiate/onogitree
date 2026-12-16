import * as App from "../../wailsjs/go/main/App";
import type {
  BranchAuditResult,
  CommitFileChange,
  WorktreeInfo,
} from "../types/git";

export type ResetMode = "soft" | "mixed" | "hard";

export const RepoActionsBridge = {
  async compareCommitsDiff(
    repoPath: string,
    baseHash: string,
    targetHash: string,
  ): Promise<string> {
    return (await App.CompareCommitsDiff(repoPath, baseHash, targetHash)) ?? "";
  },

  async compareCommitsFiles(
    repoPath: string,
    baseHash: string,
    targetHash: string,
  ): Promise<CommitFileChange[]> {
    const files = await App.CompareCommitsFiles(repoPath, baseHash, targetHash);
    return (files ?? []).map((f) => ({
      path: f.path,
      status: f.status as CommitFileChange["status"],
      additions: f.additions,
      deletions: f.deletions,
    }));
  },

  async checkoutCommit(repoPath: string, commitHash: string): Promise<void> {
    await App.CheckoutCommit(repoPath, commitHash);
  },

  async cherryPickCommit(repoPath: string, commitHash: string): Promise<void> {
    await App.CherryPickCommit(repoPath, commitHash);
  },

  async revertCommit(repoPath: string, commitHash: string): Promise<void> {
    await App.RevertCommit(repoPath, commitHash);
  },

  async resetToCommit(
    repoPath: string,
    commitHash: string,
    mode: ResetMode,
  ): Promise<void> {
    await App.ResetToCommit(repoPath, commitHash, mode);
  },

  async auditBranches(repoPath: string): Promise<BranchAuditResult> {
    const res = await App.AuditBranches(repoPath);
    return {
      repoPath: res?.repoPath ?? repoPath,
      mainTarget: res?.mainTarget || undefined,
      stagingTarget: res?.stagingTarget || undefined,
      branches: res?.branches ?? [],
    };
  },

  async deleteBranch(
    repoPath: string,
    branchName: string,
    force = false,
  ): Promise<void> {
    await App.DeleteBranch(repoPath, branchName, force);
  },

  async pull(repoPath: string): Promise<void> {
    await App.PullRepository(repoPath);
  },

  async pullRebase(repoPath: string): Promise<void> {
    await App.PullRepositoryRebase(repoPath);
  },

  async pushForce(repoPath: string): Promise<void> {
    await App.PushRepositoryForce(repoPath);
  },

  async publishBranch(repoPath: string): Promise<void> {
    await App.PublishBranch(repoPath);
  },

  async sync(repoPath: string): Promise<void> {
    await App.SyncRepository(repoPath);
  },

  async syncRebase(repoPath: string): Promise<void> {
    await App.SyncRepositoryRebase(repoPath);
  },

  async fetch(repoPath: string): Promise<void> {
    await App.FetchRepository(repoPath);
  },

  async fetchPrune(repoPath: string): Promise<void> {
    await App.FetchRepositoryPrune(repoPath);
  },

  async fetchAll(repoPath: string): Promise<void> {
    await App.FetchRepositoryAll(repoPath);
  },

  async stash(repoPath: string): Promise<void> {
    await App.StashRepository(repoPath);
  },

  async stashIncludeUntracked(repoPath: string): Promise<void> {
    await App.StashRepositoryIncludeUntracked(repoPath);
  },

  async stashStaged(repoPath: string): Promise<void> {
    await App.StashRepositoryStaged(repoPath);
  },

  async stashApplyLatest(repoPath: string): Promise<void> {
    await App.StashApplyLatest(repoPath);
  },

  async stashPopLatest(repoPath: string): Promise<void> {
    await App.StashPopLatest(repoPath);
  },

  async stashDropAll(repoPath: string): Promise<void> {
    await App.StashDropAll(repoPath);
  },

  async discardAllChanges(repoPath: string): Promise<void> {
    await App.DiscardAllChanges(repoPath);
  },

  async undoLastCommit(repoPath: string): Promise<void> {
    await App.UndoLastCommit(repoPath);
  },

  async abortRebase(repoPath: string): Promise<void> {
    await App.AbortRebase(repoPath);
  },

  async pushTags(repoPath: string): Promise<void> {
    await App.PushTags(repoPath);
  },

  async listWorktrees(repoPath: string): Promise<WorktreeInfo[]> {
    const list = await App.ListWorktrees(repoPath);
    return list ?? [];
  },
};
