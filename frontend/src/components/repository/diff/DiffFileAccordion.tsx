import {
  Component,
  createEffect,
  createMemo,
  createSignal,
  For,
  on,
  Show,
} from "solid-js";
import { ChevronRight, ChevronDown, Eye, FileCode2 } from "../../../icons";
import {
  pairSplitDiffRows,
  reuseSplitRows,
  splitRowKey,
  type FileDiffSection,
  type ParsedLine,
  type SplitDiffRow,
} from "../../../utils/unifiedDiff";
import {
  getLargeDiffGuard,
  shouldSkipSyntaxHighlight,
} from "../../../utils/largeDiffGuard";
import { DiffInlineRow } from "./DiffInlineRow";
import { DiffSplitRow } from "./DiffSplitRow";
import { LargeDiffPlaceholder } from "./LargeDiffPlaceholder";
import { VirtualDiffRows } from "./VirtualDiffRows";
import { ContextMenu } from "../../common/ContextMenu";
import { FileIcon } from "../../common/FileIcon";
import { buildDiffFileContextMenu } from "./diffFileContextMenu";

interface DiffFileAccordionProps {
  section: FileDiffSection;
  repoPath?: string;
  isWorkingTree?: boolean;
  staged?: boolean;
  isCollapsed: boolean;
  viewLayout: "inline" | "split";
  collapseUnchanged?: boolean;
  onToggleCollapse: () => void;
  /** Opens the full file inside OnoGitTree's CodeReaderView (with Markdown/Mermaid preview for .md). */
  onOpenFile?: (filePath: string) => void;
  /** Shared diff scroller; when set, long sections render only visible rows. */
  scrollElement?: () => HTMLElement | undefined;
}

/** Sections with more rows than this are virtualized. */
const VIRTUALIZE_ROW_THRESHOLD = 150;
/** Typical row height (20px line + 4px padding); rows are measured after mount. */
const ESTIMATED_ROW_HEIGHT = 24;

const isSplitHunk = (row: SplitDiffRow) =>
  row.kind === "single" && row.line.type === "hunk";
const isInlineHunk = (line: ParsedLine) => line.type === "hunk";
const inlineRowKey = (line: ParsedLine) => line.id;

const NOISE_HEADER_PREFIXES = [
  "diff --git ",
  "index ",
  "--- ",
  "+++ ",
  "old mode ",
  "new mode ",
  "new file mode ",
  "deleted file mode ",
  "similarity index ",
  "dissimilarity index ",
  "rename from ",
  "rename to ",
  "copy from ",
  "copy to ",
];

function isNoiseHeader(line: string, type: string): boolean {
  if (type !== "header") return false;
  return NOISE_HEADER_PREFIXES.some((prefix) => line.startsWith(prefix));
}

