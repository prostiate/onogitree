import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  on,
  type Component,
} from "solid-js";
import {
  ChevronDown,
  ChevronRight,
  Copy,
  FileCode2,
  FolderOpen,
  LocateFixed,
  Plus,
} from "../../icons";
import { explorerStore } from "../../store/explorerStore";
import { prStore } from "../../store/prStore";
import { repoStore } from "../../store/repoStore";
import { settingsStore } from "../../store/settingsStore";
import type { PRFile, PRReviewThread } from "../../types/github";
import { joinFullPath, parentDir } from "../../utils/pathHelpers";
import type { FileDiffSection } from "../../utils/unifiedDiff";
import {
  getLargeDiffGuard,
  shouldSkipSyntaxHighlight,
} from "../../utils/largeDiffGuard";
import { ContextMenu, type MenuItem } from "../common/ContextMenu";
import { FileIcon } from "../common/FileIcon";
import { DiffInlineRow } from "../repository/diff/DiffInlineRow";
import { DiffSplitRow } from "../repository/diff/DiffSplitRow";
import { LargeDiffPlaceholder } from "../repository/diff/LargeDiffPlaceholder";
import { PrInlineCommentThread } from "./PrInlineCommentThread";
import { prCheckbox, prErrorText } from "./prControls";

const sides = ["LEFT", "RIGHT"] as const;
type Side = (typeof sides)[number];
type Anchor = { line: number; side: Side };

const anchorKey = ({ side, line }: Anchor) => `${side}:${line}`;

interface FileReviewProps {
  file: PRFile;
  section?: FileDiffSection;
  threads: readonly PRReviewThread[];
  pendingIds: ReadonlySet<string>;
  canComment: boolean;
  expanded: boolean;
  onToggleExpanded: () => void;
  beginViewedExpansion: (expanded: boolean) => (succeeded: boolean) => void;
  register: (element: HTMLElement) => void;
}

