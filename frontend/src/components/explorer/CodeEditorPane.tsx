import { createMemo, For, type Component } from "solid-js";
import { settingsStore } from "../../store/settingsStore";

interface CodeEditorPaneProps {
  value: string;
  onChange: (next: string) => void;
  onSave: () => void;
  disabled?: boolean;
}

export const CodeEditorPane: Component<CodeEditorPaneProps> = (props) => {
  let gutterRef: HTMLDivElement | undefined;
  let textareaRef: HTMLTextAreaElement | undefined;

  const lineNumbers = createMemo(() => {
    const count = Math.max(1, props.value.split(/\r?\n/).length);
    return Array.from({ length: count }, (_, i) => i + 1);
  });

  const handleScroll = () => {
    if (gutterRef && textareaRef) {
      gutterRef.scrollTop = textareaRef.scrollTop;
    }
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      props.onSave();
      return;
    }
    if (event.key === "Tab" && textareaRef) {
      event.preventDefault();
      const start = textareaRef.selectionStart;
      const end = textareaRef.selectionEnd;
      const before = props.value.slice(0, start);
      const after = props.value.slice(end);
      const next = `${before}  ${after}`;
      props.onChange(next);
      queueMicrotask(() => {
        if (textareaRef) {
          textareaRef.selectionStart = start + 2;
          textareaRef.selectionEnd = start + 2;
        }
      });
    }
  };

  const wordWrap = () => settingsStore.settings().wordWrap;

  return (
    <div class="flex min-h-0 flex-1 overflow-hidden bg-theme-canvas font-mono text-code">
      <div
        ref={gutterRef}
        aria-hidden="true"
        class="w-12 shrink-0 select-none overflow-hidden border-r border-theme-border bg-theme-surface/50 py-2 pr-2.5 text-right text-theme-muted tabular-nums leading-[1.6]"
      >
        <For each={lineNumbers()}>
          {(num) => <div class="h-[1.6em]">{num}</div>}
        </For>
      </div>
      <textarea
        ref={textareaRef}
        value={props.value}
        disabled={props.disabled}
        spellcheck={false}
        autocomplete="off"
        autocorrect="off"
        autocapitalize="off"
        onInput={(e) => props.onChange(e.currentTarget.value)}
        onScroll={handleScroll}
        onKeyDown={handleKeyDown}
        aria-label="File editor"
        class={`min-h-0 flex-1 resize-none border-0 bg-transparent px-3 py-2 font-mono text-code leading-[1.6] text-theme-text outline-none ${
          wordWrap() ? "whitespace-pre-wrap break-words" : "whitespace-pre overflow-x-auto"
        }`}
      />
    </div>
  );
};
