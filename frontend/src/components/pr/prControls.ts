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

export function prRelativeDate(value: string, nowMs = Date.now()): string {
  if (!value) return "";
  const ts = Date.parse(value);
  if (Number.isNaN(ts)) return "";
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  const d = new Date(ts);
  const sameYear = d.getFullYear() === new Date(nowMs).getFullYear();
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

export function prLabelColorHex(color: string): string | null {
  const clean = color.trim().replace(/^#/, "");
  return /^[0-9a-fA-F]{6}$/.test(clean) ? `#${clean}` : null;
}
