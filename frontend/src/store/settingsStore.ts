import { createRoot, createSignal, onCleanup } from "solid-js";
import { isRepoSortMode, type RepoSortMode } from "../utils/repoSort";
import {
  formatComboForDisplay,
  getEffectiveCombo,
  type KeybindingId,
} from "../utils/keybindings";
import {
  DEFAULT_ACTIVITY_RAIL_ORDER,
  DEFAULT_CODE_FONT_STACK,
  DEFAULT_SANS_FONT_STACK,
  applyCustomCss,
  buildAppearanceFontStack,
  normalizeActivityRailOrder,
  type ActivityRailId,
} from "../utils/appearanceFonts";

export type ThemeAppearance = "dark" | "light" | "system";
export type SidebarSide = "right" | "left";
export type UiFontFamily = string;
export type MonoFontFamily = string;

const DARK_ACCENT = "#8cc6ef";
const LIGHT_ACCENT = "#195680";

export const THEME_PRESETS = {
  "t3-code": {
    label: "T3 Code",
    dark: { canvas: "#17171a", accent: "#a78bfa" },
    light: { canvas: "#f8f7f4", accent: "#6d28d9" },
  },
  ocean: {
    label: "Ocean",
    dark: { canvas: "#211f1d", accent: DARK_ACCENT },
    light: { canvas: "#f6f1e8", accent: LIGHT_ACCENT },
  },
  carbon: {
    label: "Carbon",
    dark: { canvas: "#21201f", accent: DARK_ACCENT },
    light: { canvas: "#f4f0ea", accent: LIGHT_ACCENT },
  },
  "warm-sand": {
    label: "Warm Sand",
    dark: { canvas: "#29231e", accent: DARK_ACCENT },
    light: { canvas: "#f4edde", accent: LIGHT_ACCENT },
  },
  grove: {
    label: "Grove",
    dark: { canvas: "#1b221e", accent: "#7fd4a8" },
    light: { canvas: "#f1f5f1", accent: "#1e6b48" },
  },
  ember: {
    label: "Ember",
    dark: { canvas: "#241d1c", accent: "#f0a07a" },
    light: { canvas: "#f7f1ec", accent: "#a3431c" },
  },
  slate: {
    label: "Slate",
    dark: { canvas: "#232429", accent: DARK_ACCENT },
    light: { canvas: "#f1efe9", accent: LIGHT_ACCENT },
  },
} as const;

export type ThemePresetId = keyof typeof THEME_PRESETS;

interface WorkflowSettings {
  autoFetchInterval: string;
  workerConcurrency: number;
  skipDirtyByDefault: boolean;
  diffViewLayout: "inline" | "split";
  diffCollapseUnchanged: boolean;
  commitFilesViewMode: "tree" | "list";
  uncommittedChangesViewMode: "tree" | "list";
  commitHistoryViewMode: "graph" | "list";
  repoSortMode: RepoSortMode;
}

export interface AppSettings extends WorkflowSettings {
  themeMode: ThemeAppearance;
  themePreset: ThemePresetId;
  sidebarSide: SidebarSide;
  activityRailOrder: ActivityRailId[];
  uiFont: UiFontFamily;
  monoFont: MonoFontFamily;
  uiFontSize: number;
  monoFontSize: number;
  fontSmoothing: boolean;
  contrastPercent: number;
  wordWrap: boolean;
  customCss: string;
  keybindings: Record<string, string>;
}

const DEFAULT_SETTINGS: AppSettings = {
  themeMode: "dark",
  themePreset: "ocean",
  sidebarSide: "right",
  activityRailOrder: [...DEFAULT_ACTIVITY_RAIL_ORDER],
  uiFont: "Inter Variable",
  monoFont: "Liberation Mono",
  uiFontSize: 16,
  monoFontSize: 13,
  fontSmoothing: true,
  contrastPercent: 100,
  wordWrap: true,
  customCss: "",
  autoFetchInterval: "10m",
  workerConcurrency: 6,
  skipDirtyByDefault: true,
  diffViewLayout: "inline",
  diffCollapseUnchanged: true,
  commitFilesViewMode: "tree",
  uncommittedChangesViewMode: "tree",
  commitHistoryViewMode: "graph",
  repoSortMode: "last-modified",
  keybindings: {},
};

