import { Component, createMemo } from "solid-js";
import { ParsedLine } from "./DiffInlineRow";
import { highlightCode } from "../../../utils/syntaxHighlight";

interface DiffSplitRowProps {
  item: ParsedLine;
  filePath: string;
}

export const DiffSplitRow: Component<DiffSplitRowProps> = (props) => {
  const item = () => props.item;

  const highlightedOld = createMemo(() => {
    if (item().type === "deletion") {
      return highlightCode(item().line.slice(1), props.filePath);
    }
    if (item().type === "context") {
      return highlightCode(item().line, props.filePath);
    }
    return "";
  });

  const highlightedNew = createMemo(() => {
    if (item().type === "addition") {
      return highlightCode(item().line.slice(1), props.filePath);
    }
    if (item().type === "context") {
      return highlightCode(item().line, props.filePath);
    }
    return "";
  });

  if (item().type === "hunk") {
    return (
      <div
        data-hunk={item().id}
        class="px-4 py-1.5 bg-theme-accent-soft text-theme-text font-bold border-y border-theme-border text-[11px] select-none font-mono"
      >
        {item().line}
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
    <div class="grid grid-cols-2 divide-x divide-theme-border font-mono text-[12px] leading-5">
      {/* Left Column: Old Version */}
      <div
        class={`px-3 py-0.5 flex items-start ${
          item().type === "deletion"
            ? "bg-theme-deleted-bg text-theme-text hover:bg-theme-deleted-bg"
            : item().type === "addition"
              ? "bg-theme-surface select-none"
              : "text-theme-text hover:bg-theme-hover"
        }`}
      >
        <span class="w-8 text-right text-theme-muted select-none mr-2 text-[10.5px]">
          {item().oldLineNo || ""}
        </span>
        <span class="mr-2 select-none flex-shrink-0">
          {item().type === "deletion" ? (
            <span class="text-theme-deleted font-bold">-</span>
          ) : (
            " "
          )}
        </span>
        <pre
          class="flex-1 whitespace-pre-wrap font-mono break-all text-theme-text"
          innerHTML={highlightedOld()}
        />
      </div>

      {/* Right Column: New Version */}
      <div
        class={`px-3 py-0.5 flex items-start ${
          item().type === "addition"
            ? "bg-theme-added-bg text-theme-text hover:bg-theme-added-bg"
            : item().type === "deletion"
              ? "bg-theme-surface select-none"
              : "text-theme-text hover:bg-theme-hover"
        }`}
      >
        <span class="w-8 text-right text-theme-muted select-none mr-2 text-[10.5px]">
          {item().newLineNo || ""}
        </span>
        <span class="mr-2 select-none flex-shrink-0">
          {item().type === "addition" ? (
            <span class="text-theme-added font-bold">+</span>
          ) : (
            " "
          )}
        </span>
        <pre
          class="flex-1 whitespace-pre-wrap font-mono break-all text-theme-text"
          innerHTML={highlightedNew()}
        />
      </div>
    </div>
  );
};
