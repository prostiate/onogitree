import * as App from "../../wailsjs/go/main/App";

export const WorktreeBridge = {
  createWorktree(
    repoPath: string,
    targetPath: string,
    branch: string,
    baseRef: string,
    createBranch: boolean,
  ): Promise<void> {
    return App.CreateWorktree(
      repoPath,
      targetPath,
      branch,
      baseRef,
      createBranch,
    );
  },

  removeWorktree(
    repoPath: string,
    worktreePath: string,
    force: boolean,
  ): Promise<void> {
    return App.RemoveWorktree(repoPath, worktreePath, force);
  },

  pruneWorktrees(repoPath: string): Promise<void> {
    return App.PruneWorktrees(repoPath);
  },
};