const STORAGE_KEY = "onogitree_settings_v3";
const LEGACY_STORAGE_KEY = "onogitree_settings_v2";

function readSettings(key: string): Record<string, unknown> | undefined {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return undefined;
    const data: unknown = JSON.parse(raw);
    if (data && typeof data === "object" && !Array.isArray(data)) {
      return data as Record<string, unknown>;
    }
  } catch {
    // Storage can be unavailable or contain invalid JSON.
  }
  return undefined;
}

function saveSettings(settings: AppSettings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Preferences still apply for the current session.
  }
}

function readWorkflowSettings(data: Record<string, unknown>): WorkflowSettings {
  return {
    autoFetchInterval:
      typeof data.autoFetchInterval === "string"
        ? data.autoFetchInterval
        : DEFAULT_SETTINGS.autoFetchInterval,
    workerConcurrency: positiveNumber(
      data.workerConcurrency,
      DEFAULT_SETTINGS.workerConcurrency,
    ),
    skipDirtyByDefault: readBoolean(
      data.skipDirtyByDefault,
      DEFAULT_SETTINGS.skipDirtyByDefault,
    ),
    diffViewLayout: data.diffViewLayout === "split" ? "split" : "inline",
    diffCollapseUnchanged: readBoolean(
      data.diffCollapseUnchanged,
      DEFAULT_SETTINGS.diffCollapseUnchanged,
    ),
    commitFilesViewMode: data.commitFilesViewMode === "list" ? "list" : "tree",
    uncommittedChangesViewMode:
      data.uncommittedChangesViewMode === "list" ? "list" : "tree",
    commitHistoryViewMode:
      data.commitHistoryViewMode === "list" ? "list" : "graph",
    repoSortMode: isRepoSortMode(data.repoSortMode)
      ? data.repoSortMode
      : DEFAULT_SETTINGS.repoSortMode,
  };
}

function readBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function positiveNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : fallback;
}

function clampContrast(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(125, Math.max(100, value))
    : DEFAULT_SETTINGS.contrastPercent;
}

function isKey<T extends string>(
  value: unknown,
  options: Record<T, unknown>,
): value is T {
  return typeof value === "string" && Object.hasOwn(options, value);
}

function readKeybindings(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const result: Record<string, string> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (typeof v === "string") result[k] = v;
  }
  return result;
}

function loadSettings(): AppSettings {
  const saved = readSettings(STORAGE_KEY);
  if (saved) {
    return {
      ...readWorkflowSettings(saved),
      themeMode:
        saved.themeMode === "light" || saved.themeMode === "system"
          ? saved.themeMode
          : DEFAULT_SETTINGS.themeMode,
      themePreset: isKey(saved.themePreset, THEME_PRESETS)
        ? saved.themePreset
        : DEFAULT_SETTINGS.themePreset,
      sidebarSide: saved.sidebarSide === "left" ? "left" : "right",
      activityRailOrder: normalizeActivityRailOrder(saved.activityRailOrder),
      uiFont:
        typeof saved.uiFont === "string" && saved.uiFont.trim()
          ? saved.uiFont.trim()
          : DEFAULT_SETTINGS.uiFont,
      monoFont:
        typeof saved.monoFont === "string" && saved.monoFont.trim()
          ? saved.monoFont.trim()
          : DEFAULT_SETTINGS.monoFont,
      uiFontSize: positiveNumber(saved.uiFontSize, DEFAULT_SETTINGS.uiFontSize),
      monoFontSize: positiveNumber(
        saved.monoFontSize,
        DEFAULT_SETTINGS.monoFontSize,
      ),
      fontSmoothing: readBoolean(
        saved.fontSmoothing,
        DEFAULT_SETTINGS.fontSmoothing,
      ),
      contrastPercent: clampContrast(saved.contrastPercent),
      wordWrap: readBoolean(saved.wordWrap, DEFAULT_SETTINGS.wordWrap),
      customCss: typeof saved.customCss === "string" ? saved.customCss : "",
      keybindings: readKeybindings(saved.keybindings),
    };
  }

  const legacy = readSettings(LEGACY_STORAGE_KEY);
  if (!legacy) return DEFAULT_SETTINGS;

  const migrated = { ...DEFAULT_SETTINGS, ...readWorkflowSettings(legacy) };
  saveSettings(migrated);
  return migrated;
}

