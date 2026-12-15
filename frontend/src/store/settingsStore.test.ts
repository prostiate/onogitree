// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const STORAGE_KEY = "onogitree_settings_v3";
const LEGACY_STORAGE_KEY = "onogitree_settings_v2";
const APPEARANCE_DEFAULTS = {
  themePreset: "t3-code",
  themeMode: "dark",
  sidebarSide: "right",
  uiFont: "Inter Variable",
  monoFont: "Liberation Mono",
  uiFontSize: 16,
  monoFontSize: 13,
  contrastPercent: 100,
  wordWrap: true,
};

async function loadStore() {
  vi.resetModules();
  return (await import("./settingsStore")).settingsStore;
}

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  localStorage.clear();
  document.documentElement.removeAttribute("class");
  document.documentElement.removeAttribute("style");
  document.documentElement.removeAttribute("data-preset");
});

afterEach(() => vi.unstubAllGlobals());

describe("settingsStore", () => {
  it("applies the default T3 Code appearance at startup", async () => {
    const store = await loadStore();
    const root = document.documentElement;

    expect(store.settings()).toMatchObject(APPEARANCE_DEFAULTS);
    expect(root.dataset.preset).toBe("t3-code");
    expect(root.classList.contains("theme-dark")).toBe(true);
    expect(root.style.getPropertyValue("--contrast-scale")).toBe("1");
    expect(root.style.getPropertyValue("--ui-font")).toContain(
      '"Inter Variable"',
    );
    expect(root.style.getPropertyValue("--mono-font")).toContain(
      '"Liberation Mono"',
    );
    expect(root.style.getPropertyValue("--font-size-code")).toBe("13px");
  });

  it("toggles between dark and light, replacing the effective theme class", async () => {
    const store = await loadStore();
    const root = document.documentElement;

    expect(store.toggleThemeMode).toBeTypeOf("function");
    store.toggleThemeMode();
    expect(store.settings().themeMode).toBe("light");
    expect(root.classList.contains("theme-light")).toBe(true);
    expect(root.classList.contains("theme-dark")).toBe(false);

    store.toggleThemeMode();
    expect(store.settings().themeMode).toBe("dark");
    expect(root.classList.contains("theme-dark")).toBe(true);
    expect(root.classList.contains("theme-light")).toBe(false);
  });

  it("toggles sidebar position and restores it after reload", async () => {
    const store = await loadStore();

    expect(store.toggleSidebarSide).toBeTypeOf("function");
    store.toggleSidebarSide();
    expect(store.settings().sidebarSide).toBe("left");

    const reloaded = await loadStore();
    expect(reloaded.settings().sidebarSide).toBe("left");
    reloaded.toggleSidebarSide();
    expect(reloaded.settings().sidebarSide).toBe("right");
  });

  it("selects each preset independently of theme mode", async () => {
    const store = await loadStore();

    expect(store.applyPreset).toBeTypeOf("function");
    store.updateSetting("themeMode", "light");
    for (const preset of [
      "t3-chat",
      "grove",
      "ocean",
      "ember",
      "iris",
      "t3-code",
    ] as const) {
      store.applyPreset(preset);
      expect(store.settings().themePreset).toBe(preset);
      expect(document.documentElement.dataset.preset).toBe(preset);
      expect(document.documentElement.classList.contains("theme-light")).toBe(
        true,
      );
    }
  });

  it("clamps contrast and publishes its scale", async () => {
    const store = await loadStore();
    const style = document.documentElement.style;

    store.updateSetting("contrastPercent", 110);
    expect(style.getPropertyValue("--contrast-scale")).toBe("1.1");
    store.updateSetting("contrastPercent", 150);
    expect(store.settings().contrastPercent).toBe(125);
    expect(style.getPropertyValue("--contrast-scale")).toBe("1.25");
    store.updateSetting("contrastPercent", 80);
    expect(store.settings().contrastPercent).toBe(100);
    expect(style.getPropertyValue("--contrast-scale")).toBe("1");
  });

  it("applies and persists independent font settings and word wrap", async () => {
    const store = await loadStore();
    const style = document.documentElement.style;

    store.updateSetting("uiFont", "system-ui");
    store.updateSetting("monoFont", "Fira Code");
    store.updateSetting("uiFontSize", 15);
    store.updateSetting("monoFontSize", 12);
    store.updateSetting("wordWrap", false);

    const reloaded = await loadStore();
    expect(reloaded.settings().wordWrap).toBe(false);
    expect(style.getPropertyValue("--ui-font")).toContain("system-ui");
    expect(style.getPropertyValue("--mono-font")).toContain('"Fira Code"');
    expect(style.getPropertyValue("--ui-font-size")).toBe("15px");
    expect(style.getPropertyValue("--mono-font-size")).toBe("12px");
  });

  it("persists activityRailOrder, custom fonts, fontSmoothing, and customCss", async () => {
    const store = await loadStore();
    store.updateSetting("activityRailOrder", [
      "search",
      "prs",
      "git",
      "explorer",
    ]);
    store.updateSetting("uiFont", "Geist");
    store.updateSetting("fontSmoothing", false);
    store.updateSetting("customCss", ":root { --custom-test: 1; }");

    expect(
      document.documentElement.classList.contains("font-smoothing-off"),
    ).toBe(true);
    expect(document.getElementById("onogitree-custom-css")?.textContent).toBe(
      ":root { --custom-test: 1; }",
    );

    const reloaded = await loadStore();
    expect(reloaded.settings().activityRailOrder).toEqual([
      "search",
      "prs",
      "git",
      "explorer",
    ]);
    expect(reloaded.settings().uiFont).toBe("Geist");
    expect(reloaded.settings().fontSmoothing).toBe(false);
    expect(reloaded.settings().customCss).toBe(":root { --custom-test: 1; }");

    reloaded.updateSetting("customCss", "");
    expect(document.getElementById("onogitree-custom-css")).toBeNull();
  });

  it("migrates v2 behavioral preferences once and replaces legacy appearance", async () => {
    const behavior = {
      autoFetchInterval: "5m",
      workerConcurrency: 3,
      skipDirtyByDefault: false,
      diffViewLayout: "split",
      diffCollapseUnchanged: false,
      commitFilesViewMode: "list",
      uncommittedChangesViewMode: "list",
      commitHistoryViewMode: "list",
    };
    localStorage.setItem(
      LEGACY_STORAGE_KEY,
      JSON.stringify({
        ...behavior,
        themeMode: "oled",
        customBgHex: "#000000",
        fontFamily: "Hack",
        densityPx: 16,
      }),
    );

    const store = await loadStore();
    expect(store.settings()).toMatchObject({
      ...APPEARANCE_DEFAULTS,
      ...behavior,
    });
    const migrated = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    expect(migrated).toMatchObject({ ...APPEARANCE_DEFAULTS, ...behavior });
    expect(migrated).not.toHaveProperty("customBgHex");

    localStorage.setItem(
      LEGACY_STORAGE_KEY,
      JSON.stringify({ autoFetchInterval: "off" }),
    );
    expect((await loadStore()).settings().autoFetchInterval).toBe("5m");
  });

  it("resets persisted settings to defaults", async () => {
    localStorage.setItem(
      LEGACY_STORAGE_KEY,
      JSON.stringify({ workerConcurrency: 3 }),
    );
    const store = await loadStore();
    store.updateSetting("themeMode", "light");

    expect(store.resetSettings).toBeTypeOf("function");
    store.resetSettings();

    expect((await loadStore()).settings()).toMatchObject({
      ...APPEARANCE_DEFAULTS,
      workerConcurrency: 6,
    });
  });
});
