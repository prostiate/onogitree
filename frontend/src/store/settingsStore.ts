import { createRoot, createSignal, onCleanup } from "solid-js";
import { isRepoSortMode, type RepoSortMode } from "../utils/repoSort";
import {
  formatComboForDisplay,
  getEffectiveCombo,
  type KeybindingId,
} from "../utils/keybindings";

export type ThemeAppearance = "dark" | "light" | "system";
export type SidebarSide = "right" | "left";
export type UiFontFamily = "Inter Variable" | "Inter" | "system-ui";
export type MonoFontFamily = "Liberation Mono" | "JetBrains Mono" | "Fira Code";

const DARK_ACCENT = "#8cc6ef";
const LIGHT_ACCENT = "#195680";

export const THEME_PRESETS = {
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
  slate: {
    label: "Slate",
    dark: { canvas: "#232429", accent: DARK_ACCENT },
    light: { canvas: "#f1efe9", accent: LIGHT_ACCENT },
  },
} as const;

export type ThemePresetId = keyof typeof THEME_PRESETS;

const UI_FONT_STACKS: Record<UiFontFamily, string> = {
  "Inter Variable": "'Inter Variable', Inter, system-ui, sans-serif",
  Inter: "Inter, system-ui, sans-serif",
  "system-ui": "system-ui, sans-serif",
};

const MONO_FONT_STACKS: Record<MonoFontFamily, string> = {
  "Liberation Mono":
    "'Liberation Mono', 'JetBrains Mono', 'Fira Code', monospace",
  "JetBrains Mono":
    "'JetBrains Mono', 'Liberation Mono', 'Fira Code', monospace",
  "Fira Code": "'Fira Code', 'Liberation Mono', 'JetBrains Mono', monospace",
};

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
  uiFont: UiFontFamily;
  monoFont: MonoFontFamily;
  uiFontSize: number;
  monoFontSize: number;
  contrastPercent: number;
  wordWrap: boolean;
  keybindings: Record<string, string>;
}

const DEFAULT_SETTINGS: AppSettings = {
  themeMode: "dark",
  themePreset: "ocean",
  sidebarSide: "right",
  uiFont: "Inter Variable",
  monoFont: "Liberation Mono",
  uiFontSize: 16,
  monoFontSize: 13,
  contrastPercent: 100,
  wordWrap: true,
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
      uiFont: isKey(saved.uiFont, UI_FONT_STACKS)
        ? saved.uiFont
        : DEFAULT_SETTINGS.uiFont,
      monoFont: isKey(saved.monoFont, MONO_FONT_STACKS)
        ? saved.monoFont
        : DEFAULT_SETTINGS.monoFont,
      uiFontSize: positiveNumber(saved.uiFontSize, DEFAULT_SETTINGS.uiFontSize),
      monoFontSize: positiveNumber(
        saved.monoFontSize,
        DEFAULT_SETTINGS.monoFontSize,
      ),
      contrastPercent: clampContrast(saved.contrastPercent),
      wordWrap: readBoolean(saved.wordWrap, DEFAULT_SETTINGS.wordWrap),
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

    const uiFont = UI_FONT_STACKS[next.uiFont];
    root.style.setProperty("--ui-font", uiFont);
    root.style.setProperty("--mono-font", MONO_FONT_STACKS[next.monoFont]);
    root.style.setProperty("--ui-font-size", `${next.uiFontSize}px`);
    root.style.setProperty("--mono-font-size", `${next.monoFontSize}px`);
    root.style.setProperty(
      "--contrast-scale",
      String(next.contrastPercent / 100),
    );

    // Keep the current stylesheet's typography working until it uses --ui-font.
    root.style.setProperty("--app-font-family", uiFont);
    root.style.fontSize = `${next.uiFontSize}px`;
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
