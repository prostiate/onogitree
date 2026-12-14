import { batch, createMemo, createSignal } from "solid-js";
import { githubBridge } from "../services/githubBridge";
import type {
  GHAuthStatus,
  PRFilter,
  PullRequestSummary,
  RepoPRError,
} from "../types/github";

type ListState = "idle" | "loading" | "auth-required" | "ready" | "error";

export function createPrListState() {
  const [authStatus, setAuthStatus] = createSignal<GHAuthStatus | null>(null);
  const [prs, setPRs] = createSignal<PullRequestSummary[]>([]);
  const [prFilter, setPrFilter] = createSignal<PRFilter>("all");
  const [listState, setListState] = createSignal<ListState>("idle");
  const [listError, setListError] = createSignal<string | null>(null);
  const [repoErrors, setRepoErrors] = createSignal<RepoPRError[]>([]);
  let authRequest: Promise<GHAuthStatus> | undefined;
  let repoPaths: string[] = [];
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

  async function loadPRs(paths: readonly string[]) {
    const nextPaths = [...new Set(paths)];
    const sameScope =
      repoPaths.length === nextPaths.length &&
      repoPaths.every((path, index) => path === nextPaths[index]);
    const request = ++listRequest;
    repoPaths = nextPaths;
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
        ? await githubBridge.listOpenPRs(nextPaths)
        : { prs: [], repoErrors: [] };
      if (request !== listRequest || !authStatus()?.authenticated) return;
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

  async function refreshAfterMerge(merged: PullRequestSummary) {
    setPRs((list) =>
      list.filter(
        (entry) =>
          entry.number !== merged.number ||
          entry.owner !== merged.owner ||
          entry.repo !== merged.repo,
      ),
    );
    await loadPRs(repoPaths);
  }

  return {
    authStatus,
    checkGHAuth,
    prs,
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