export const DiffFileAccordion: Component<DiffFileAccordionProps> = (props) => {
  const [forceLoaded, setForceLoaded] = createSignal(false);
  const [confirmingLoad, setConfirmingLoad] = createSignal(false);
  const [contextMenu, setContextMenu] = createSignal<{
    x: number;
    y: number;
  } | null>(null);

  const guard = createMemo(() =>
    getLargeDiffGuard(props.section.filePath, props.section.lines.length),
  );
  const isBlocked = () => guard().isGuarded && !forceLoaded();

  // Reset per-file confirmation when switching files or collapsing the accordion.
  createEffect(
    on(
      () => props.section.id,
      () => {
        setForceLoaded(false);
        setConfirmingLoad(false);
      },
      { defer: true },
    ),
  );
  createEffect(
    on(
      () => props.isCollapsed,
      (collapsed) => {
        if (collapsed) setConfirmingLoad(false);
      },
      { defer: true },
    ),
  );

  const visibleLines = createMemo(() => {
    if (props.isCollapsed || isBlocked()) return [];
    const cleaned = props.section.lines.filter(
      (l) => !isNoiseHeader(l.line, l.type),
    );
    if (!props.collapseUnchanged) return cleaned;
    // When Collapse Unchanged is active, trim long context runs (> 6 lines) down to 2 lines of context on each side.
    const out: typeof cleaned = [];
    let i = 0;
    while (i < cleaned.length) {
      if (cleaned[i].type !== "context") {
        out.push(cleaned[i++]);
        continue;
      }
      const start = i;
      while (i < cleaned.length && cleaned[i].type === "context") i++;
      const runLen = i - start;
      if (runLen <= 6) {
        for (let k = start; k < i; k++) out.push(cleaned[k]);
      } else {
        out.push(cleaned[start], cleaned[start + 1]);
        out.push({
          id: -(start + 1),
          type: "header",
          line: `⋯ ${runLen - 4} unchanged lines collapsed`,
        });
        out.push(cleaned[i - 2], cleaned[i - 1]);
      }
    }
    return out;
  });
  const hunkMeta = createMemo(() => {
    const indexById = new Map<number, number>();
    let total = 0;
    for (const line of visibleLines()) {
      if (line.type === "hunk") {
        indexById.set(line.id, total++);
      }
    }
    return { indexById, total };
  });
  const splitRows = createMemo<SplitDiffRow[]>(
    (prev) =>
      props.viewLayout === "split"
        ? reuseSplitRows(prev, pairSplitDiffRows(visibleLines()))
        : [],
    [],
  );
  const plainText = createMemo(() =>
    shouldSkipSyntaxHighlight(visibleLines().length),
  );

  const virtualize = (rowCount: number) =>
    rowCount > VIRTUALIZE_ROW_THRESHOLD && !!props.scrollElement?.();
  const scrollElement = () => props.scrollElement?.();

  const renderSplitRow = (pair: SplitDiffRow) => (
    <DiffSplitRow
      pair={pair}
      filePath={props.section.filePath}
      plainText={plainText()}
    />
  );
  const renderInlineRow = (item: ParsedLine) => (
    <DiffInlineRow
      item={item}
      hunkNum={hunkMeta().indexById.get(item.id) ?? 0}
      totalHunks={hunkMeta().total}
      filePath={props.section.filePath}
      plainText={plainText()}
    />
  );

  return (
    <div
      data-diff-file={props.section.filePath}
      class="rounded border border-theme-border overflow-clip bg-theme-canvas"
    >
      {/* Sticky File Accordion Header */}
      <button
        type="button"
        aria-expanded={!props.isCollapsed}
        onClick={props.onToggleCollapse}
        onContextMenu={(e) => {
          e.preventDefault();
          setContextMenu({ x: e.clientX, y: e.clientY });
        }}
        class="sticky top-0 z-10 w-full px-3 py-1.5 bg-theme-surface hover:bg-theme-hover border-b border-theme-border flex items-center justify-between gap-2 cursor-pointer select-none text-left focus-visible:outline-offset-[-2px]"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <Show
            when={!props.isCollapsed}
            fallback={<ChevronRight class="w-4 h-4 text-theme-muted" />}
          >
            <ChevronDown class="w-4 h-4 text-theme-accent" />
          </Show>
          <FileIcon
            filePath={props.section.filePath}
            size={15}
            class="flex-shrink-0"
          />
          <span
            class="font-semibold text-theme-text text-meta font-mono truncate"
            title={props.section.filePath}
          >
            {props.section.filePath}
          </span>
        </div>

        <div class="flex items-center gap-2 font-mono text-[11px] tabular-nums flex-shrink-0">
          <Show when={props.onOpenFile && props.section.filePath}>
            {(() => {
              const isMd = () => {
                const p = props.section.filePath.toLowerCase();
                return (
                  p.endsWith(".md") ||
                  p.endsWith(".mdx") ||
                  p.endsWith(".markdown")
                );
              };
              return (
                <span
                  role="button"
                  tabindex="0"
                  onClick={(e) => {
                    e.stopPropagation();
                    props.onOpenFile?.(props.section.filePath);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      e.stopPropagation();
                      props.onOpenFile?.(props.section.filePath);
                    }
                  }}
                  title={
                    isMd()
                      ? "Open Markdown preview (Mermaid & Math supported)"
                      : "Open file in Code Reader"
                  }
                  aria-label={
                    isMd()
                      ? `Preview ${props.section.filePath}`
                      : `Open ${props.section.filePath}`
                  }
                  class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-theme-border bg-theme-canvas text-theme-muted hover:text-theme-text hover:bg-theme-hover font-sans text-[11px] font-medium cursor-pointer transition-colors"
                >
                  <Show
                    when={isMd()}
                    fallback={<FileCode2 class="w-3 h-3 text-theme-accent" />}
                  >
                    <Eye class="w-3 h-3 text-theme-accent" />
                  </Show>
                  <span class="hidden sm:inline">
                    {isMd() ? "Preview" : "Open"}
                  </span>
                </span>
              );
            })()}
          </Show>
          <Show when={guard().isGuarded}>
            <span class="px-1.5 py-0.5 bg-theme-modified-bg text-theme-modified font-sans text-[10px] font-medium rounded">
              {guard().label} · {guard().lineCount.toLocaleString()} lines
            </span>
          </Show>
          <Show when={props.section.additions > 0}>
            <span class="px-1.5 py-0.5 bg-theme-added-bg text-theme-added font-semibold rounded">
              +{props.section.additions}
            </span>
          </Show>
          <Show when={props.section.deletions > 0}>
            <span class="px-1.5 py-0.5 bg-theme-deleted-bg text-theme-deleted font-semibold rounded">
              -{props.section.deletions}
            </span>
          </Show>
        </div>
      </button>

      {/* File Diff Content */}
      <Show when={!props.isCollapsed}>
        <Show
          when={!isBlocked()}
          fallback={
            <LargeDiffPlaceholder
              filePath={props.section.filePath}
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
            when={props.viewLayout === "inline"}
            fallback={
              <Show
                when={virtualize(splitRows().length)}
                fallback={
                  <div>
                    <For each={splitRows()}>{renderSplitRow}</For>
                  </div>
                }
              >
                <VirtualDiffRows
                  rows={splitRows()}
                  scrollElement={scrollElement}
                  rowKey={splitRowKey}
                  isPinned={isSplitHunk}
                  estimateSize={ESTIMATED_ROW_HEIGHT}
                >
                  {renderSplitRow}
                </VirtualDiffRows>
              </Show>
            }
          >
            <Show
              when={virtualize(visibleLines().length)}
              fallback={
                <div>
                  <For each={visibleLines()}>{renderInlineRow}</For>
                </div>
              }
            >
              <VirtualDiffRows
                rows={visibleLines()}
                scrollElement={scrollElement}
                rowKey={inlineRowKey}
                isPinned={isInlineHunk}
                estimateSize={ESTIMATED_ROW_HEIGHT}
              >
                {renderInlineRow}
              </VirtualDiffRows>
            </Show>
          </Show>
        </Show>
      </Show>
      <ContextMenu
        isOpen={contextMenu() !== null}
        x={contextMenu()?.x ?? 0}
        y={contextMenu()?.y ?? 0}
        onClose={() => setContextMenu(null)}
        items={
          contextMenu()
            ? buildDiffFileContextMenu({
                repoPath: props.repoPath,
                section: props.section,
                isWorkingTree: props.isWorkingTree,
                staged: props.staged,
                onOpenFile: props.onOpenFile,
              })
            : []
        }
      />
    </div>
  );
};
