import { Component, createMemo } from "solid-js";
import { highlightCode } from "../../../utils/syntaxHighlight";

export interface ParsedLine {
  id: number;
  line: string;
  type: "header" | "hunk" | "addition" | "deletion" | "context";
  oldLineNo?: number;
  newLineNo?: number;
}

interface DiffInlineRowProps {
  item: ParsedLine;
  hunkNum: number;
  totalHunks: number;
  filePath: string;
}

export const DiffInlineRow: Component<DiffInlineRowProps> = (props) => {
  const item = () => props.item;

  const highlightedContent = createMemo(() => {
    const rawLine = item().line;
    if (item().type === "addition" || item().type === "deletion") {
      return highlightCode(rawLine.slice(1), props.filePath);
    }
    return highlightCode(rawLine, props.filePath);
  });

  if (item().type === "hunk") {
    return (
      <div
        data-hunk={item().id}
        class="px-4 py-1.5 bg-theme-accent-soft text-theme-text font-bold border-y border-theme-border text-[11px] select-none flex items-center justify-between font-mono"
      >
        <span>{item().line}</span>
        <span class="text-[10px] text-theme-muted font-normal">
          Hunk {props.hunkNum + 1} of {props.totalHunks}
        </span>
      </div>
    );
  }

  if (item().type === "addition") {
    return (
      <div class="px-3 py-0.5 bg-theme-added-bg text-theme-text border-l border-l-theme-added flex items-start hover:bg-theme-added-bg transition-colors font-mono text-[12px] leading-5">
        <span class="w-9 text-right text-theme-muted select-none mr-2 text-[10.5px]"></span>
        <span class="w-9 text-right text-theme-added select-none mr-3 text-[10.5px] font-bold">
          {item().newLineNo}
        </span>
        <span class="text-theme-added select-none mr-2 font-bold flex-shrink-0">
          +
        </span>
        <pre
          class="flex-1 whitespace-pre-wrap font-mono break-all text-theme-text"
          innerHTML={highlightedContent()}
        />
      </div>
    );
  }

  if (item().type === "deletion") {
    return (
      <div class="px-3 py-0.5 bg-theme-deleted-bg text-theme-text border-l border-l-theme-deleted flex items-start hover:bg-theme-deleted-bg transition-colors font-mono text-[12px] leading-5">
        <span class="w-9 text-right text-theme-deleted select-none mr-2 text-[10.5px] font-bold">
          {item().oldLineNo}
        </span>
        <span class="w-9 text-right text-theme-muted select-none mr-3 text-[10.5px]"></span>
        <span class="text-theme-deleted select-none mr-2 font-bold flex-shrink-0">
          -
        </span>
        <pre
          class="flex-1 whitespace-pre-wrap font-mono break-all text-theme-text"
          innerHTML={highlightedContent()}
        />
      </div>
    );
  }

  if (item().type === "header") {
    return (
      <div class="px-4 py-0.5 text-theme-muted bg-theme-surface break-all text-[11px] font-mono">
        {item().line}
      </div>
    );
  }

  return (
    <div class="px-3 py-0.5 text-theme-text hover:bg-theme-hover flex items-start font-mono text-[12px] leading-5">
      <span class="w-9 text-right text-theme-muted select-none mr-2 text-[10.5px]">
        {item().oldLineNo}
      </span>
      <span class="w-9 text-right text-theme-muted select-none mr-3 text-[10.5px]">
        {item().newLineNo}
      </span>
      <span class="select-none mr-2 opacity-20 flex-shrink-0"> </span>
      <pre
        class="flex-1 whitespace-pre-wrap font-mono break-all text-theme-text"
        innerHTML={highlightedContent()}
      />
    </div>
  );
};
