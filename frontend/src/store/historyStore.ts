import { batch, createMemo, createRoot, createSignal } from "solid-js";
import { WailsBridge } from "../services/wailsBridge";
import type {
  CommitDetail,
  MultiRepoCommit,
  MultiRepoHistoryResult,
  RepoHistoryError,
} from "../types/git";

export type HistoryMode = "timeline" | "grouped" | "graph";
export type BranchScope = "current" | "all";
export type HistoryLimit = 25 | 50 | 100 | 250;

interface SelectedCommit {
  repoPath: string;
  hash: string;
}

export function createHistoryStore() {
  const [historyMode, setHistoryMode] = createSignal<HistoryMode>("timeline");
  const [branchScope, updateBranchScope] = createSignal<BranchScope>("current");
  const [historyLimit, updateHistoryLimit] = createSignal<HistoryLimit>(25);
  const [searchQuery, setSearchQuery] = createSignal("");
  const [repoFilter, setRepoFilter] = createSignal<string | null>(null);
  const [commits, setCommits] = createSignal<MultiRepoCommit[]>([]);
  const [repoErrors, setRepoErrors] = createSignal<RepoHistoryError[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = createSignal(false);
  const [selectedCommit, setSelectedCommit] =
    createSignal<SelectedCommit | null>(null);
  const [commitDetail, setCommitDetail] = createSignal<CommitDetail | null>(
    null,
  );
  const [commitDetailError, setCommitDetailError] = createSignal<string | null>(
    null,
  );
  const commitCache = new Map<
    string,
    Partial<Record<BranchScope, MultiRepoCommit[]>>
  >();
  const pending = new Map<
    string,
    Partial<Record<BranchScope, Promise<MultiRepoHistoryResult>>>
  >();
  let activePaths: string[] = [];
  let historyRequest = 0;

  const timelineCommits = createMemo(() => {
    const path = repoFilter();
    const query = searchQuery().trim().toLowerCase();
    return commits().filter(
      (commit) =>
        (!path || commit.repoPath === path) &&
        (!query ||
          [
            commit.subject,
            commit.hash,
            commit.shortHash,
            commit.authorName,
            commit.authorEmail,
            commit.refs,
            commit.sourceRef,
          ].some((value) => value?.toLowerCase().includes(query))),
    );
  });

  const groupedCommits = createMemo(() => {
    const groups: Record<string, MultiRepoCommit[]> = Object.create(null);
    for (const commit of timelineCommits()) {
      (groups[commit.repoPath] ??= []).push(commit);
    }
    return groups;
  });

  async function fetchHistory(
    paths: string[],
    scope: BranchScope,
  ): Promise<MultiRepoHistoryResult> {
    const limit = historyLimit();
    if (paths.length !== 1 || scope === "all") {
      return WailsBridge.getMultiRepoHistory(paths, limit, scope === "all");
    }
    const [repoPath] = paths;
    const recent = await WailsBridge.getRecentCommits(repoPath, limit);
    const repoName = repoPath.split(/[\\/]/).filter(Boolean).at(-1) ?? repoPath;
    return {
      commits: (recent ?? []).map((commit) => ({
        ...commit,
        repoPath,
        repoName,
        timestampUnix: Date.parse(commit.date) / 1000,
      })),
      errors: [],
    };
  }

  function loadSingleRepo(repoPath: string, scope: BranchScope) {
    let requests = pending.get(repoPath);
    if (!requests) {
      requests = {};
      pending.set(repoPath, requests);
    }
    if (requests[scope]) return requests[scope];

    const request = fetchHistory([repoPath], scope);
    requests[scope] = request;
    const clear = () => {
      if (pending.get(repoPath)?.[scope] !== request) return;
      delete requests[scope];
      if (!requests.current && !requests.all) pending.delete(repoPath);
    };
    void request.then((result) => {
      if (
        pending.get(repoPath)?.[scope] === request &&
        !result.errors.length &&
        result.commits.length
      ) {
        commitCache.set(repoPath, {
          ...commitCache.get(repoPath),
          [scope]: result.commits,
        });
      }
      clear();
    }, clear);
    return request;
  }

  function clearSelectedCommit() {
    batch(() => {
      setSelectedCommit(null);
      setCommitDetail(null);
      setCommitDetailError(null);
    });
  }

  async function loadHistoryForSelection(
    repoPaths: readonly string[],
    keepVisibleCommits = false,
  ) {
    const paths = [...new Set(repoPaths)];
    activePaths = paths;
    const request = ++historyRequest;
    const scope = branchScope();
    const [repoPath] = paths;
    const cached =
      paths.length === 1 ? commitCache.get(repoPath)?.[scope] : undefined;

    batch(() => {
      if (!paths.includes(repoFilter() ?? "")) setRepoFilter(null);
      if (!paths.includes(selectedCommit()?.repoPath ?? "")) {
        clearSelectedCommit();
      }
      if (!keepVisibleCommits || cached) setCommits(cached ?? []);
      setRepoErrors([]);
      setIsLoadingHistory(paths.length > 0 && !cached);
    });

    if (!paths.length || cached) return;
    try {
      const result = await (paths.length === 1
        ? loadSingleRepo(repoPath, scope)
        : fetchHistory(paths, scope));
      if (request !== historyRequest) return;
      batch(() => {
        setCommits(result.commits);
        setRepoErrors(result.errors);
      });
    } catch (err: unknown) {
      if (request !== historyRequest) return;
      const message = errorMessage(err, "Failed to load commit history");
      batch(() => {
        if (!keepVisibleCommits) setCommits([]);
        setRepoErrors(
          paths.map((p) => ({
            repoPath: p,
            repoName: p.split(/[\\/]/).filter(Boolean).at(-1) ?? p,
            error: message,
          })),
        );
      });
    } finally {
      if (request === historyRequest) setIsLoadingHistory(false);
    }
  }

  async function selectCommit(repoPath: string, hash: string) {
    const selection = { repoPath, hash };
    batch(() => {
      setSelectedCommit(selection);
      setCommitDetail(null);
      setCommitDetailError(null);
    });
    try {
      const detail = await WailsBridge.getCommitDetails(repoPath, hash);
      if (selectedCommit() !== selection) return;
      if (detail) setCommitDetail(detail);
      else setCommitDetailError("Commit details are unavailable.");
    } catch (err: unknown) {
      if (selectedCommit() === selection) {
        setCommitDetailError(
          errorMessage(err, "Failed to load commit details"),
        );
      }
    }
  }

  function invalidateRepoCache(repoPath: string) {
    commitCache.delete(repoPath);
    pending.delete(repoPath);
    if (activePaths.includes(repoPath)) {
      historyRequest++;
      setIsLoadingHistory(false);
    }
  }

  return {
    historyMode,
    setHistoryMode,
    branchScope,
    historyLimit,
    setHistoryLimit(limit: HistoryLimit) {
      if (historyLimit() === limit) return;
      commitCache.clear();
      pending.clear();
      return batch(() => {
        updateHistoryLimit(limit);
        return loadHistoryForSelection(activePaths);
      });
    },
    searchQuery,
    setSearchQuery,
    repoFilter,
    setRepoFilter,
    timelineCommits,
    groupedCommits,
    selectedCommit,
    commitDetail,
    commitDetailError,
    clearSelectedCommit,
    isLoadingHistory,
    repoErrors,
    commitCache: commitCache as ReadonlyMap<
      string,
      Readonly<Partial<Record<BranchScope, readonly MultiRepoCommit[]>>>
    >,
    loadHistoryForSelection,
    setBranchScope(scope: BranchScope) {
      if (branchScope() === scope) return;
      return batch(() => {
        updateBranchScope(scope);
        return loadHistoryForSelection(activePaths);
      });
    },
    selectCommit,
    getCommitFileDiff(repoPath: string, hash: string, filePath: string) {
      return WailsBridge.getCommitFileDiff(repoPath, hash, filePath);
    },
    invalidateRepoCache,
    async refreshHistoryForRepo(repoPath: string) {
      invalidateRepoCache(repoPath);
      if (activePaths.includes(repoPath)) {
        await loadHistoryForSelection(activePaths, true);
      }
    },
  };
}

function errorMessage(err: unknown, fallback: string) {
  if (err instanceof Error) return err.message;
  return typeof err === "string" ? err : fallback;
}

export const historyStore = createRoot(createHistoryStore);
