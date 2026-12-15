import { describe, expect, it } from "vitest";
import {
  DEFAULT_ACTIVITY_RAIL_ORDER,
  DEFAULT_CODE_FONT_STACK,
  DEFAULT_SANS_FONT_STACK,
  buildAppearanceFontStack,
  normalizeActivityRailOrder,
  quoteFontFamilyName,
  reorderActivityRail,
} from "./appearanceFonts";

describe("activity rail ordering", () => {
  it("normalizes partial, duplicate, or invalid persisted orders", () => {
    expect(normalizeActivityRailOrder(null)).toEqual([
      ...DEFAULT_ACTIVITY_RAIL_ORDER,
    ]);
    expect(
      normalizeActivityRailOrder(["search", "git", "search", "bad"]),
    ).toEqual(["search", "git", "prs", "explorer"]);
  });

  it("reorders items immutably without losing any ids", () => {
    const start = [...DEFAULT_ACTIVITY_RAIL_ORDER];
    expect(reorderActivityRail(start, "search", "git")).toEqual([
      "search",
      "git",
      "prs",
      "explorer",
    ]);
    expect(reorderActivityRail(start, "git", "explorer")).toEqual([
      "prs",
      "explorer",
      "git",
      "search",
    ]);
    expect(reorderActivityRail(start, "prs", "prs")).toEqual(start);
  });
});

describe("appearanceFonts (T3 Code font stack rules)", () => {
  it("quotes multi-word font families and strips unsafe CSS characters", () => {
    expect(quoteFontFamilyName("JetBrains Mono")).toBe('"JetBrains Mono"');
    expect(quoteFontFamilyName('"Fira Code"')).toBe('"Fira Code"');
    expect(quoteFontFamilyName("system-ui")).toBe("system-ui");
    expect(quoteFontFamilyName("Inter; color: red;")).toBe(
      '"Inter color: red"',
    );
  });

  it("builds concrete fallback stacks for presets and custom font inputs", () => {
    expect(
      buildAppearanceFontStack("System Default", DEFAULT_SANS_FONT_STACK),
    ).toBe(DEFAULT_SANS_FONT_STACK);
    expect(buildAppearanceFontStack("", DEFAULT_CODE_FONT_STACK)).toBe(
      DEFAULT_CODE_FONT_STACK,
    );
    expect(
      buildAppearanceFontStack("Geist, Inter", DEFAULT_SANS_FONT_STACK),
    ).toBe(`Geist, Inter, ${DEFAULT_SANS_FONT_STACK}`);
    expect(
      buildAppearanceFontStack("JetBrains Mono", DEFAULT_CODE_FONT_STACK),
    ).toBe(`"JetBrains Mono", ${DEFAULT_CODE_FONT_STACK}`);
  });
});
