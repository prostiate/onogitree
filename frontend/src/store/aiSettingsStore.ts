import { createSignal } from "solid-js";
import { aiBridge } from "../services/aiBridge";
import {
  isAIProviderId,
  PROMPT_SETTING,
  type AIProviderId,
  type AIProviderStatus,
  type AISettings,
  type CommitPromptMode,
} from "../types/ai";

const STORAGE_KEY = "onogitree_ai_settings_v1";
const DEFAULT_SETTINGS: AISettings = {
  enabled: true,
  provider: "auto",
  enabledProviders: { claude: true, codex: true, agy: true },
  models: {
    claude: "claude-haiku-5-5",
    codex: "gpt-6-luna",
    agy: "gemini-4-hydrogen",
  },
  defaultMode: "quick",
  maxDiffBytes: 12288,
  quickPrompt: "",
  inDepthPrompt: "",
};

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : {};
}

function clampDiffBytes(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.round(Math.min(65536, Math.max(2048, value)))
    : DEFAULT_SETTINGS.maxDiffBytes;
}

function loadSettings(): AISettings {
  let saved: Record<string, unknown> = {};
  try {
    saved = asRecord(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null"));
  } catch {
    // Missing or invalid storage falls back to defaults.
  }

  const {
    enabled,
    provider,
    defaultMode,
    maxDiffBytes,
    quickPrompt,
    inDepthPrompt,
  } = saved;
  const { claude, codex, agy } = asRecord(saved.enabledProviders);
  const models = asRecord(saved.models);

  return {
    enabled: typeof enabled === "boolean" ? enabled : DEFAULT_SETTINGS.enabled,
    provider: isAIProviderId(provider) ? provider : DEFAULT_SETTINGS.provider,
    enabledProviders: {
      claude:
        typeof claude === "boolean"
          ? claude
          : DEFAULT_SETTINGS.enabledProviders.claude,
      codex:
        typeof codex === "boolean"
          ? codex
          : DEFAULT_SETTINGS.enabledProviders.codex,
      agy:
        typeof agy === "boolean" ? agy : DEFAULT_SETTINGS.enabledProviders.agy,
    },
    models: {
      claude:
        typeof models.claude === "string"
          ? models.claude
          : DEFAULT_SETTINGS.models.claude,
      codex:
        typeof models.codex === "string"
          ? models.codex
          : DEFAULT_SETTINGS.models.codex,
      agy:
        typeof models.agy === "string"
          ? models.agy
          : DEFAULT_SETTINGS.models.agy,
    },
    defaultMode:
      defaultMode === "indepth" ? defaultMode : DEFAULT_SETTINGS.defaultMode,
    maxDiffBytes: clampDiffBytes(maxDiffBytes),
    quickPrompt:
      typeof quickPrompt === "string"
        ? quickPrompt
        : DEFAULT_SETTINGS.quickPrompt,
    inDepthPrompt:
      typeof inDepthPrompt === "string"
        ? inDepthPrompt
        : DEFAULT_SETTINGS.inDepthPrompt,
  };
}

export function createAISettingsStore() {
  const [settings, setSettings] = createSignal(loadSettings());
  const [providers, setProviders] = createSignal<AIProviderStatus[]>([]);
  const [defaultPrompts, setDefaultPrompts] =
    createSignal<Record<CommitPromptMode, string>>();

  function saveSettings(next: AISettings) {
    setSettings(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Settings still apply for the current session.
    }
  }

  function updateSetting<K extends keyof AISettings>(
    key: K,
    value: AISettings[K],
  ) {
    saveSettings({
      ...settings(),
      [key]: key === "maxDiffBytes" ? clampDiffBytes(value) : value,
    });
  }

  return {
    settings,
    providers,
    defaultPrompts,
    updateSetting,
    toggleProviderEnabled(id: AIProviderId) {
      const enabled = settings().enabledProviders;
      updateSetting("enabledProviders", { ...enabled, [id]: !enabled[id] });
    },
    setProviderModel(id: AIProviderId, model: string) {
      updateSetting("models", { ...settings().models, [id]: model });
    },
    resetPrompt(mode: CommitPromptMode) {
      const key = PROMPT_SETTING[mode];
      updateSetting(key, DEFAULT_SETTINGS[key]);
    },
    resetAll() {
      saveSettings(DEFAULT_SETTINGS);
    },
    async refreshProviders() {
      setProviders(await aiBridge.detectProviders());
    },
    async loadDefaultPrompts() {
      setDefaultPrompts(await aiBridge.getDefaultPrompts());
    },
  };
}

export const aiSettingsStore = createAISettingsStore();
