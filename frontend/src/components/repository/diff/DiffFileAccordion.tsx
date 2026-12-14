import { Component, createMemo, For, Show } from "solid-js";
import { ChevronRight, ChevronDown } from "lucide-solid";
import {
  pairSplitDiffRows,
  type FileDiffSection,
} from "../../../utils/unifiedDiff";
import { DiffInlineRow } from "./DiffInlineRow";
import { DiffSplitRow } from "./DiffSplitRow";
import { FileIcon } from "../../common/FileIcon";

interface DiffFileAccordionProps {
  section: FileDiffSection;
  isCollapsed: boolean;
  viewLayout: "inline" | "split";
  onToggleCollapse: () => void;
}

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
  const visibleLines = createMemo(() =>
    props.section.lines.filter((l) => !isNoiseHeader(l.line, l.type)),
  );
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
  const splitRows = createMemo(() =>
    props.viewLayout === "split" ? pairSplitDiffRows(visibleLines()) : [],
  );

  return (
    <div class="rounded border border-theme-border overflow-clip bg-theme-canvas">
      {/* Sticky File Accordion Header */}
      <button
        type="button"
        aria-expanded={!props.isCollapsed}
        onClick={props.onToggleCollapse}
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
          <span class="font-semibold text-theme-text text-meta font-mono truncate">
            {props.section.filePath}
          </span>
        </div>

        <div class="flex items-center gap-2 font-mono text-[11px] tabular-nums flex-shrink-0">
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
          when={props.viewLayout === "inline"}
          fallback={
            <div>
              <For each={splitRows()}>
                {(pair) => (
                  <DiffSplitRow pair={pair} filePath={props.section.filePath} />
                )}
              </For>
            </div>
          }
        >
          <div>
            <For each={visibleLines()}>
              {(item) => (
                <DiffInlineRow
                  item={item}
                  hunkNum={hunkMeta().indexById.get(item.id) ?? 0}
                  totalHunks={hunkMeta().total}
                  filePath={props.section.filePath}
                />
              )}
            </For>
          </div>
        </Show>
      </Show>
    </div>
  );
};