function createSettingsStore() {
  const [settings, setSettings] = createSignal<AppSettings>(loadSettings());
  const systemTheme =
    typeof window !== "undefined"
      ? window.matchMedia?.("(prefers-color-scheme: dark)")
      : undefined;
  const [systemPrefersDark, setSystemPrefersDark] = createSignal<boolean>(
    systemTheme?.matches !== false,
  );

  function resolveMode(mode: ThemeAppearance): "dark" | "light" {
    if (mode !== "system") return mode;
    return systemPrefersDark() ? "dark" : "light";
  }

  function applyAppearance(next: AppSettings) {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    const mode = resolveMode(next.themeMode);
    root.classList.toggle("theme-dark", mode === "dark");
    root.classList.toggle("theme-light", mode === "light");
    root.dataset.preset = next.themePreset;

    const uiFont = buildAppearanceFontStack(
      next.uiFont,
      DEFAULT_SANS_FONT_STACK,
    );
    const monoFont = buildAppearanceFontStack(
      next.monoFont,
      DEFAULT_CODE_FONT_STACK,
    );
    root.style.setProperty("--ui-font", uiFont);
    root.style.setProperty("--font-sans", uiFont);
    root.style.setProperty("--mono-font", monoFont);
    root.style.setProperty("--font-mono", monoFont);
    root.style.setProperty("--ui-font-size", `${next.uiFontSize}px`);
    root.style.setProperty("--mono-font-size", `${next.monoFontSize}px`);
    root.style.setProperty("--font-size-code", `${next.monoFontSize}px`);
    root.style.setProperty(
      "--contrast-scale",
      String(next.contrastPercent / 100),
    );
    root.classList.toggle("font-smoothing-off", !next.fontSmoothing);

    // Keep the current stylesheet's typography working until it uses --ui-font.
    root.style.setProperty("--app-font-family", uiFont);
    root.style.fontSize = `${next.uiFontSize}px`;
    applyCustomCss(next.customCss);
  }

  applyAppearance(settings());

  function onSystemThemeChange(e?: MediaQueryListEvent) {
    setSystemPrefersDark(e ? e.matches : systemTheme?.matches !== false);
    const current = settings();
    if (current.themeMode === "system") applyAppearance(current);
  }

  systemTheme?.addEventListener?.("change", onSystemThemeChange);
  onCleanup(() =>
    systemTheme?.removeEventListener?.("change", onSystemThemeChange),
  );

  function commit(next: AppSettings) {
    saveSettings(next);
    applyAppearance(next);
    setSettings(next);
  }

  function updateSetting<K extends keyof AppSettings>(
    key: K,
    value: AppSettings[K],
  ) {
    const next = { ...settings(), [key]: value };
    next.contrastPercent = clampContrast(next.contrastPercent);
    next.uiFontSize = positiveNumber(next.uiFontSize, settings().uiFontSize);
    next.monoFontSize = positiveNumber(
      next.monoFontSize,
      settings().monoFontSize,
    );
    commit(next);
  }

  return {
    settings,
    resolvedThemeMode: () => resolveMode(settings().themeMode),
    updateSetting,
    toggleThemeMode() {
      updateSetting(
        "themeMode",
        resolveMode(settings().themeMode) === "dark" ? "light" : "dark",
      );
    },
    applyPreset(presetId: ThemePresetId) {
      updateSetting("themePreset", presetId);
    },
    toggleSidebarSide() {
      updateSetting(
        "sidebarSide",
        settings().sidebarSide === "right" ? "left" : "right",
      );
    },
    setKeybinding(id: KeybindingId, combo: string) {
      const nextMap = { ...settings().keybindings, [id]: combo };
      updateSetting("keybindings", nextMap);
    },
    resetKeybinding(id: KeybindingId) {
      const nextMap = { ...settings().keybindings };
      delete nextMap[id];
      updateSetting("keybindings", nextMap);
    },
    resetAllKeybindings() {
      updateSetting("keybindings", {});
    },
    getShortcutLabel(id: KeybindingId) {
      return formatComboForDisplay(
        getEffectiveCombo(id, settings().keybindings),
      );
    },
    resetSettings() {
      commit(DEFAULT_SETTINGS);
    },
  };
}

export const settingsStore = createRoot(createSettingsStore);