export const PrFileDiff: Component<FileReviewProps> = (props) => {
  const viewed = () => props.file.viewerViewedState === "VIEWED";
  const [saving, setSaving] = createSignal(false);
  const [error, setError] = createSignal("");
  const [composer, setComposer] = createSignal<string>();
  const [forceLoaded, setForceLoaded] = createSignal(false);
  const [confirmingLoad, setConfirmingLoad] = createSignal(false);
  const [headerMenu, setHeaderMenu] = createSignal<{
    x: number;
    y: number;
  } | null>(null);
  let composerTrigger: HTMLButtonElement | undefined;

  const buildHeaderMenu = (): MenuItem[] => {
    const repoPath = prStore.activePR()?.repoPath ?? "";
    const relPath = props.file.path;
    const fullPath = repoPath ? joinFullPath(repoPath, relPath) : relPath;
    const items: MenuItem[] = [];
    if (repoPath) {
      items.push(
        {
          id: "pr-file-open-tab",
          label: "Open File in Tab",
          icon: <FileCode2 class="w-3.5 h-3.5" />,
          onClick: () => void explorerStore.openFile(repoPath, relPath),
        },
        {
          id: "pr-file-reveal",
          label: "Reveal in Code Explorer",
          icon: <LocateFixed class="w-3.5 h-3.5" />,
          onClick: () => void explorerStore.revealFile(repoPath, relPath),
        },
        {
          id: "pr-file-open-folder",
          label: "Open Containing Folder",
          icon: <FolderOpen class="w-3.5 h-3.5" />,
          onClick: () => void repoStore.openPath(parentDir(fullPath)),
        },
        { id: "pr-file-sep", label: "", divider: true },
      );
    }
    items.push(
      {
        id: "pr-file-copy-rel",
        label: "Copy Relative Path",
        icon: <Copy class="w-3.5 h-3.5" />,
        onClick: () => void navigator.clipboard.writeText(relPath),
      },
      {
        id: "pr-file-copy-full",
        label: "Copy Full Path",
        icon: <Copy class="w-3.5 h-3.5" />,
        onClick: () => void navigator.clipboard.writeText(fullPath),
      },
    );
    return items;
  };
  const guard = createMemo(() =>
    getLargeDiffGuard(props.file.path, props.section?.lines.length ?? 0),
  );
  const isBlocked = () => guard().isGuarded && !forceLoaded();
  createEffect(
    on(
      () => props.expanded,
      (expanded) => {
        if (!expanded) setConfirmingLoad(false);
      },
      { defer: true },
    ),
  );
  const rows = createMemo(() => {
    if (!props.expanded || isBlocked()) return [];
    let hunk = -1;
    return (props.section?.lines ?? [])
      .filter(
        (row) =>
          row.type !== "header" ||
          !/^(diff --git |index |--- |\+\+\+ )/.test(row.line),
      )
      .map((row) => {
        if (row.type === "hunk") hunk++;
        return { row, hunk };
      });
  });
  const totalHunks = createMemo(
    () => rows().filter(({ row }) => row.type === "hunk").length,
  );
  const anchors = createMemo(() => {
    const available = new Set<string>();
    for (const { row } of rows()) {
      if (row.oldLineNo !== undefined)
        available.add(anchorKey({ side: "LEFT", line: row.oldLineNo }));
      if (row.newLineNo !== undefined)
        available.add(anchorKey({ side: "RIGHT", line: row.newLineNo }));
    }
    const byLine = new Map<string, string[]>();
    const unplaced: string[] = [];
    const threads = new Map<string, PRReviewThread>();
    for (const thread of props.threads) {
      const key = `${thread.diffSide}:${thread.line}`;
      threads.set(thread.nodeId, thread);
      if (thread.isOutdated || !available.has(key)) {
        unplaced.push(thread.nodeId);
      } else {
        const ids = byLine.get(key) ?? [];
        ids.push(thread.nodeId);
        byLine.set(key, ids);
      }
    }
    return { byLine, unplaced, threads };
  });

  async function toggleViewed() {
    if (saving()) return;
    setSaving(true);
    setError("");
    const settleExpansion = props.beginViewedExpansion(viewed());
    try {
      await prStore.toggleFileViewed(props.file.path);
      settleExpansion(true);
      if (viewed() && !props.expanded) setComposer(undefined);
    } catch (cause) {
      settleExpansion(false);
      setError(prErrorText(cause));
    } finally {
      setSaving(false);
    }
  }

  const renderThread = (id: string) => (
    <PrInlineCommentThread
      thread={anchors().threads.get(id)}
      pendingIds={props.pendingIds}
      canComment={props.canComment}
    />
  );

  return (
    <article
      ref={props.register}
      aria-label={props.file.path}
      class="overflow-hidden rounded border border-theme-border bg-theme-canvas"
    >
      <div
        class="flex min-h-9 items-center gap-2 border-b border-theme-border bg-theme-surface pr-3"
        onContextMenu={(e) => {
          e.preventDefault();
          setHeaderMenu({ x: e.clientX, y: e.clientY });
        }}
      >
        <button
          type="button"
          aria-expanded={props.expanded}
          class="flex min-h-9 min-w-0 flex-1 items-center gap-2 px-3 text-left hover:bg-theme-hover focus-visible:-outline-offset-2"
          onClick={props.onToggleExpanded}
        >
          <Show
            when={props.expanded}
            fallback={
              <ChevronRight
                class="size-3.5 shrink-0 text-theme-muted"
                aria-hidden="true"
              />
            }
          >
            <ChevronDown
              class="size-3.5 shrink-0 text-theme-muted"
              aria-hidden="true"
            />
          </Show>
          <FileIcon filePath={props.file.path} size={15} class="shrink-0" />
          <span
            class="min-w-0 truncate font-mono text-meta font-semibold"
            title={props.file.path}
          >
            {props.file.path}
          </span>
        </button>
        <Show when={guard().isGuarded}>
          <span class="shrink-0 rounded bg-theme-modified-bg px-1.5 py-0.5 text-[10px] font-medium text-theme-modified">
            {guard().label} · {guard().lineCount.toLocaleString()} lines
          </span>
        </Show>
        <span
          class="shrink-0 font-mono text-meta tabular-nums text-theme-added"
          aria-label={`${props.file.additions} additions`}
        >
          +{props.file.additions}
        </span>
        <span
          class="shrink-0 font-mono text-meta tabular-nums text-theme-deleted"
          aria-label={`${props.file.deletions} deletions`}
        >
          -{props.file.deletions}
        </span>
        <label class="ml-1 flex min-h-7 shrink-0 cursor-pointer items-center gap-1.5 text-meta">
          <input
            type="checkbox"
            aria-label={`Viewed ${props.file.path}`}
            checked={viewed()}
            aria-disabled={saving()}
            class={prCheckbox}
            onClick={(event) => {
              if (saving()) event.preventDefault();
            }}
            onChange={() => void toggleViewed()}
          />
          Viewed
        </label>
      </div>
      <Show when={error()}>
        <p role="alert" class="px-3 py-2 text-meta text-theme-deleted">
          {error()}
        </p>
      </Show>
      <Show when={props.expanded}>
        <Show
          when={!isBlocked()}
          fallback={
            <LargeDiffPlaceholder
              filePath={props.file.path}
              guard={guard()}
              confirming={confirmingLoad()}
              onRequestLoad={() => setConfirmingLoad(true)}
              onConfirmLoad={() => {
                setForceLoaded(true);
                setConfirmingLoad(false);
              }}
              onCancelConfirm={() => setConfirmingLoad(false)}
            />
          }
        >
          <Show
            when={rows().length}
            fallback={
              <p class="px-3 py-2 text-meta text-theme-muted">
                No textual diff available.
              </p>
            }
          >
            <div class="select-text">
              <For each={rows()}>
                {({ row, hunk }) => {
                  const lineOnSide = (side: Side) =>
                    side === "LEFT" ? row.oldLineNo : row.newLineNo;
                  const gutter = (side: Side) => {
                    const line = lineOnSide(side);
                    if (line === undefined)
                      return <span class="w-5 shrink-0" aria-hidden="true" />;
                    const key = anchorKey({ side, line });
                    return (
                      <button
                        type="button"
                        aria-label={`Comment on ${side === "LEFT" ? "old" : "new"} line ${line}`}
                        title={`Comment on ${side === "LEFT" ? "old" : "new"} line ${line}`}
                        aria-expanded={composer() === key}
                        class="grid size-5 shrink-0 place-items-center self-start rounded text-theme-muted opacity-0 hover:bg-theme-accent-soft hover:text-theme-accent focus-visible:opacity-100 group-hover/line:opacity-100 aria-expanded:opacity-100"
                        onClick={(event) => {
                          composerTrigger = event.currentTarget;
                          setComposer(composer() === key ? undefined : key);
                        }}
                      >
                        <Plus class="size-3.5" aria-hidden="true" />
                      </button>
                    );
                  };
                  return (
                    <>
                      <div class="group/line">
                        <Show
                          when={
                            settingsStore.settings().diffViewLayout === "split"
                          }
                          fallback={
                            <DiffInlineRow
                              item={row}
                              filePath={props.file.path}
                              hunkNum={hunk}
                              totalHunks={totalHunks()}
                              wordWrap={settingsStore.settings().wordWrap}
                              plainText={shouldSkipSyntaxHighlight(
                                rows().length,
                              )}
                              leftGutter={
                                props.canComment ? gutter("LEFT") : undefined
                              }
                              rightGutter={
                                props.canComment ? gutter("RIGHT") : undefined
                              }
                            />
                          }
                        >
                          <DiffSplitRow
                            item={row}
                            filePath={props.file.path}
                            wordWrap={settingsStore.settings().wordWrap}
                            plainText={shouldSkipSyntaxHighlight(rows().length)}
                            leftGutter={
                              props.canComment ? gutter("LEFT") : undefined
                            }
                            rightGutter={
                              props.canComment ? gutter("RIGHT") : undefined
                            }
                          />
                        </Show>
                      </div>
                      <For each={sides}>
                        {(side) => (
                          <Show when={lineOnSide(side)} keyed>
                            {(line) => {
                              const key = anchorKey({ side, line });
                              return (
                                <>
                                  <For each={anchors().byLine.get(key)}>
                                    {renderThread}
                                  </For>
                                  <Show
                                    when={
                                      composer() === key && props.canComment
                                    }
                                  >
                                    <PrInlineCommentThread
                                      target={{
                                        path: props.file.path,
                                        line,
                                        side,
                                      }}
                                      pendingIds={props.pendingIds}
                                      canComment
                                      onCancel={() => {
                                        if (composer() !== key) return;
                                        setComposer(undefined);
                                        composerTrigger?.focus();
                                      }}
                                    />
                                  </Show>
                                </>
                              );
                            }}
                          </Show>
                        )}
                      </For>
                    </>
                  );
                }}
              </For>
            </div>
          </Show>
        </Show>
        <Show when={anchors().unplaced.length}>
          <h3 class="px-3 py-2 text-meta font-semibold text-theme-muted">
            Conversations outside the current diff
          </h3>
          <For each={anchors().unplaced}>{renderThread}</For>
        </Show>
      </Show>
      <ContextMenu
        isOpen={headerMenu() !== null}
        x={headerMenu()?.x ?? 0}
        y={headerMenu()?.y ?? 0}
        items={headerMenu() ? buildHeaderMenu() : []}
        onClose={() => setHeaderMenu(null)}
      />
    </article>
  );
};
