import { createVirtualizer } from "@tanstack/solid-virtual";
import {
  createEffect,
  createMemo,
  For,
  on,
  onMount,
  Show,
  type Component,
} from "solid-js";
import { settingsStore } from "../../store/settingsStore";
import { highlightCode } from "../../utils/syntaxHighlight";

interface CodeReaderLinesProps {
  lines: readonly string[];
  path: string;
  matches: readonly number[];
  activeLine: number | undefined;
}

const CodeLine: Component<{ line: string; path: string }> = (props) => {
  const highlighted = createMemo(() => highlightCode(props.line, props.path));
  return (
    <code class="block min-w-0 px-3 [tab-size:4]" innerHTML={highlighted()} />
  );
};

export const CodeReaderLines: Component<CodeReaderLinesProps> = (props) => {
  let viewport: HTMLDivElement | undefined;
  const wrap = () => settingsStore.settings().wordWrap;
  const fontSize = () => settingsStore.settings().monoFontSize;
  const font = () => settingsStore.settings().monoFont;
  const rowHeight = () => Math.ceil(fontSize() * 1.55);
  const matches = createMemo(() => new Set(props.matches));
  const columns = () =>
    `${String(props.lines.length).length + 3}ch minmax(0, 1fr)`;

  const virtualizer = createVirtualizer<HTMLDivElement, HTMLDivElement>({
    get count() {
      return props.lines.length;
    },
    estimateSize: rowHeight,
    getScrollElement: () => viewport ?? null,
    overscan: 16,
  });

  createEffect(
    on([wrap, fontSize, font], () => virtualizer.measure(), { defer: true }),
  );
  createEffect(
    on(
      () => props.activeLine,
      (line) => {
        if (line !== undefined)
          virtualizer.scrollToIndex(line, { align: "center" });
      },
    ),
  );

  const items = () => virtualizer.getVirtualItems();
  const topSpace = () => items()[0]?.start ?? 0;
  const bottomSpace = () => {
    const last = items().at(-1);
    return last ? Math.max(0, virtualizer.getTotalSize() - last.end) : 0;
  };

  return (
    <div
      ref={viewport}
      tabIndex={0}
      role="region"
      aria-label="File contents"
      class="min-h-0 flex-1 overflow-auto focus-visible:-outline-offset-2"
    >
      <Show
        when={props.lines.length}
        fallback={
          <p class="px-4 py-3 text-row text-theme-muted">This file is empty.</p>
        }
      >
        <div
          class="w-full font-mono text-code"
          style={{
            "padding-top": `${topSpace()}px`,
            "padding-bottom": `${bottomSpace()}px`,
          }}
        >
          <For each={items()}>
            {(item) => {
              let row!: HTMLDivElement;
              // Solid sets dynamic attributes after the ref callback.
              onMount(() => virtualizer.measureElement(row));
              return (
                <div
                  data-index={item.index}
                  ref={row}
                  class="grid"
                  classList={{
                    "bg-theme-accent-soft": props.activeLine === item.index,
                    "bg-theme-modified-bg":
                      props.activeLine !== item.index &&
                      matches().has(item.index),
                    "whitespace-pre-wrap [overflow-wrap:anywhere]": wrap(),
                    "whitespace-pre": !wrap(),
                  }}
                  style={{
                    "grid-template-columns": columns(),
                    "min-height": `${rowHeight()}px`,
                  }}
                >
                  <span
                    aria-hidden="true"
                    class="sticky left-0 z-[1] select-none whitespace-nowrap border-r border-theme-border bg-theme-surface px-[1ch] text-right tabular-nums text-theme-muted"
                  >
                    {item.index + 1}
                  </span>
                  <div class="min-w-0 select-text">
                    <CodeLine
                      line={props.lines[item.index] ?? ""}
                      path={props.path}
                    />
                  </div>
                </div>
              );
            }}
          </For>
        </div>
      </Show>
    </div>
  );
};
