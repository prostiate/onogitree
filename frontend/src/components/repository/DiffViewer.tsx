import {
  Component,
  batch,
  createSignal,
  createEffect,
  createMemo,
  on,
  untrack,
  Show,
  For,
} from "solid-js";
import {
  ArrowUp,
  Check,
  ChevronsDownUp,
  ChevronsUpDown,
  RotateCcw,
} from "../../icons";
import { repoStore, type DiffSelection } from "../../store/repoStore";
import { explorerStore } from "../../store/explorerStore";
import { settingsStore } from "../../store/settingsStore";
import {
  parseUnifiedDiff,
  type FileDiffSection,
} from "../../utils/unifiedDiff";
import { getLargeDiffGuard } from "../../utils/largeDiffGuard";
import { DiffFileAccordion } from "./diff/DiffFileAccordion";
import { DiffHeader } from "./diff/DiffHeader";

export type DiffCollapseAction = "collapse" | "expand";
export type DiffCollapseSignal = { action: DiffCollapseAction; seq: number };
export interface DiffCollapseState {
  totalFiles: number;
  collapsedCount: number;
  allExpanded: boolean;
}

export const DiffCollapseButton: Component<{
  allExpanded: boolean;
  onToggle: () => void;
}> = (props) => {
  const label = () => (props.allExpanded ? "Collapse all" : "Expand all");
  return (
    <button
      type="button"
      onClick={props.onToggle}
      title={label()}
      aria-label={label()}
      class="inline-flex min-h-7 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded border border-theme-control-border bg-theme-canvas px-2 text-meta text-theme-muted hover:bg-theme-hover hover:text-theme-text"
    >
      <Show
        when={props.allExpanded}
        fallback={<ChevronsUpDown class="size-3.5" aria-hidden="true" />}
      >
        <ChevronsDownUp class="size-3.5" aria-hidden="true" />
      </Show>
      {label()}
    </button>
  );
};

interface DiffViewerProps {
  target?: DiffSelection & { repoPath: string };
  embedded?: boolean;
  searchQuery?: string;
  collapseSignal?: DiffCollapseSignal;
  onCollapseStateChange?: (state: DiffCollapseState) => void;
  onClose?: () => void;
}

