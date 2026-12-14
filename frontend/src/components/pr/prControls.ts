export const prButton =
  "inline-flex min-h-7 items-center justify-center gap-1.5 rounded border border-theme-control-border px-2.5 py-1 text-meta font-medium text-theme-text enabled:cursor-pointer enabled:hover:bg-theme-hover disabled:opacity-50";

export const prPrimary =
  "inline-flex min-h-7 items-center justify-center gap-1.5 rounded bg-theme-accent px-2.5 py-1 text-meta font-semibold text-theme-on-accent enabled:cursor-pointer enabled:hover:brightness-95 disabled:opacity-50";

export const prField =
  "block w-full rounded border border-theme-control-border bg-theme-canvas px-2.5 py-2 text-row text-theme-text placeholder:text-theme-muted";

export const prCheckbox =
  "size-3.5 shrink-0 cursor-pointer accent-theme-accent disabled:cursor-default";

export function prErrorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function prDate(value: string): string {
  return value
    ? new Date(value).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "";
}
