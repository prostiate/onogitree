import { describe, expect, it } from "vitest";
import { mergeStableById } from "./stableById";

const log = (id: string, command = `git ${id}`) => ({ id, command });

describe("mergeStableById", () => {
  it("returns the previous array when ids and order are unchanged", () => {
    const prev = [log("2"), log("1")];
    expect(mergeStableById(prev, [log("2"), log("1")])).toBe(prev);
  });

  it("reuses previous objects for known ids and adds new ones", () => {
    const prev = [log("2"), log("1")];
    const fresh = log("3");
    const merged = mergeStableById(prev, [fresh, log("2"), log("1")]);
    expect(merged).toEqual([fresh, prev[0], prev[1]]);
    expect(merged[1]).toBe(prev[0]);
    expect(merged[2]).toBe(prev[1]);
  });

  it("drops entries that rotated out", () => {
    const prev = [log("2"), log("1")];
    const merged = mergeStableById(prev, [log("3"), log("2")]);
    expect(merged.map((l) => l.id)).toEqual(["3", "2"]);
    expect(merged[1]).toBe(prev[0]);
  });

  it("returns the new empty array when everything was cleared", () => {
    expect(mergeStableById([log("1")], [])).toEqual([]);
  });
});
