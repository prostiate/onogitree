import { describe, expect, it } from "vitest";
import {
  eventToCombo,
  findKeybindingConflicts,
  formatComboForDisplay,
  getEffectiveCombo,
  matchesShortcut,
} from "./keybindings";

describe("keybindings", () => {
  it("matches Mod+Shift+F on Linux/Windows and macOS", () => {
    expect(
      matchesShortcut(
        { key: "F", ctrlKey: true, metaKey: false, altKey: false, shiftKey: true },
        "Mod+Shift+F",
        false,
      ),
    ).toBe(true);
    expect(
      matchesShortcut(
        { key: "f", ctrlKey: false, metaKey: true, altKey: false, shiftKey: true },
        "Mod+Shift+F",
        true,
      ),
    ).toBe(true);
    expect(
      matchesShortcut(
        { key: "f", ctrlKey: true, metaKey: false, altKey: false, shiftKey: false },
        "Mod+Shift+F",
        false,
      ),
    ).toBe(false);
  });

  it("converts keyboard events to normalized combos", () => {
    expect(
      eventToCombo(
        { key: "g", ctrlKey: true, metaKey: false, altKey: false, shiftKey: true },
        false,
      ),
    ).toBe("Mod+Shift+G");
    expect(
      eventToCombo(
        { key: "Control", ctrlKey: true, metaKey: false, altKey: false, shiftKey: false },
        false,
      ),
    ).toBeNull();
  });

  it("formats display labels per OS and detects conflicts", () => {
    expect(formatComboForDisplay("Mod+Shift+L", false)).toBe("Ctrl+Shift+L");
    expect(formatComboForDisplay("Mod+Shift+L", true)).toBe("⌘⇧L");
    expect(formatComboForDisplay("", false)).toBe("Unbound");

    expect(getEffectiveCombo("openRepo", { openRepo: "Mod+Shift+O" })).toBe(
      "Mod+Shift+O",
    );
    const conflicts = findKeybindingConflicts({}, "openRepo", "Mod+B");
    expect(conflicts.map((c) => c.id)).toEqual(["toggleSidebar"]);
  });
});
