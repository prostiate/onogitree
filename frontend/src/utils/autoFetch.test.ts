import { describe, expect, it } from "vitest";
import { parseAutoFetchIntervalMs } from "./autoFetch";

describe("parseAutoFetchIntervalMs", () => {
  it("parses minute intervals into milliseconds", () => {
    expect(parseAutoFetchIntervalMs("2m")).toBe(120_000);
    expect(parseAutoFetchIntervalMs("5m")).toBe(300_000);
    expect(parseAutoFetchIntervalMs("10m")).toBe(600_000);
    expect(parseAutoFetchIntervalMs("15m")).toBe(900_000);
    expect(parseAutoFetchIntervalMs("30m")).toBe(1_800_000);
  });

  it("returns null when disabled or invalid", () => {
    expect(parseAutoFetchIntervalMs("disabled")).toBeNull();
    expect(parseAutoFetchIntervalMs("off")).toBeNull();
    expect(parseAutoFetchIntervalMs("")).toBeNull();
    expect(parseAutoFetchIntervalMs("0m")).toBeNull();
    expect(parseAutoFetchIntervalMs("bogus")).toBeNull();
  });
});
