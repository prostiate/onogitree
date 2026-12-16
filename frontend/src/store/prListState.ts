import { batch, createMemo, createSignal } from "solid-js";
import { githubBridge } from "../services/githubBridge";
import type {
  GHAuthStatus,
  PRFilter,
  PRStateFilter,
  PullRequestListResult,
  PullRequestSummary,
  RepoPRError,
} from "../types/github";

type ListState = "idle" | "loading" | "auth-required" | "ready" | "error";

const PR_CACHE_TTL_MS = 90_000;

interface CachedPRList {
  result: PullRequestListResult;
  fetchedAt: number;
}

function cacheKey(paths: readonly string[], state: PRStateFilter): string {
  return `${state}::${[...paths].sort().join("\0")}`;
}

export function createPrListState() {
  const [authStatus, setAuthStatus] = createSignal<GHAuthStatus | null>(null);
  const [prs, setPRs] = createSignal<PullRequestSummary[]>([]);
  const [prState, setPrStateSignal] = createSignal<PRStateFilter>("open");
  const [prFilter, setPrFilter] = createSignal<PRFilter>("all");
  const [listState, setListState] = createSignal<ListState>("idle");
  const [listError, setListError] = createSignal<string | null>(null);
  const [repoErrors, setRepoErrors] = createSignal<RepoPRError[]>([]);
  const stateCache = new Map<string, CachedPRList>();
  let authRequest: Promise<GHAuthStatus> | undefined;
  let repoPaths: string[] = [];
  let loadedState: PRStateFilter = "open";
  let listRequest = 0;

  const filteredPRs = createMemo(() => {
    const username = authStatus()?.username.toLowerCase();
    switch (prFilter()) {
      case "review_requested":
        return prs().filter(
          (pr) => !pr.isDraft && pr.reviewDecision === "REVIEW_REQUIRED",
        );
      case "mine":
        return prs().filter(
          (pr) => username && pr.author.toLowerCase() === username,
        );
      case "drafts":
        return prs().filter((pr) => pr.isDraft);
      default:
        return prs();
    }
  });

  function checkGHAuth() {
    authRequest ??= githubBridge
      .checkGHAuth()
      .then((status) => {
        batch(() => {
          setAuthStatus(status);
          if (!status.authenticated) {
            stateCache.clear();
            setPRs([]);
            setRepoErrors([]);
            setListError(null);
            setListState("auth-required");
          }
        });
        return status;
      })
      .finally(() => {
        authRequest = undefined;
      });
    return authRequest;
  }

  async function loadPRs(
    paths: readonly string[],
    stateOverride?: PRStateFilter,
    force = false,
  ) {
    const state = stateOverride ?? prState();
    const nextPaths = [...new Set(paths)];
    const key = cacheKey(nextPaths, state);
    const cached = !force ? stateCache.get(key) : undefined;
    if (cached && Date.now() - cached.fetchedAt < PR_CACHE_TTL_MS) {
      repoPaths = nextPaths;
      loadedState = state;
      ++listRequest;
      batch(() => {
        setPRs(cached.result.prs);
        setRepoErrors(cached.result.repoErrors);
        setListError(null);
        setListState("ready");
      });
      return;
    }

    const sameScope =
      loadedState === state &&
      repoPaths.length === nextPaths.length &&
      repoPaths.every((path, index) => path === nextPaths[index]);
    const request = ++listRequest;
    repoPaths = nextPaths;
    loadedState = state;
    batch(() => {
      if (!sameScope) setPRs([]);
      setRepoErrors([]);
      setListError(null);
      setListState("loading");
    });
    try {
      const status = await checkGHAuth();
      if (request !== listRequest || !status.authenticated) return;
      const result = nextPaths.length
        ? state === "open"
          ? await githubBridge.listOpenPRs(nextPaths)
          : await githubBridge.listPRs(nextPaths, state)
        : { prs: [], repoErrors: [] };
      if (request !== listRequest || !authStatus()?.authenticated) return;
      stateCache.set(key, { result, fetchedAt: Date.now() });
      batch(() => {
        setPRs(result.prs);
        setRepoErrors(result.repoErrors);
        setListState("ready");
      });
    } catch (error) {
      if (request !== listRequest) return;
      batch(() => {
        setListError(error instanceof Error ? error.message : String(error));
        setListState("error");
      });
    }
  }

  function setPrState(next: PRStateFilter) {
    if (next === prState()) return;
    setPrStateSignal(next);
    if (repoPaths.length > 0) {
      void loadPRs(repoPaths, next);
    }
  }

  async function refreshAfterMerge(merged: PullRequestSummary) {
    stateCache.clear();
    setPRs((list) =>
      list.filter(
        (entry) =>
          entry.number !== merged.number ||
          entry.owner !== merged.owner ||
          entry.repo !== merged.repo,
      ),
    );
    await loadPRs(repoPaths, undefined, true);
  }

  return {
    authStatus,
    checkGHAuth,
    prs,
    prState,
    setPrState,
    prFilter,
    setPrFilter,
    filteredPRs,
    listState,
    listError,
    repoErrors,
    loadPRs,
    refreshAfterMerge,
  };
}
