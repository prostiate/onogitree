import { Component, createMemo, type JSX } from "solid-js";
import { highlightCode } from "../../../utils/syntaxHighlight";

import type { ParsedLine } from "../../../utils/unifiedDiff";

interface DiffInlineRowProps {
  item: ParsedLine;
  hunkNum: number;
  totalHunks: number;
  filePath: string;
  wordWrap?: boolean;
  plainText?: boolean;
  leftGutter?: JSX.Element;
  rightGutter?: JSX.Element;
}

export const DiffInlineRow: Component<DiffInlineRowProps> = (props) => {
  const item = () => props.item;
  const codeClass = () =>
    `min-w-0 flex-1 font-mono text-theme-text ${
      props.wordWrap === false
        ? "overflow-x-auto whitespace-pre"
        : "whitespace-pre-wrap [overflow-wrap:anywhere]"
    }`;

  const rawCode = () => {
    const rawLine = item().line;
    if (
      item().type === "addition" ||
      item().type === "deletion" ||
      item().type === "context"
    ) {
      return rawLine.slice(1);
    }
    return rawLine;
  };

  const highlightedContent = createMemo(() => {
    if (props.plainText) return "";
    return highlightCode(rawCode(), props.filePath);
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
        {props.leftGutter}
        <span class="w-9 shrink-0 text-right text-theme-muted select-none mr-2 text-[10.5px]"></span>
        {props.rightGutter}
        <span class="w-9 shrink-0 text-right text-theme-added select-none mr-3 text-[10.5px] font-bold">
          {item().newLineNo}
        </span>
        <span class="w-3 shrink-0 select-none mr-2 text-theme-added font-bold">
          +
        </span>
        {props.plainText ? (
          <pre class={codeClass()}>{rawCode()}</pre>
        ) : (
          <pre class={codeClass()} innerHTML={highlightedContent()} />
        )}
      </div>
    );
  }

  if (item().type === "deletion") {
    return (
      <div class="px-3 py-0.5 bg-theme-deleted-bg text-theme-text border-l border-l-theme-deleted flex items-start hover:bg-theme-deleted-bg transition-colors font-mono text-[12px] leading-5">
        {props.leftGutter}
        <span class="w-9 shrink-0 text-right text-theme-deleted select-none mr-2 text-[10.5px] font-bold">
          {item().oldLineNo}
        </span>
        {props.rightGutter}
        <span class="w-9 shrink-0 text-right text-theme-muted select-none mr-3 text-[10.5px]"></span>
        <span class="w-3 shrink-0 select-none mr-2 text-theme-deleted font-bold">
          -
        </span>
        {props.plainText ? (
          <pre class={codeClass()}>{rawCode()}</pre>
        ) : (
          <pre class={codeClass()} innerHTML={highlightedContent()} />
        )}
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
    <div class="border-l border-transparent px-3 py-0.5 text-theme-text hover:bg-theme-hover flex items-start font-mono text-[12px] leading-5">
      {props.leftGutter}
      <span class="w-9 shrink-0 text-right text-theme-muted select-none mr-2 text-[10.5px]">
        {item().oldLineNo}
      </span>
      {props.rightGutter}
      <span class="w-9 shrink-0 text-right text-theme-muted select-none mr-3 text-[10.5px]">
        {item().newLineNo}
      </span>
      <span class="w-3 shrink-0 mr-2" aria-hidden="true" />
      <pre class={codeClass()} innerHTML={highlightedContent()} />
    </div>
  );
};
