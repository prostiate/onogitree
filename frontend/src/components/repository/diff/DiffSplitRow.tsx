import { Component, createMemo, type JSX } from "solid-js";
import type { ParsedLine, SplitDiffRow } from "../../../utils/unifiedDiff";
import { highlightCode } from "../../../utils/syntaxHighlight";

interface DiffSplitRowProps {
  item?: ParsedLine;
  pair?: SplitDiffRow;
  filePath: string;
  wordWrap?: boolean;
  plainText?: boolean;
  leftGutter?: JSX.Element;
  rightGutter?: JSX.Element;
}

export const DiffSplitRow: Component<DiffSplitRowProps> = (props) => {
  const row = (): SplitDiffRow => {
    if (props.pair) return props.pair;
    const item = props.item;
    if (!item) {
      return { kind: "pair" };
    }
    if (item.type === "hunk" || item.type === "header") {
      return { kind: "single", line: item };
    }
    if (item.type === "deletion") {
      return { kind: "pair", left: item };
    }
    if (item.type === "addition") {
      return { kind: "pair", right: item };
    }
    return { kind: "pair", left: item, right: item };
  };

  const codeClass = () =>
    `min-w-0 flex-1 font-mono text-theme-text ${
      props.wordWrap === false
        ? "overflow-x-auto whitespace-pre"
        : "whitespace-pre-wrap [overflow-wrap:anywhere]"
    }`;

  const leftLine = () => {
    const r = row();
    return r.kind === "pair" ? r.left : undefined;
  };
  const rightLine = () => {
    const r = row();
    return r.kind === "pair" ? r.right : undefined;
  };

  const highlightedLeft = createMemo(() => {
    const l = leftLine();
    if (!l || props.plainText) return "";
    return highlightCode(l.line.slice(1), props.filePath);
  });

  const highlightedRight = createMemo(() => {
    const r = rightLine();
    if (!r || props.plainText) return "";
    // Avoid highlighting identical context lines twice.
    if (r === leftLine()) return highlightedLeft();
    return highlightCode(r.line.slice(1), props.filePath);
  });

  const single = () => {
    const r = row();
    return r.kind === "single" ? r.line : undefined;
  };

  if (single()?.type === "hunk") {
    return (
      <div
        data-hunk={single()!.id}
        class="px-4 py-1.5 bg-theme-accent-soft text-theme-text font-bold border-y border-theme-border text-[11px] select-none font-mono"
      >
        {single()!.line}
      </div>
    );
  }

  if (single()?.type === "header") {
    return (
      <div class="px-4 py-0.5 text-theme-muted bg-theme-surface break-all text-[11px] font-mono">
        {single()!.line}
      </div>
    );
  }

  const left = leftLine();
  const right = rightLine();

  return (
    <div class="grid grid-cols-2 divide-x divide-theme-border font-mono text-[12px] leading-5">
      {/* Left Column: Old Version */}
      <div
        class={`px-3 py-0.5 flex items-start ${
          left?.type === "deletion"
            ? "bg-theme-deleted-bg text-theme-text"
            : !left
              ? "bg-theme-surface/70 select-none"
              : "text-theme-text hover:bg-theme-hover"
        }`}
      >
        {props.leftGutter}
        <span class="w-8 shrink-0 text-right text-theme-muted select-none mr-2 text-[10.5px] tabular-nums">
          {left?.oldLineNo || ""}
        </span>
        <span class="mr-2 w-3 shrink-0 select-none">
          {left?.type === "deletion" ? (
            <span class="text-theme-deleted font-bold">-</span>
          ) : (
            " "
          )}
        </span>
        {props.plainText ? (
          <pre class={codeClass()}>{left ? left.line.slice(1) : ""}</pre>
        ) : (
          <pre class={codeClass()} innerHTML={highlightedLeft()} />
        )}
      </div>

      {/* Right Column: New Version */}
      <div
        class={`px-3 py-0.5 flex items-start ${
          right?.type === "addition"
            ? "bg-theme-added-bg text-theme-text"
            : !right
              ? "bg-theme-surface/70 select-none"
              : "text-theme-text hover:bg-theme-hover"
        }`}
      >
        {props.rightGutter}
        <span class="w-8 shrink-0 text-right text-theme-muted select-none mr-2 text-[10.5px] tabular-nums">
          {right?.newLineNo || ""}
        </span>
        <span class="mr-2 w-3 shrink-0 select-none">
          {right?.type === "addition" ? (
            <span class="text-theme-added font-bold">+</span>
          ) : (
            " "
          )}
        </span>
        {props.plainText ? (
          <pre class={codeClass()}>{right ? right.line.slice(1) : ""}</pre>
        ) : (
          <pre class={codeClass()} innerHTML={highlightedRight()} />
        )}
      </div>
    </div>
  );
};
