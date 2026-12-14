import { Tabs } from "@kobalte/core/tabs";
import { ArrowRight, Check, CircleAlert, GitBranch } from "lucide-solid";
import {
  Show,
  createSignal,
  onCleanup,
  onMount,
  type Component,
} from "solid-js";
import { prStore } from "../../store/prStore";
import { repoStore } from "../../store/repoStore";
import type { WorkspacePrTab } from "../../store/workspaceStore";
import { RepoHistoryPill } from "../history/RepoHistoryPill";
import { PrFilesDiffView } from "./PrFilesDiffView";
import { PrMergeModal } from "./PrMergeModal";
import { PrOverviewTab } from "./PrOverviewTab";
import { PrReviewBar } from "./PrReviewBar";
import { prButton, prErrorText } from "./prControls";

const tabClass =
  "min-h-9 rounded-t border-b-2 border-transparent px-3 text-meta font-medium text-theme-muted hover:bg-theme-hover data-[selected]:border-theme-accent data-[selected]:text-theme-text";

const PrDetailView: Component<{ tab: WorkspacePrTab }> = (props) => {
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal("");
  const [checkingOut, setCheckingOut] = createSignal(false);
  const [toast, setToast] = createSignal<{
    message: string;
    failed: boolean;
  }>();
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(toastTimer));

  const detail = () => {
    const pr = prStore.activePR();
    return pr?.repoPath === props.tab.repoPath && pr.number === props.tab.number
      ? pr
      : undefined;
  };
  const progress = prStore.viewedProgress;

  async function load() {
    if (loading()) return;
    setLoading(true);
    setError("");
    try {
      await prStore.openPR(props.tab.repoPath, props.tab.number);
    } catch (cause) {
      setError(prErrorText(cause));
    } finally {
      setLoading(false);
    }
  }
  onMount(() => void load());

  async function checkout() {
    if (checkingOut()) return;
    clearTimeout(toastTimer);
    setCheckingOut(true);
    setToast(undefined);
    try {
      await prStore.checkoutActivePR();
      await repoStore.refreshRepo(props.tab.repoPath);
      setToast({ message: "Pull request checked out locally.", failed: false });
      toastTimer = setTimeout(() => setToast(undefined), 4500);
    } catch (cause) {
      setToast({ message: prErrorText(cause), failed: true });
    } finally {
      setCheckingOut(false);
    }
  }

  return (
    <Show
      when={detail()}
      fallback={
        <div class="space-y-2 p-4 text-row">
          <h1 class="text-title font-semibold">{props.tab.title}</h1>
          <Show
            when={error()}
            fallback={
              <p role="status" class="text-theme-muted">
                Loading pull request…
              </p>
            }
          >
            <p role="alert" class="text-theme-deleted">
              {error()}
            </p>
            <button type="button" class={prButton} onClick={() => void load()}>
              Retry
            </button>
          </Show>
        </div>
      }
    >
      {(pr) => (
        <section
          aria-label={`Pull request #${pr().number}`}
          class="relative flex min-h-0 flex-1 flex-col"
        >
          <header class="space-y-2 border-b border-theme-border bg-theme-surface px-3 pb-2.5 pt-3">
            <h1 class="break-words text-title font-semibold">
              {pr().title}{" "}
              <span class="font-normal text-theme-muted">#{pr().number}</span>
            </h1>
            <div class="flex flex-wrap items-center gap-2 text-meta">
              <RepoHistoryPill path={pr().repoPath} name={pr().repo} />
              <span class="rounded bg-theme-elevated px-1.5 py-0.5 font-medium capitalize">
                {pr().isDraft && pr().state === "OPEN"
                  ? "Draft"
                  : pr().state.toLowerCase()}
              </span>
              <span class="min-w-0 break-words text-theme-muted">
                {pr().author}
              </span>
              <div class="flex min-w-0 items-center gap-1.5 font-mono text-theme-muted">
                <span class="min-w-0 truncate" title={pr().headRefName}>
                  {pr().headRefName}
                </span>
                <ArrowRight class="size-3 shrink-0" aria-label="into" />
                <span class="min-w-0 truncate" title={pr().baseRefName}>
                  {pr().baseRefName}
                </span>
              </div>
            </div>
            <div class="flex flex-wrap gap-2">
              <button
                type="button"
                class={prButton}
                disabled={checkingOut()}
                onClick={() => void checkout()}
              >
                <GitBranch class="size-3.5" aria-hidden="true" />{" "}
                {checkingOut() ? "Checking out…" : "Checkout Locally"}
              </button>
              <PrMergeModal pr={pr()} />
              <PrReviewBar disabled={pr().state !== "OPEN"} />
            </div>
            <Show when={prStore.refreshFailed() || error()}>
              <div class="flex flex-wrap items-center gap-2 text-meta text-theme-modified">
                <p role="alert">
                  {error() ||
                    "Changes were saved. Refresh to see the latest review state."}
                </p>
                <button
                  type="button"
                  class={prButton}
                  disabled={loading()}
                  onClick={() => void load()}
                >
                  {loading() ? "Refreshing…" : "Refresh pull request"}
                </button>
              </div>
            </Show>
          </header>
          <Tabs defaultValue="overview" class="flex min-h-0 flex-1 flex-col">
            <Tabs.List
              aria-label="Pull request views"
              class="flex shrink-0 border-b border-theme-border bg-theme-surface px-3"
            >
              <Tabs.Trigger value="overview" class={tabClass}>
                Overview
              </Tabs.Trigger>
              <Tabs.Trigger value="files" class={tabClass}>
                Files Changed{" "}
                <span class="tabular-nums">
                  ({progress().viewed}/{progress().total} viewed)
                </span>
              </Tabs.Trigger>
            </Tabs.List>
            <Tabs.Content
              value="overview"
              class="min-h-0 flex-1 overflow-auto focus-visible:-outline-offset-2"
            >
              <PrOverviewTab pr={pr()} />
            </Tabs.Content>
            <Tabs.Content
              value="files"
              class="flex min-h-0 flex-1 flex-col focus-visible:-outline-offset-2"
            >
              <PrFilesDiffView pr={pr()} />
            </Tabs.Content>
          </Tabs>
          <Show when={toast()}>
            {(feedback) => (
              <div class="absolute bottom-3 right-3 z-10 flex w-max max-w-[calc(100%-1.5rem)] items-start gap-2 rounded-lg bg-theme-elevated p-3 text-meta shadow-lg">
                <Show
                  when={feedback().failed}
                  fallback={
                    <Check
                      class="size-4 shrink-0 text-theme-added"
                      aria-hidden="true"
                    />
                  }
                >
                  <CircleAlert
                    class="size-4 shrink-0 text-theme-deleted"
                    aria-hidden="true"
                  />
                </Show>
                <span
                  role={feedback().failed ? "alert" : "status"}
                  class="break-words"
                >
                  {feedback().message}
                </span>
                <button
                  type="button"
                  class="shrink-0 rounded px-1 text-theme-muted hover:bg-theme-hover"
                  onClick={() => setToast(undefined)}
                >
                  Dismiss
                </button>
              </div>
            )}
          </Show>
        </section>
      )}
    </Show>
  );
};

export default PrDetailView;
