import { createEffect, createSignal, Show, type Component } from "solid-js";

export type ExplorerPromptKind = "new-file" | "new-folder" | "rename";

export interface ExplorerPromptState {
  kind: ExplorerPromptKind;
  repoPath: string;
  baseDir: string;
  targetPath?: string;
  isDir?: boolean;
  initialValue: string;
}

interface ExplorerPathModalProps {
  state: ExplorerPromptState | null;
  onClose: () => void;
  onSubmit: (state: ExplorerPromptState, value: string) => Promise<void>;
}

const TITLES: Record<ExplorerPromptKind, string> = {
  "new-file": "New File",
  "new-folder": "New Folder",
  rename: "Rename",
};

export const ExplorerPathModal: Component<ExplorerPathModalProps> = (props) => {
  const [value, setValue] = createSignal("");
  const [error, setError] = createSignal("");
  const [submitting, setSubmitting] = createSignal(false);
  let inputRef: HTMLInputElement | undefined;

  createEffect(() => {
    const s = props.state;
    if (s) {
      setValue(s.initialValue);
      setError("");
      setSubmitting(false);
      queueMicrotask(() => {
        inputRef?.focus();
        if (s.kind === "rename" && inputRef) {
          const val = s.initialValue;
          const lastSlash = val.lastIndexOf("/");
          const lastDot = val.lastIndexOf(".");
          const selStart = lastSlash >= 0 ? lastSlash + 1 : 0;
          const selEnd = lastDot > selStart ? lastDot : val.length;
          inputRef.setSelectionRange(selStart, selEnd);
        }
      });
    }
  });

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    const s = props.state;
    if (!s || submitting()) return;
    const trimmed = value().trim();
    if (!trimmed) {
      setError("Path cannot be empty.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await props.onSubmit(s, trimmed);
      props.onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Show when={props.state}>
      {(s) => (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={TITLES[s().kind]}
          class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !submitting()) props.onClose();
          }}
        >
          <form
            onSubmit={(e) => void handleSubmit(e)}
            class="w-full max-w-md space-y-3 rounded-xl border border-theme-border bg-theme-elevated p-4 text-theme-text shadow-2xl"
          >
            <h3 class="text-title font-semibold">{TITLES[s().kind]}</h3>
            <Show when={s().kind !== "rename" && s().baseDir}>
              <p class="truncate font-mono text-meta text-theme-muted">
                In {s().baseDir}/
              </p>
            </Show>
            <input
              ref={inputRef}
              type="text"
              value={value()}
              disabled={submitting()}
              spellcheck={false}
              placeholder={
                s().kind === "new-folder"
                  ? "folder/subfolder"
                  : "path/to/file.ts"
              }
              onInput={(e) => setValue(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && !submitting()) {
                  e.preventDefault();
                  props.onClose();
                }
              }}
              class="w-full rounded border border-theme-control-border bg-theme-canvas px-2.5 py-1.5 font-mono text-row text-theme-text outline-none focus:border-theme-accent"
            />
            <Show when={error()}>
              <p role="alert" class="break-words text-meta text-theme-deleted">
                {error()}
              </p>
            </Show>
            <div class="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={submitting()}
                onClick={props.onClose}
                class="cursor-pointer rounded border border-theme-control-border bg-theme-surface px-3 py-1 text-meta text-theme-muted hover:bg-theme-hover hover:text-theme-text disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting() || !value().trim()}
                class="cursor-pointer rounded bg-theme-accent px-3 py-1 text-meta font-semibold text-theme-on-accent hover:opacity-90 disabled:opacity-50"
              >
                {submitting() ? "Saving…" : "Confirm"}
              </button>
            </div>
          </form>
        </div>
      )}
    </Show>
  );
};
