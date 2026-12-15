import * as App from "../../wailsjs/go/main/App";

export const RepoActionsBridge = {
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
};
