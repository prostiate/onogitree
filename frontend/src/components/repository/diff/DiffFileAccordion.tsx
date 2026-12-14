import { Component, For, Show } from "solid-js";
import { ChevronRight, ChevronDown } from "lucide-solid";
import { ParsedLine } from "./DiffInlineRow";
import { DiffInlineRow } from "./DiffInlineRow";
import { DiffSplitRow } from "./DiffSplitRow";
import { FileIcon } from "../../common/FileIcon";

export interface FileDiffSection {
  id: string;
  filePath: string;
  lines: ParsedLine[];
  additions: number;
  deletions: number;
}

interface DiffFileAccordionProps {
  section: FileDiffSection;
  isCollapsed: boolean;
  viewLayout: "inline" | "split";
  onToggleCollapse: () => void;
}

export const DiffFileAccordion: Component<DiffFileAccordionProps> = (props) => {
  const hunks = () => props.section.lines.filter((l) => l.type === "hunk");

  return (
    <div
      class="rounded border border-theme-border overflow-hidden bg-theme-canvas"
      style={{
        "content-visibility": "auto",
        "contain-intrinsic-size": "0 38px",
      }}
    >
      {/* File Accordion Header */}
      <button
        type="button"
        aria-expanded={!props.isCollapsed}
        onClick={props.onToggleCollapse}
        class="w-full px-3 py-1.5 bg-theme-surface hover:bg-theme-hover border-b border-theme-border flex items-center justify-between gap-2 cursor-pointer select-none text-left focus-visible:outline-offset-[-2px]"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <Show
            when={!props.isCollapsed}
            fallback={<ChevronRight class="w-4 h-4 text-gray-400" />}
          >
            <ChevronDown class="w-4 h-4 text-indigo-400" />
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
            <div class="divide-y divide-theme-border">
              <For each={props.section.lines}>
                {(item) => (
                  <DiffSplitRow item={item} filePath={props.section.filePath} />
                )}
              </For>
            </div>
          }
        >
          <div class="divide-y divide-theme-border">
            <For each={props.section.lines}>
              {(item) => (
                <DiffInlineRow
                  item={item}
                  hunkNum={hunks().findIndex((h) => h.id === item.id)}
                  totalHunks={hunks().length}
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
