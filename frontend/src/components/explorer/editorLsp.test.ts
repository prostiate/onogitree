import { Text } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import {
  offsetAt,
  positionAt,
  toCodeMirrorDiagnostics,
  toCompletionOptions,
} from "./editorLsp";

const doc = Text.of(["const a = 1;", "", "fn()"]);

describe("offsetAt / positionAt", () => {
  it("converts 0-based line/col to an offset and back", () => {
    expect(offsetAt(doc, 0, 6)).toBe(6);
    expect(offsetAt(doc, 2, 2)).toBe(16);
    expect(positionAt(doc, 16)).toEqual({ line: 2, col: 2 });
    expect(positionAt(doc, 0)).toEqual({ line: 0, col: 0 });
  });

  it("clamps out-of-range positions into the document", () => {
    expect(offsetAt(doc, 0, 99)).toBe(12);
    expect(offsetAt(doc, 99, 0)).toBe(doc.length);
    expect(offsetAt(doc, -1, -1)).toBe(0);
  });
});

describe("toCodeMirrorDiagnostics", () => {
  it("maps ranges and severities", () => {
    const result = toCodeMirrorDiagnostics(doc, [
      {
        line: 0,
        col: 6,
        endLine: 0,
        endCol: 7,
        severity: "error",
        message: "bad",
        source: "gopls",
      },
      {
        line: 2,
        col: 0,
        endLine: 2,
        endCol: 2,
        severity: "hint",
        message: "tip",
      },
    ]);
    expect(result).toEqual([
      { from: 6, to: 7, severity: "error", message: "bad", source: "gopls" },
      { from: 14, to: 16, severity: "hint", message: "tip", source: undefined },
    ]);
  });

  it("never produces inverted ranges", () => {
    const [d] = toCodeMirrorDiagnostics(doc, [
      {
        line: 2,
        col: 3,
        endLine: 0,
        endCol: 0,
        severity: "warning",
        message: "x",
      },
    ]);
    expect(d.from).toBe(17);
    expect(d.to).toBe(17);
  });
});

describe("toCompletionOptions", () => {
  it("maps label, kind, detail and insert text", () => {
    expect(
      toCompletionOptions([
        {
          label: "Println",
          kind: "Function",
          detail: "func(a ...any)",
          insertText: "Println()",
        },
        { label: "x" },
      ]),
    ).toEqual([
      {
        label: "Println",
        type: "function",
        detail: "func(a ...any)",
        apply: "Println()",
      },
      { label: "x", type: undefined, detail: undefined, apply: undefined },
    ]);
  });
});
