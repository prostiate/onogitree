export const DEFAULT_ACTIVITY_RAIL_ORDER = [
  "git",
  "prs",
  "explorer",
  "search",
] as const;

export type ActivityRailId = (typeof DEFAULT_ACTIVITY_RAIL_ORDER)[number];

const ACTIVITY_RAIL_SET = new Set<string>(DEFAULT_ACTIVITY_RAIL_ORDER);

export function normalizeActivityRailOrder(input: unknown): ActivityRailId[] {
  const result: ActivityRailId[] = [];
  const seen = new Set<ActivityRailId>();
  if (Array.isArray(input)) {
    for (const item of input) {
      if (typeof item === "string" && ACTIVITY_RAIL_SET.has(item)) {
        const id = item as ActivityRailId;
        if (!seen.has(id)) {
          seen.add(id);
          result.push(id);
        }
      }
    }
  }
  for (const id of DEFAULT_ACTIVITY_RAIL_ORDER) {
    if (!seen.has(id)) {
      result.push(id);
    }
  }
  return result;
}

export function reorderActivityRail(
  order: readonly ActivityRailId[],
  fromId: ActivityRailId,
  toId: ActivityRailId,
): ActivityRailId[] {
  if (fromId === toId) return [...order];
  const fromIndex = order.indexOf(fromId);
  const toIndex = order.indexOf(toId);
  if (fromIndex < 0 || toIndex < 0) return [...order];
  const next = [...order];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/**
 * Concrete OS font stacks matching T3 Code's appearanceFonts.ts approach so
 * interface and monospace typography resolve crisply across Linux, macOS, and Windows.
 */
export const DEFAULT_SANS_FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "Inter Variable", Inter, "Segoe UI", system-ui, sans-serif';

export const DEFAULT_CODE_FONT_STACK =
  '"SF Mono", "SFMono-Regular", Menlo, Consolas, "JetBrains Mono", "Liberation Mono", monospace';

export const UI_FONT_PRESETS = [
  "System Default",
  "Inter Variable",
  "Inter",
  "Segoe UI",
  "SF Pro Text",
] as const;

export const MONO_FONT_PRESETS = [
  "System Mono",
  "JetBrains Mono",
  "Fira Code",
  "Liberation Mono",
  "Cascadia Code",
  "SF Mono",
] as const;

const GENERIC_FONT_FAMILIES = new Set([
  "serif",
  "sans-serif",
  "monospace",
  "cursive",
  "fantasy",
  "system-ui",
  "ui-sans-serif",
  "ui-serif",
  "ui-monospace",
  "ui-rounded",
  "-apple-system",
  "blinkmacsystemfont",
]);

export function quoteFontFamilyName(rawName: string): string {
  const cleaned = rawName
    .replace(/[;{}<>]/g, "")
    .replace(/^['"]+|['"]+$/g, "")
    .trim();
  if (!cleaned) return "";
  if (GENERIC_FONT_FAMILIES.has(cleaned.toLowerCase())) {
    return cleaned;
  }
  if (/^[a-zA-Z0-9_-]+$/.test(cleaned)) {
    return cleaned;
  }
  return `"${cleaned.replace(/"/g, '\\"')}"`;
}

export function buildAppearanceFontStack(
  customOrPreset: string,
  fallbackStack: string,
): string {
  const trimmed = customOrPreset.trim();
  if (
    !trimmed ||
    trimmed === "System Default" ||
    trimmed === "System Mono" ||
    trimmed === "system-ui"
  ) {
    return fallbackStack;
  }
  const parts = trimmed
    .split(",")
    .map((part) => quoteFontFamilyName(part))
    .filter(Boolean);
  if (parts.length === 0) return fallbackStack;
  return `${parts.join(", ")}, ${fallbackStack}`;
}

const CUSTOM_CSS_STYLE_ID = "onogitree-custom-css";

export function applyCustomCss(css: string): void {
  if (typeof document === "undefined") return;
  const trimmed = css.trim();
  let el = document.getElementById(CUSTOM_CSS_STYLE_ID);
  if (!trimmed) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement("style");
    el.id = CUSTOM_CSS_STYLE_ID;
    document.head.appendChild(el);
  }
  el.textContent = trimmed;
}
