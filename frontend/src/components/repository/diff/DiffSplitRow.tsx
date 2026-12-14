import { Component, createMemo, type JSX } from "solid-js";
import type { ParsedLine } from "../../../utils/unifiedDiff";
import { highlightCode } from "../../../utils/syntaxHighlight";

interface DiffSplitRowProps {
  item: ParsedLine;
  filePath: string;
  wordWrap?: boolean;
  leftGutter?: JSX.Element;
  rightGutter?: JSX.Element;
}

export const DiffSplitRow: Component<DiffSplitRowProps> = (props) => {
  const item = () => props.item;
  const codeClass = () =>
    `min-w-0 flex-1 font-mono text-theme-text ${
      props.wordWrap === false
        ? "overflow-x-auto whitespace-pre"
        : "whitespace-pre-wrap [overflow-wrap:anywhere]"
    }`;

  const highlightedOld = createMemo(() => {
    if (item().type === "deletion") {
      return highlightCode(item().line.slice(1), props.filePath);
    }
    if (item().type === "context") {
      return highlightCode(item().line.slice(1), props.filePath);
    }
    return "";
  });

  const highlightedNew = createMemo(() => {
    if (item().type === "addition") {
      return highlightCode(item().line.slice(1), props.filePath);
    }
    if (item().type === "context") {
      return highlightCode(item().line.slice(1), props.filePath);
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
        {props.leftGutter}
        <span class="w-8 shrink-0 text-right text-theme-muted select-none mr-2 text-[10.5px]">
          {item().oldLineNo || ""}
        </span>
        <span class="mr-2 w-3 shrink-0 select-none">
          {item().type === "deletion" ? (
            <span class="text-theme-deleted font-bold">-</span>
          ) : (
            " "
          )}
        </span>
        <pre class={codeClass()} innerHTML={highlightedOld()} />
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
        {props.rightGutter}
        <span class="w-8 shrink-0 text-right text-theme-muted select-none mr-2 text-[10.5px]">
          {item().newLineNo || ""}
        </span>
        <span class="mr-2 w-3 shrink-0 select-none">
          {item().type === "addition" ? (
            <span class="text-theme-added font-bold">+</span>
          ) : (
            " "
          )}
        </span>
        <pre class={codeClass()} innerHTML={highlightedNew()} />
      </div>
    </div>
  );
};
