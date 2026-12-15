import { Component, Show } from "solid-js";
import { AlertTriangle, Eye } from "../../../icons";
import type { LargeDiffGuardInfo } from "../../../utils/largeDiffGuard";

interface LargeDiffPlaceholderProps {
  filePath: string;
  guard: LargeDiffGuardInfo;
  confirming: boolean;
  onRequestLoad: () => void;
  onConfirmLoad: () => void;
  onCancelConfirm: () => void;
}

export const LargeDiffPlaceholder: Component<LargeDiffPlaceholderProps> = (
  props,
) => {
  const formattedLines = () => props.guard.lineCount.toLocaleString();
  const titleText = () => {
    if (props.guard.reason === "lockfile") {
      return "Lockfile diff hidden by default";
    }
    if (props.guard.reason === "generated") {
      return "Generated file diff hidden by default";
    }
    return "Large diff hidden to keep the UI fast";
  };

  return (
    <div class="flex flex-col items-center justify-center gap-2.5 bg-theme-surface px-4 py-6 text-center select-none">
      <div class="flex items-center gap-2 text-meta font-semibold text-theme-text">
        <AlertTriangle
          class="size-4 shrink-0 text-theme-modified"
          aria-hidden="true"
        />
        <span>{titleText()}</span>
      </div>

      <p class="max-w-md text-meta text-theme-muted">
        <span class="font-mono text-theme-text">{props.filePath}</span> has{" "}
        <span class="font-mono font-semibold tabular-nums text-theme-text">
          {formattedLines()}
        </span>{" "}
        diff lines.
      </p>

      <Show
        when={props.confirming}
        fallback={
          <button
            type="button"
            onClick={props.onRequestLoad}
            class="mt-1 inline-flex items-center gap-1.5 rounded border border-theme-control-border bg-theme-canvas px-3 py-1.5 text-meta font-medium text-theme-text hover:bg-theme-hover cursor-pointer transition-colors"
          >
            <Eye class="size-3.5 text-theme-muted" aria-hidden="true" />
            <span>Load diff</span>
          </button>
        }
      >
        <div class="mt-1 flex flex-col items-center gap-2">
          <p class="text-[11px] font-medium text-theme-modified">
            Are you sure? Rendering {formattedLines()} lines may briefly slow
            the UI.
          </p>
          <div class="flex items-center gap-2">
            <button
              type="button"
              onClick={props.onConfirmLoad}
              class="inline-flex items-center gap-1.5 rounded bg-theme-accent px-3 py-1.5 text-meta font-semibold text-theme-on-accent hover:opacity-90 cursor-pointer transition-opacity"
            >
              <span>Confirm: Render {formattedLines()} lines</span>
            </button>
            <button
              type="button"
              onClick={props.onCancelConfirm}
              class="inline-flex items-center rounded border border-theme-control-border bg-theme-canvas px-2.5 py-1.5 text-meta text-theme-muted hover:bg-theme-hover hover:text-theme-text cursor-pointer transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      </Show>
    </div>
  );
};
