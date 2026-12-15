import { beforeEach, describe, expect, it, vi } from "vitest";
import { aiBridge } from "../services/aiBridge";
import { createAISettingsStore } from "./aiSettingsStore";

vi.mock("../services/aiBridge", () => ({
  aiBridge: {
    detectProviders: vi.fn(),
    getDefaultPrompts: vi.fn(),
  },
}));

const storageKey = "onogitree_ai_settings_v1";

// Minimal in-memory Storage so this suite runs in the fast node environment.
class MemoryStorage implements Storage {
  private items = new Map<string, string>();
  get length() {
    return this.items.size;
  }
  clear() {
    this.items.clear();
  }
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  key(index: number) {
    return [...this.items.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
  setItem(key: string, value: string) {
    this.items.set(key, String(value));
  }
}

vi.stubGlobal("localStorage", new MemoryStorage());

describe("AI settings", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetAllMocks();
  });

  it("starts with AI enabled, automatic selection and fast/cheap model defaults", () => {
    expect(createAISettingsStore().settings()).toEqual({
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
    });
  });

  it("persists updates, provider toggles and models across reloads", () => {
    const store = createAISettingsStore();
    store.updateSetting("enabled", false);
    store.updateSetting("provider", "codex");
    store.updateSetting("defaultMode", "indepth");
    store.toggleProviderEnabled("claude");
    store.setProviderModel("codex", "gpt-6.2-sol");
    store.updateSetting("quickPrompt", "Summarize");
    store.updateSetting("inDepthPrompt", "Explain");

    expect(createAISettingsStore().settings()).toMatchObject({
      enabled: false,
      provider: "codex",
      enabledProviders: { claude: false, codex: true, agy: true },
      models: {
        claude: "claude-haiku-5-5",
        codex: "gpt-6.2-sol",
        agy: "gemini-4-hydrogen",
      },
      defaultMode: "indepth",
      quickPrompt: "Summarize",
      inDepthPrompt: "Explain",
    });
  });

  it("hydrates valid partial settings and clamps imported and edited limits", () => {
    localStorage.setItem(
      storageKey,
      JSON.stringify({
        maxDiffBytes: 100,
        provider: "unknown",
        enabledProviders: { codex: false },
        models: { agy: "custom", claude: null },
      }),
    );
    const store = createAISettingsStore();
    expect(store.settings()).toMatchObject({
      maxDiffBytes: 2048,
      provider: "auto",
      enabledProviders: { claude: true, codex: false, agy: true },
      models: {
        claude: "claude-haiku-5-5",
        codex: "gpt-6-luna",
        agy: "custom",
      },
    });

    store.updateSetting("maxDiffBytes", 99999);
    expect(createAISettingsStore().settings().maxDiffBytes).toBe(65536);
    store.updateSetting("maxDiffBytes", Number.NaN);
    expect(store.settings().maxDiffBytes).toBe(12288);
  });

  it("recovers from malformed storage and keeps changes when storage is unavailable", () => {
    localStorage.setItem(storageKey, "broken JSON");
    const store = createAISettingsStore();
    expect(store.settings().enabled).toBe(true);

    const write = vi.spyOn(localStorage, "setItem").mockImplementation(() => {
      throw new Error("Storage unavailable");
    });
    try {
      store.updateSetting("enabled", false);
      expect(store.settings().enabled).toBe(false);
    } finally {
      write.mockRestore();
    }
  });

  it("resets a single prompt and restores all defaults on request", () => {
    const defaults = createAISettingsStore().settings();
    const store = createAISettingsStore();
    store.updateSetting("quickPrompt", "Short custom prompt");
    store.updateSetting("inDepthPrompt", "Long custom prompt");
    store.setProviderModel("agy", "custom");
    store.resetPrompt("quick");
    expect(createAISettingsStore().settings()).toMatchObject({
      quickPrompt: "",
      inDepthPrompt: "Long custom prompt",
    });

    store.resetAll();
    expect(createAISettingsStore().settings()).toEqual(defaults);
  });

  it("refreshes detection and keeps backend defaults separate from custom prompts", async () => {
    const statuses = [
      { id: "codex", name: "Codex", installed: true, binaryPath: "/bin/codex" },
    ] as const;
    vi.mocked(aiBridge.detectProviders).mockResolvedValue([...statuses]);
    vi.mocked(aiBridge.getDefaultPrompts).mockResolvedValue({
      quick: "Backend quick prompt",
      indepth: "Backend in-depth prompt",
    });

    const store = createAISettingsStore();
    store.updateSetting("quickPrompt", "My prompt");
    await Promise.all([store.refreshProviders(), store.loadDefaultPrompts()]);
    expect(store.providers()).toEqual(statuses);
    expect(store.defaultPrompts()?.indepth).toBe("Backend in-depth prompt");
    expect(store.settings().quickPrompt).toBe("My prompt");
    expect(store.settings().inDepthPrompt).toBe("");
  });
});