export const DiffViewer: Component<DiffViewerProps> = (props) => {
  const [diffContent, setDiffContent] = createSignal<string>("");
  // Parsed once per loaded diff; never re-derived from diffContent.
  const [rawFileSections, setRawFileSections] = createSignal<FileDiffSection[]>(
    [],
  );
  const [isLoadingDiff, setIsLoadingDiff] = createSignal<boolean>(false);
  const [diffError, setDiffError] = createSignal<string | null>(null);
  const [copied, setCopied] = createSignal<boolean>(false);
  const [currentHunkIndex, setCurrentHunkIndex] = createSignal<number>(0);
  const [showScrollTop, setShowScrollTop] = createSignal<boolean>(false);
  const [collapsedFileIds, setCollapsedFileIds] = createSignal<Set<string>>(
    new Set<string>(),
  );
  const [refreshNonce, setRefreshNonce] = createSignal<number>(0);

  let requestId = 0;
  let body: HTMLDivElement | undefined;

  const selectedDiff = () => props.target ?? repoStore.selectedFileDiff();
  const activeRepo = () =>
    repoStore
      .repositories()
      .find((repo) => repo.path === selectedDiff()?.repoPath) ?? null;
  const viewLayout = () => settingsStore.settings().diffViewLayout || "inline";
  const collapseUnchanged = () =>
    settingsStore.settings().diffCollapseUnchanged ?? true;

  // Stable memoized diff target key to prevent background poll cascades
  const diffTarget = createMemo(
    () => {
      const diff = selectedDiff();
      return diff;
    },
    null,
    {
      equals: (previous, next) =>
        previous?.repoPath === next?.repoPath &&
        previous?.filePath === next?.filePath &&
        previous?.staged === next?.staged &&
        previous?.commitHash === next?.commitHash,
    },
  );

  // Zero-overhead auto-refresh: only re-fetch working-tree diffs when repo status actually changes.
  const workingTreeSignature = createMemo(() => {
    const target = diffTarget();
    if (!target || target.commitHash) return "";
    const repo = activeRepo();
    if (!repo) return "";
    const list = (repo.files ?? []).filter((f) =>
      target.staged ? f.staged : !f.staged,
    );
    return `${repo.path}:${target.staged ? "S" : "U"}:${list
      .map((f) => `${f.path}:${f.status}`)
      .join("|")}`;
  });

  createEffect(
    on(
      workingTreeSignature,
      (sig, prevSig) => {
        if (sig && prevSig && sig !== prevSig) {
          setRefreshNonce((n) => n + 1);
        }
      },
      { defer: true },
    ),
  );

  const handleManualRefresh = async () => {
    const target = diffTarget();
    if (!target || target.commitHash) return;
    await repoStore.refreshRepo(target.repoPath);
    setRefreshNonce((n) => n + 1);
  };

  createEffect(
    on([diffTarget, refreshNonce], async ([target]) => {
      const currentReq = ++requestId;
      setDiffError(null);
      if (!target) {
        setDiffContent("");
        setRawFileSections([]);
        setCurrentHunkIndex(0);
        setIsLoadingDiff(false);
        return;
      }

      setIsLoadingDiff(true);
      try {
        const content = await repoStore.getDiff(
          target.repoPath,
          target.filePath,
          target.staged,
          target.commitHash,
        );
        if (currentReq === requestId) {
          const parsed = parseUnifiedDiff(
            content,
            target.filePath === "__ALL__" ? undefined : target.filePath,
          );
          const totalLines = parsed.reduce((sum, s) => sum + s.lines.length, 0);
          // Auto-collapse files beyond the first 2 on large multi-file diffs, plus any lockfile/large file.
          const autoCollapse =
            parsed.length > 6 || (parsed.length > 2 && totalLines > 500);
          const initialCollapsed = new Set<string>(
            autoCollapse ? parsed.slice(2).map((s) => s.id) : [],
          );
          if (parsed.length > 1) {
            for (const section of parsed) {
              if (
                getLargeDiffGuard(section.filePath, section.lines.length)
                  .isGuarded
              ) {
                initialCollapsed.add(section.id);
              }
            }
          }
          batch(() => {
            setCollapsedFileIds(initialCollapsed);
            setDiffContent(content);
            setRawFileSections(parsed);
            setIsLoadingDiff(false);
          });
        }
      } catch (err) {
        if (currentReq === requestId) {
          console.error("Failed to load diff:", err);
          setDiffError(err instanceof Error ? err.message : String(err));
        }
      } finally {
        if (currentReq === requestId) {
          setIsLoadingDiff(false);
        }
      }
    }),
  );

  const renderedFiles = createMemo(() => {
    const q = (props.searchQuery ?? "").trim().toLowerCase();
    const sections = rawFileSections();
    if (!q) return sections;
    return sections.filter(
      (section) =>
        section.filePath.toLowerCase().includes(q) ||
        section.lines.some((l) => l.line.toLowerCase().includes(q)),
    );
  });

  const collapseState = createMemo<DiffCollapseState>(() => {
    const files = renderedFiles();
    const collapsed = collapsedFileIds();
    const totalFiles = files.length;
    const collapsedCount = files.filter((file) =>
      collapsed.has(file.id),
    ).length;
    return {
      totalFiles,
      collapsedCount,
      allExpanded: totalFiles > 0 && collapsedCount === 0,
    };
  });

  createEffect(() => {
    const state = collapseState();
    const callback = props.onCollapseStateChange;
    untrack(() => callback?.(state));
  });

  const toggleFileCollapse = (fileId: string) => {
    setCollapsedFileIds((prev) => {
      const next = new Set(prev);
      if (next.has(fileId)) {
        next.delete(fileId);
      } else {
        next.add(fileId);
      }
      return next;
    });
  };

  const setRenderedFileCollapse = (action: DiffCollapseAction) => {
    setCollapsedFileIds((previous) => {
      const next = new Set(previous);
      for (const { id } of renderedFiles()) {
        if (action === "collapse") next.add(id);
        else next.delete(id);
      }
      return next;
    });
  };

  createEffect(
    on(
      () => props.collapseSignal,
      (signal) => {
        if (signal) setRenderedFileCollapse(signal.action);
      },
      { defer: true },
    ),
  );

  const getNavTargets = (): HTMLElement[] => {
    if (!body) return [];
    const hunks = Array.from(body.querySelectorAll<HTMLElement>("[data-hunk]"));
    if (hunks.length > 1) return hunks;
    const files = Array.from(
      body.querySelectorAll<HTMLElement>("[data-diff-file]"),
    );
    if (files.length > 1) return files;
    return hunks;
  };

  const scrollBodyToElement = (el: HTMLElement | undefined) => {
    if (!el || !body) return;
    const bodyRect = body.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    const stickyOffset = 44;
    const top = Math.max(
      0,
      body.scrollTop + (elRect.top - bodyRect.top) - stickyOffset,
    );
    body.scrollTo({ top, behavior: "smooth" });
  };

  const scrollToNextHunk = () => {
    const list = getNavTargets();
    if (!list.length) return;
    const nextIdx = (currentHunkIndex() + 1) % list.length;
    setCurrentHunkIndex(nextIdx);
    scrollBodyToElement(list[nextIdx]);
  };

  const scrollToPrevHunk = () => {
    const list = getNavTargets();
    if (!list.length) return;
    const prevIdx = (currentHunkIndex() - 1 + list.length) % list.length;
    setCurrentHunkIndex(prevIdx);
    scrollBodyToElement(list[prevIdx]);
  };

  const copyDiff = () => {
    void navigator.clipboard.writeText(diffContent());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Show when={selectedDiff()}>
      {(diff) => (
        <div class="relative flex-1 min-h-0 flex flex-col bg-theme-canvas text-theme-text overflow-hidden select-none">
          {/* Header */}
          <Show when={!props.embedded}>
            <DiffHeader
              diff={diff()}
              activeRepo={activeRepo()}
              filesCount={renderedFiles().length}
              isAllExpanded={collapseState().allExpanded}
              onToggleExpandAll={() =>
                setRenderedFileCollapse(
                  collapseState().allExpanded ? "collapse" : "expand",
                )
              }
              onExpandAll={() => setRenderedFileCollapse("expand")}
              onCollapseAll={() => setRenderedFileCollapse("collapse")}
              onScrollToPrevHunk={scrollToPrevHunk}
              onScrollToNextHunk={scrollToNextHunk}
              onCopyDiff={copyDiff}
              isCopied={copied()}
              onRefresh={handleManualRefresh}
              isRefreshing={isLoadingDiff()}
              onClose={() => {
                if (props.onClose) {
                  props.onClose();
                } else {
                  repoStore.clearFileDiff();
                }
              }}
            />
          </Show>

          {/* Content Body */}
          <div
            ref={body}
            onScroll={(e) => setShowScrollTop(e.currentTarget.scrollTop > 220)}
            class="flex-1 overflow-auto p-3 space-y-3 font-mono text-xs select-text leading-relaxed"
          >
            <Show
              when={!isLoadingDiff()}
              fallback={
                <div class="flex items-center justify-center h-full text-theme-muted gap-2 font-sans">
                  <RotateCcw class="w-4 h-4 animate-spin text-theme-accent" />
                  <span role="status">Loading diff…</span>
                </div>
              }
            >
              <Show
                when={!diffError()}
                fallback={
                  <p
                    role="alert"
                    class="font-sans text-meta text-theme-deleted break-words"
                  >
                    Could not load the diff. {diffError()}
                  </p>
                }
              >
                <Show
                  when={renderedFiles().length > 0}
                  fallback={
                    <div class="flex flex-col items-center justify-center h-full text-theme-muted gap-2 font-sans">
                      <Check class="w-8 h-8 text-theme-added" />
                      <p class="font-semibold text-theme-text">
                        No differences detected
                      </p>
                      <p class="text-xs" hidden={!!diff().commitHash}>
                        File content matches the Git index or HEAD.
                      </p>
                    </div>
                  }
                >
                  <div class="space-y-3">
                    <For each={renderedFiles()}>
                      {(section) => (
                        <DiffFileAccordion
                          section={section}
                          repoPath={diff().repoPath}
                          isWorkingTree={!diff().commitHash}
                          staged={diff().staged}
                          isCollapsed={collapsedFileIds().has(section.id)}
                          viewLayout={viewLayout()}
                          collapseUnchanged={collapseUnchanged()}
                          onToggleCollapse={() =>
                            toggleFileCollapse(section.id)
                          }
                          onOpenFile={(filePath) => {
                            const repoPath = diff().repoPath;
                            if (repoPath && filePath) {
                              void explorerStore.openFile(repoPath, filePath);
                            }
                          }}
                          scrollElement={() => body}
                        />
                      )}
                    </For>
                  </div>
                </Show>
              </Show>
            </Show>
          </div>

          <Show when={showScrollTop()}>
            <button
              type="button"
              onClick={() => body?.scrollTo({ top: 0, behavior: "smooth" })}
              title="Move to top"
              aria-label="Move to top"
              class="absolute bottom-4 right-5 z-20 inline-flex h-8 w-8 items-center justify-center rounded-full border border-theme-control-border bg-theme-elevated/95 text-theme-text shadow-lg backdrop-blur-xs hover:bg-theme-accent hover:text-theme-on-accent hover:border-theme-accent transition-colors cursor-pointer"
            >
              <ArrowUp class="size-4" aria-hidden="true" />
            </button>
          </Show>
        </div>
      )}
    </Show>
  );
};
