import { Tabs } from "@kobalte/core/tabs";
import {
  ArrowLeft,
  Check,
  CircleAlert,
  Copy,
  ExternalLink,
  FileDiff,
  GitBranch,
  MoreHorizontal,
  RefreshCw,
} from "../../icons";
import { BrowserOpenURL } from "../../../wailsjs/runtime/runtime";
import {
  Show,
  createMemo,
  createSignal,
  onCleanup,
  onMount,
  type Component,
} from "solid-js";
import { prStore } from "../../store/prStore";
import { repoStore } from "../../store/repoStore";
import type { WorkspacePrTab } from "../../store/workspaceStore";
import { ContextMenu, type MenuItem } from "../common/ContextMenu";
import { RepoHistoryPill } from "../history/RepoHistoryPill";
import { PrCommitsTab } from "./PrCommitsTab";
import { PrFilesDiffView } from "./PrFilesDiffView";
import { PrMergeModal } from "./PrMergeModal";
import { PrOverviewTab } from "./PrOverviewTab";
import { PrReviewBar } from "./PrReviewBar";
import { prButton, prDate, prErrorText, prRelativeDate } from "./prControls";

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
  const [actionsMenu, setActionsMenu] = createSignal<{
    x: number;
    y: number;
  } | null>(null);
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(toastTimer));

  const showToast = (message: string, failed = false) => {
    clearTimeout(toastTimer);
    setToast({ message, failed });
    toastTimer = setTimeout(() => setToast(undefined), 3500);
  };

  const copyValue = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`Copied ${label}`);
    } catch {
      showToast(`Failed to copy ${label}`, true);
    }
  };

  const detail = () => {
    const pr = prStore.activePR();
    return pr?.repoPath === props.tab.repoPath && pr.number === props.tab.number
      ? pr
      : undefined;
  };
  const progress = prStore.viewedProgress;

  const diffStats = createMemo(() => {
    const files = detail()?.files ?? [];
    let additions = 0;
    let deletions = 0;
    for (const f of files) {
      additions += f.additions ?? 0;
      deletions += f.deletions ?? 0;
    }
    return { count: files.length, additions, deletions };
  });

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
          <header class="space-y-2.5 border-b border-theme-border bg-theme-surface px-4 pb-3 pt-3">
            {/* Row 1: Title + State Badge + Right-aligned Action Cluster (T3 Code layout) */}
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="min-w-0 flex-1 space-y-1">
                <div class="flex flex-wrap items-center gap-2">
                  <h1 class="break-words text-title font-semibold text-theme-text">
                    {pr().title}{" "}
                    <span class="font-normal text-theme-muted">
                      #{pr().number}
                    </span>
                  </h1>
                  <span
                    class={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                      pr().state === "MERGED"
                        ? "bg-theme-accent-soft text-theme-accent"
                        : pr().state === "CLOSED"
                          ? "bg-theme-deleted-bg text-theme-deleted"
                          : pr().isDraft
                            ? "bg-theme-elevated text-theme-muted"
                            : "bg-theme-added-bg text-theme-added"
                    }`}
                  >
                    {pr().isDraft && pr().state === "OPEN"
                      ? "Draft"
                      : pr().state.toLowerCase()}
                  </span>
                </div>
                <div class="flex flex-wrap items-center gap-2 text-meta text-theme-muted">
                  <RepoHistoryPill path={pr().repoPath} name={pr().repo} />
                  <span>{pr().author}</span>
                  <Show when={pr().createdAt}>
                    <time
                      dateTime={pr().createdAt}
                      title={`Opened ${prDate(pr().createdAt)}`}
                    >
                      · Opened {prRelativeDate(pr().createdAt)}
                    </time>
                  </Show>
                  <Show when={pr().mergedAt}>
                    <time
                      dateTime={pr().mergedAt}
                      title={`Merged ${prDate(pr().mergedAt ?? "")}`}
                    >
                      · Merged {prRelativeDate(pr().mergedAt ?? "")}
                    </time>
                  </Show>
                  <button
                    type="button"
                    class="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-meta text-theme-muted hover:bg-theme-hover hover:text-theme-text cursor-pointer"
                    disabled={checkingOut()}
                    onClick={() => void checkout()}
                    title="Checkout this pull request branch locally"
                  >
                    <GitBranch class="size-3" aria-hidden="true" />
                    <span>{checkingOut() ? "Checking out…" : "Checkout"}</span>
                  </button>
                </div>
              </div>

              <div class="flex shrink-0 flex-wrap items-center gap-1.5">
                <Show when={pr().state === "OPEN"}>
                  <PrMergeModal pr={pr()} />
                  <PrReviewBar disabled={false} />
                </Show>
                <button
                  type="button"
                  class={prButton}
                  title="Copy PR URL"
                  aria-label="Copy PR URL"
                  onClick={() => void copyValue(pr().url, "PR URL")}
                >
                  <Copy class="size-3.5" aria-hidden="true" />
                </button>
                <Show when={pr().url}>
                  <button
                    type="button"
                    class={prButton}
                    title="Open on GitHub"
                    aria-label="Open on GitHub"
                    onClick={() => BrowserOpenURL(pr().url)}
                  >
                    <ExternalLink class="size-3.5" aria-hidden="true" />
                  </button>
                </Show>
                <button
                  type="button"
                  class={prButton}
                  disabled={loading()}
                  title="Refresh pull request"
                  aria-label="Refresh pull request"
                  onClick={() => void load()}
                >
                  <RefreshCw
                    class={`size-3.5 ${loading() ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                </button>
                <button
                  type="button"
                  class={prButton}
                  title="More PR actions & copy options"
                  aria-label="More PR actions"
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    setActionsMenu({ x: rect.right, y: rect.bottom + 4 });
                  }}
                >
                  <MoreHorizontal class="size-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Row 2: base ← head branch line + right-aligned file/diffstat summary */}
            <div class="flex flex-wrap items-center justify-between gap-2 text-meta text-theme-muted">
              <div class="flex min-w-0 items-center gap-1.5 font-mono">
                <span
                  class="rounded bg-theme-elevated px-1.5 py-0.5 text-theme-text truncate max-w-52"
                  title={`Base branch: ${pr().baseRefName}`}
                >
                  {pr().baseRefName}
                </span>
                <ArrowLeft
                  class="size-3 shrink-0 opacity-70"
                  aria-label="receives changes from"
                />
                <button
                  type="button"
                  onClick={() =>
                    void copyValue(pr().headRefName, "branch name")
                  }
                  class="rounded bg-theme-elevated px-1.5 py-0.5 text-theme-text hover:bg-theme-hover truncate max-w-64 cursor-pointer"
                  title={`Click to copy head branch: ${pr().headRefName}`}
                >
                  {pr().headRefName}
                </button>
              </div>
              <div class="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums">
                <span class="inline-flex items-center gap-1 text-theme-muted">
                  <FileDiff class="size-3.5" aria-hidden="true" />
                  {diffStats().count}{" "}
                  {diffStats().count === 1 ? "file" : "files"}
                </span>
                <span class="text-theme-added font-semibold">
                  +{diffStats().additions}
                </span>
                <span class="text-theme-deleted font-semibold">
                  -{diffStats().deletions}
                </span>
              </div>
            </div>

            <ContextMenu
              isOpen={actionsMenu() !== null}
              x={actionsMenu()?.x ?? 0}
              y={actionsMenu()?.y ?? 0}
              onClose={() => setActionsMenu(null)}
              items={((): MenuItem[] => [
                {
                  id: "copy-url",
                  label: "Copy PR URL",
                  onClick: () => void copyValue(pr().url, "PR URL"),
                },
                {
                  id: "copy-number",
                  label: `Copy PR Number (#${pr().number})`,
                  onClick: () => void copyValue(`#${pr().number}`, "PR number"),
                },
                {
                  id: "copy-md",
                  label: "Copy Markdown Link",
                  onClick: () =>
                    void copyValue(
                      `[#${pr().number} ${pr().title}](${pr().url})`,
                      "Markdown link",
                    ),
                },
                {
                  id: "copy-branch",
                  label: "Copy Head Branch Name",
                  onClick: () =>
                    void copyValue(pr().headRefName, "branch name"),
                },
                {
                  id: "copy-checkout",
                  label: `Copy gh pr checkout ${pr().number}`,
                  onClick: () =>
                    void copyValue(
                      `gh pr checkout ${pr().number}`,
                      "checkout command",
                    ),
                },
                { id: "sep-1", label: "", divider: true },
                {
                  id: "open-github",
                  label: "Open on GitHub",
                  onClick: () => BrowserOpenURL(pr().url),
                },
                {
                  id: "refresh-pr",
                  label: "Refresh Pull Request",
                  onClick: () => void load(),
                },
              ])()}
            />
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
              <Tabs.Trigger value="commits" class={tabClass}>
                Commits{" "}
                <span class="tabular-nums">
                  ({pr().commits?.length ?? 0})
                </span>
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
              value="commits"
              class="min-h-0 flex-1 overflow-auto focus-visible:-outline-offset-2"
            >
              <PrCommitsTab pr={pr()} />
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
