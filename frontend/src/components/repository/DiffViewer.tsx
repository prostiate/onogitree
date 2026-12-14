import {
  Component,
  createSignal,
  createEffect,
  createMemo,
  on,
  Show,
  For,
} from "solid-js";
import { ArrowUp, Check, RotateCcw } from "lucide-solid";
import { repoStore, type DiffSelection } from "../../store/repoStore";
import { settingsStore } from "../../store/settingsStore";
import { parseUnifiedDiff } from "../../utils/unifiedDiff";
import { DiffFileAccordion } from "./diff/DiffFileAccordion";
import { DiffHeader } from "./diff/DiffHeader";

interface DiffViewerProps {
  target?: DiffSelection & { repoPath: string };
  embedded?: boolean;
  searchQuery?: string;
  collapseSignal?: { collapsed: boolean; seq: number } | null;
  onClose?: () => void;
}

export const DiffViewer: Component<DiffViewerProps> = (props) => {
  const [diffContent, setDiffContent] = createSignal<string>("");
  const [isLoadingDiff, setIsLoadingDiff] = createSignal<boolean>(false);
  const [diffError, setDiffError] = createSignal<string | null>(null);
  const [copied, setCopied] = createSignal<boolean>(false);
  const [currentHunkIndex, setCurrentHunkIndex] = createSignal<number>(0);
  const [showScrollTop, setShowScrollTop] = createSignal<boolean>(false);
  const [collapsedFileIds, setCollapsedFileIds] = createSignal<Set<string>>(
    new Set<string>(),
  );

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

  createEffect(
    on(diffTarget, async (target) => {
      const currentReq = ++requestId;
      setDiffError(null);
      setDiffContent("");
      setCurrentHunkIndex(0);
      if (!target) {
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
          setDiffContent(content);
          const parsed = parseUnifiedDiff(
            content,
            target.filePath === "__ALL__" ? undefined : target.filePath,
          );
          const totalLines = parsed.reduce((sum, s) => sum + s.lines.length, 0);
          // Auto-collapse files beyond the first 2 on large multi-file diffs so WebKit stays 60fps.
          if (parsed.length > 6 || (parsed.length > 2 && totalLines > 500)) {
            setCollapsedFileIds(
              new Set<string>(parsed.slice(2).map((s) => s.id)),
            );
          } else {
            setCollapsedFileIds(new Set<string>());
          }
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

  const rawFileSections = createMemo(() => {
    const path = selectedDiff()?.filePath;
    return parseUnifiedDiff(
      diffContent(),
      path === "__ALL__" ? undefined : path,
    );
  });

  const fileSections = createMemo(() => {
    const q = (props.searchQuery ?? "").trim().toLowerCase();
    const sections = rawFileSections();
    if (!q) return sections;
    return sections.filter(
      (section) =>
        section.filePath.toLowerCase().includes(q) ||
        section.lines.some((l) => l.line.toLowerCase().includes(q)),
    );
  });

  createEffect(
    on(
      () => props.collapseSignal,
      (sig) => {
        if (!sig) return;
        if (sig.collapsed) {
          setCollapsedFileIds(
            new Set<string>(fileSections().map((f) => f.id)),
          );
        } else {
          setCollapsedFileIds(new Set<string>());
        }
      },
      { defer: true },
    ),
  );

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

  const expandAllFiles = () => {
    setCollapsedFileIds(new Set<string>());
  };

  const collapseAllFiles = () => {
    setCollapsedFileIds(new Set<string>(fileSections().map((f) => f.id)));
  };

  const isAllFilesExpanded = () =>
    collapsedFileIds().size === 0 && fileSections().length > 0;

  const toggleExpandAllFiles = () => {
    if (isAllFilesExpanded()) {
      collapseAllFiles();
    } else {
      expandAllFiles();
    }
  };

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
    const top = Math.max(0, body.scrollTop + (elRect.top - bodyRect.top) - stickyOffset);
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
              filesCount={fileSections().length}
              isAllExpanded={isAllFilesExpanded()}
              onToggleExpandAll={toggleExpandAllFiles}
              onExpandAll={expandAllFiles}
              onCollapseAll={collapseAllFiles}
              onScrollToPrevHunk={scrollToPrevHunk}
              onScrollToNextHunk={scrollToNextHunk}
              onCopyDiff={copyDiff}
              isCopied={copied()}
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
                  when={fileSections().length > 0}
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
                  <For each={fileSections()}>
                    {(section) => (
                      <DiffFileAccordion
                        section={section}
                        isCollapsed={collapsedFileIds().has(section.id)}
                        viewLayout={viewLayout()}
                        collapseUnchanged={collapseUnchanged()}
                        onToggleCollapse={() => toggleFileCollapse(section.id)}
                      />
                    )}
                  </For>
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
