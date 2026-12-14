import {
  createEffect,
  createMemo,
  createSignal,
  For,
  Show,
  type Component,
} from "solid-js";
import { WailsBridge } from "../../services/wailsBridge";
import type { WorkspaceCommitDiffTab } from "../../store/workspaceStore";
import type { CommitDetail } from "../../types/git";
import { DiffViewer } from "../repository/DiffViewer";
import { RepoHistoryPill } from "./RepoHistoryPill";

interface CommitDiffTabViewProps {
  tab: WorkspaceCommitDiffTab;
}

export const CommitDiffTabView: Component<CommitDiffTabViewProps> = (props) => {
  const [detail, setDetail] = createSignal<CommitDetail | null>(null);
  const [error, setError] = createSignal<string | null>(null);
  const [filePath, setFilePath] = createSignal<string>("__ALL__");

  createEffect(() => {
    const { repoPath, hash } = props.tab;
    let cancelled = false;
    setDetail(null);
    setError(null);
    setFilePath("__ALL__");

    void WailsBridge.getCommitDetails(repoPath, hash)
      .then((result) => {
        if (cancelled) return;
        if (result) setDetail(result);
        else setError("Commit details are unavailable.");
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? err.message
            : typeof err === "string"
              ? err
              : "Failed to load commit details.",
        );
      });

    return () => {
      cancelled = true;
    };
  });

  const target = createMemo(() => ({
    repoPath: props.tab.repoPath,
    commitHash: props.tab.hash,
    filePath: filePath(),
    staged: false,
  }));

  return (
    <div class="flex min-h-0 flex-1 flex-col overflow-hidden bg-theme-canvas">
      <div class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-theme-border bg-theme-surface px-3 py-2">
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
            <RepoHistoryPill
              path={props.tab.repoPath}
              name={props.tab.repoName}
            />
            <code
              class="text-meta text-theme-muted"
              title={props.tab.hash}
            >
              {props.tab.shortHash}
            </code>
            <Show when={detail()?.authorName}>
              {(author) => (
                <span class="text-meta text-theme-muted">
                  · {author()} · {detail()?.relativeDate || detail()?.date}
                </span>
              )}
            </Show>
          </div>
          <p class="truncate text-row font-medium" title={props.tab.subject}>
            {props.tab.subject || "(No commit message)"}
          </p>
        </div>

        <div class="shrink-0 text-meta">
          <Show
            when={detail()}
            fallback={
              <Show
                when={error()}
                fallback={
                  <span role="status" class="text-theme-muted">
                    Loading changed files…
                  </span>
                }
              >
                {(err) => (
                  <span role="alert" class="text-theme-deleted" title={err()}>
                    {err()}
                  </span>
                )}
              </Show>
            }
          >
            {(commit) => (
              <select
                aria-label="Commit files"
                class="max-w-xs cursor-pointer rounded border border-theme-control-border bg-theme-canvas px-2 py-1 text-theme-text"
                value={filePath()}
                onChange={(event) => setFilePath(event.currentTarget.value)}
              >
                <option value="__ALL__">
                  All changed files ({commit().files?.length ?? 0})
                </option>
                <For each={commit().files ?? []}>
                  {(file) => <option value={file.path}>{file.path}</option>}
                </For>
              </select>
            )}
          </Show>
        </div>
      </div>

      <DiffViewer target={target()} embedded />
    </div>
  );
};
