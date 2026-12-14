import { WailsBridge } from "../services/wailsBridge";

export function createRepoDiffCache() {
  const workingTreeDiffCache = new Map<string, string>();
  const commitDiffCache = new Map<string, string>();

  return {
    async getDiff(
      repoPath: string,
      filePath: string,
      staged: boolean,
      commitHash?: string,
    ): Promise<string> {
      if (commitHash) {
        const cacheKey = `${repoPath}::${commitHash}::${filePath}`;
        const cachedDiff = commitDiffCache.get(cacheKey);
        if (cachedDiff !== undefined) return cachedDiff;

        const diff = await WailsBridge.getCommitFileDiff(
          repoPath,
          commitHash,
          filePath,
        );
        commitDiffCache.set(cacheKey, diff);
        return diff;
      }

      const cacheKey = `${repoPath}::${staged ? "staged" : "unstaged"}::${filePath}`;
      const cachedDiff = workingTreeDiffCache.get(cacheKey);
      if (cachedDiff !== undefined) return cachedDiff;

      const diff = await WailsBridge.getFileDiff(repoPath, filePath, staged);
      workingTreeDiffCache.set(cacheKey, diff);
      return diff;
    },

    invalidateDiffCache(all = false) {
      workingTreeDiffCache.clear();
      if (all) {
        commitDiffCache.clear();
      }
    },
  };
}
