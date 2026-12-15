import { describe, expect, it } from "vitest";
import { toggleRangeSelection } from "./multiSelect";

describe("toggleRangeSelection", () => {
  const items = ["a", "b", "c", "d", "e"];

  it("toggles a single item when shiftKey is false", () => {
    const first = toggleRangeSelection(new Set(), items, "b", null, false);
    expect([...first]).toEqual(["b"]);

    const second = toggleRangeSelection(first, items, "b", "b", false);
    expect([...second]).toEqual([]);
  });

  it("selects a contiguous range on Shift+Click when target is unselected", () => {
    const initial = new Set(["b"]);
    const next = toggleRangeSelection(initial, items, "d", "b", true);
    expect([...next].sort()).toEqual(["b", "c", "d"]);
  });

  it("selects reverse contiguous range on Shift+Click upward", () => {
    const initial = new Set(["d"]);
    const next = toggleRangeSelection(initial, items, "b", "d", true);
    expect([...next].sort()).toEqual(["b", "c", "d"]);
  });

  it("unselects a contiguous range on Shift+Click when target is already selected", () => {
    const initial = new Set(["a", "b", "c", "d", "e"]);
    const next = toggleRangeSelection(initial, items, "d", "b", true);
    expect([...next].sort()).toEqual(["a", "e"]);
  });
});
