import { For, Show, createMemo, createSignal, type Component } from "solid-js";
import { prStore } from "../../store/prStore";
import type {
  PRFile,
  PRReviewThread,
  PullRequestDetail,
} from "../../types/github";
import { parseUnifiedDiff } from "../../utils/unifiedDiff";
import { DiffCollapseButton } from "../repository/DiffViewer";
import { PrFileDiff } from "./PrFileDiff";
import { PrInlineCommentThread } from "./PrInlineCommentThread";
import { prField } from "./prControls";

type ExpansionOverride = { expanded: boolean };

export const PrFilesDiffView: Component<{ pr: PullRequestDetail }> = (
  props,
) => {
  const sections = createMemo(
    () =>
      new Map(
        parseUnifiedDiff(prStore.activePRDiff()).map((section) => [
          section.filePath,
          section,
        ]),
      ),
  );
  const files = createMemo(
    () => new Map(props.pr.files.map((file) => [file.path, file])),
  );
  const paths = createMemo(() => [...files().keys()]);
  // Keep expansion choices scoped to the current pull request.
  const expansion = createMemo(() => {
    const prId = props.pr.nodeId;
    const [overrides, setOverrides] = createSignal(
      new Map<string, ExpansionOverride>(),
    );
    return { prId, overrides, setOverrides };
  });
  const isExpanded = (file: PRFile) =>
    expansion().overrides().get(file.path)?.expanded ??
    file.viewerViewedState !== "VIEWED";
  const allExpanded = createMemo(
    () => paths().length > 0 && [...files().values()].every(isExpanded),
  );
  const toggleAll = () => {
    const expanded = !allExpanded();
    expansion().setOverrides(
      new Map(paths().map((path) => [path, { expanded }])),
    );
  };
  const setFileExpansion = (path: string, expanded: boolean) => {
    const state = expansion();
    const previous = state.overrides().get(path);
    const override = { expanded };
    state.setOverrides((current) => new Map(current).set(path, override));

    // Only settle the optimistic override while it is still the latest choice.
    return (succeeded: boolean) => {
      if (props.pr.nodeId !== state.prId) return;
      state.setOverrides((current) => {
        if (current.get(path) !== override) return current;
        const next = new Map(current);
        if (!succeeded && previous) next.set(path, previous);
        else next.delete(path);
        return next;
      });
    };
  };
  const threads = createMemo(() => {
    const byPath = new Map<string, PRReviewThread[]>();
    for (const thread of props.pr.reviewThreads) {
      const grouped = byPath.get(thread.path) ?? [];
      grouped.push(thread);
      byPath.set(thread.path, grouped);
    }
    return byPath;
  });
  const pending = createMemo(() => props.pr.pendingReview?.comments ?? []);
  const pendingIds = createMemo(
    () => new Set(pending().map((comment) => comment.nodeId)),
  );
  const unplacedDrafts = createMemo(() => {
    const attached = new Set(
      props.pr.reviewThreads.flatMap((thread) =>
        thread.comments.map((comment) => comment.nodeId),
      ),
    );
    return pending().filter((comment) => !attached.has(comment.nodeId));
  });
  const missingThreads = createMemo(() =>
    props.pr.reviewThreads.filter((thread) => !files().has(thread.path)),
  );
  const progress = prStore.viewedProgress;
  const fileElements = new Map<string, HTMLElement>();

  return (
    <div class="flex min-h-0 flex-1 flex-col">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-theme-border bg-theme-surface px-3 py-2">
        <Show when={paths().length}>
          <label class="flex min-w-0 items-center gap-2 text-meta">
            <span class="shrink-0">Jump to file</span>
            <select
              class={`min-w-0 max-w-[28rem] truncate !py-1 ${prField}`}
              onChange={(event) => {
                const file = fileElements.get(event.currentTarget.value);
                file?.scrollIntoView({ block: "start" });
                file?.querySelector("button")?.focus({ preventScroll: true });
                event.currentTarget.value = "";
              }}
            >
              <option value="" disabled selected>
                Select a file
              </option>
              <For each={paths()}>
                {(path) => <option value={path}>{path}</option>}
              </For>
            </select>
          </label>
        </Show>
        <div class="ml-auto flex flex-wrap items-center justify-end gap-2">
          <Show when={paths().length > 1}>
            <DiffCollapseButton
              allExpanded={allExpanded()}
              onToggle={toggleAll}
            />
          </Show>
          <div class="flex items-center gap-2 text-meta tabular-nums text-theme-muted">
            <progress
              aria-label="Files viewed"
              class="h-1.5 w-24 overflow-hidden rounded bg-theme-border accent-theme-accent [&::-webkit-progress-bar]:bg-theme-border [&::-webkit-progress-value]:bg-theme-accent"
              value={progress().viewed}
              max={progress().total || 1}
            />
            {progress().viewed} / {progress().total} viewed
          </div>
        </div>
      </div>
      <div class="min-h-0 flex-1 space-y-3 overflow-auto p-3">
        <Show when={prStore.activePRDiffError()}>
          {(err) => (
            <div
              role="alert"
              class="rounded border border-theme-modified/40 bg-theme-modified-bg px-3 py-2 text-meta text-theme-text"
            >
              <p class="font-semibold text-theme-modified">
                Unified diff could not be loaded
              </p>
              <p class="mt-0.5 break-words text-theme-muted">{err()}</p>
            </div>
          )}
        </Show>
        <Show
          when={paths().length}
          fallback={<p class="text-row text-theme-muted">No changed files.</p>}
        >
          <For each={paths()}>
            {(path) => (
              <Show when={files().get(path)}>
                {(file) => (
                  <PrFileDiff
                    file={file()}
                    section={sections().get(path)}
                    threads={threads().get(path) ?? []}
                    pendingIds={pendingIds()}
                    canComment={props.pr.state === "OPEN"}
                    expanded={isExpanded(file())}
                    onToggleExpanded={() => {
                      setFileExpansion(path, !isExpanded(file()));
                    }}
                    beginViewedExpansion={(expanded) =>
                      setFileExpansion(path, expanded)
                    }
                    register={(element) => fileElements.set(path, element)}
                  />
                )}
              </Show>
            )}
          </For>
        </Show>
        <Show when={missingThreads().length}>
          <section class="space-y-2">
            <h3 class="text-section font-semibold">
              Conversations outside the changed files
            </h3>
            <For each={missingThreads()}>
              {(thread) => (
                <div>
                  <p class="break-words font-mono text-meta text-theme-muted">
                    {thread.path}
                  </p>
                  <PrInlineCommentThread
                    thread={thread}
                    pendingIds={pendingIds()}
                    canComment={props.pr.state === "OPEN"}
                  />
                </div>
              )}
            </For>
          </section>
        </Show>
        <Show when={unplacedDrafts().length}>
          <section>
            <h3 class="mb-2 text-section font-semibold">
              Pending comments outside the current diff
            </h3>
            <PrInlineCommentThread
              comments={unplacedDrafts()}
              pendingIds={pendingIds()}
              canComment={false}
            />
          </section>
        </Show>
      </div>
    </div>
  );
};
