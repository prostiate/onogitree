import { describe, expect, it } from "vitest";
import { prLabelColorHex, prRelativeDate } from "./prControls";

describe("prControls", () => {
  const now = Date.parse("2026-12-22T12:00:00Z");

  it("formats relative dates for recent timestamps", () => {
    expect(prRelativeDate("2026-12-22T11:59:30Z", now)).toBe("just now");
    expect(prRelativeDate("2026-12-22T11:45:00Z", now)).toBe("15m ago");
    expect(prRelativeDate("2026-12-22T09:00:00Z", now)).toBe("3h ago");
    expect(prRelativeDate("2026-12-17T12:00:00Z", now)).toBe("5d ago");
    expect(prRelativeDate("", now)).toBe("");
    expect(prRelativeDate("not-a-date", now)).toBe("");
  });

  it("validates 6-digit hex label colors", () => {
    expect(prLabelColorHex("d73a4a")).toBe("#d73a4a");
    expect(prLabelColorHex("#0075CA")).toBe("#0075CA");
    expect(prLabelColorHex("bad")).toBeNull();
    expect(prLabelColorHex("")).toBeNull();
  });
});
