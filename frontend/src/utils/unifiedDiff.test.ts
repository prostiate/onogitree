import { describe, expect, it } from "vitest";
import {
  pairSplitDiffRows,
  parseUnifiedDiff,
  reuseSplitRows,
  splitRowKey,
} from "./unifiedDiff";

describe("parseUnifiedDiff", () => {
  it("preserves paths and assigns lines only inside the hunk", () => {
    const [file] = parseUnifiedDiff(
      [
        'diff --git "a/old name" "b/renamed\\303\\251 name"',
        "rename from old name",
        'rename to "renamed\\303\\251 name"',
        "--- a/old name",
        "+++ b/renamedé name",
        "@@ -9,2 +15,2 @@",
        "---deleted",
        "+++added",
        " shared",
        "\\ No newline at end of file",
        "",
      ].join("\n"),
    );

    expect(file.filePath).toBe("renamedé name");
    expect(
      file.lines
        .slice(-4)
        .map(({ type, oldLineNo, newLineNo }) => [type, oldLineNo, newLineNo]),
    ).toEqual([
      ["deletion", 9, undefined],
      ["addition", undefined, 15],
      ["context", 10, 16],
      ["header", undefined, undefined],
    ]);
  });

  it("keeps deleted, binary, and unquoted paths containing b/ intact", () => {
    expect(
      parseUnifiedDiff(
        [
          "diff --git a/a b/notes.txt b/a b/notes.txt",
          "--- a/a b/notes.txt",
          "+++ /dev/null",
          "@@ -1 +0,0 @@",
          "-deleted",
          "diff --git a/bin.png b/bin.png",
          "Binary files a/bin.png and b/bin.png differ",
        ].join("\n"),
      ).map(({ filePath }) => filePath),
    ).toEqual(["a b/notes.txt", "bin.png"]);
  });

  it("skips git show commit preamble before the first diff --git header", () => {
    const sections = parseUnifiedDiff(
      [
        "commit 82a749f",
        "Author: test <test@example.com>",
        "Date: Mon Dec 14 2026",
        "",
        "    feat: summary",
        "",
        "diff --git a/src/App.tsx b/src/App.tsx",
        "index 111..222 100644",
        "--- a/src/App.tsx",
        "+++ b/src/App.tsx",
        "@@ -1,1 +1,2 @@",
        " line1",
        "+line2",
      ].join("\n"),
    );
    expect(sections.map((s) => s.filePath)).toEqual(["src/App.tsx"]);
    expect(sections[0].additions).toBe(1);
  });

  it("pairs consecutive deletions and additions side-by-side", () => {
    const [file] = parseUnifiedDiff(
      [
        "diff --git a/a.ts b/a.ts",
        "@@ -1,3 +1,4 @@",
        " keep",
        "-old1",
        "-old2",
        "+new1",
        "+new2",
        "+new3",
      ].join("\n"),
    );
    const hunkAndBody = file.lines.filter((l) => l.type !== "header");
    const paired = pairSplitDiffRows(hunkAndBody);
    expect(paired).toHaveLength(5);
    expect(paired[0].kind).toBe("single");
    expect(paired[1]).toMatchObject({
      kind: "pair",
      left: { type: "context", line: " keep" },
      right: { type: "context", line: " keep" },
    });
    expect(paired[2]).toMatchObject({
      kind: "pair",
      left: { type: "deletion", line: "-old1" },
      right: { type: "addition", line: "+new1" },
    });
    expect(paired[3]).toMatchObject({
      kind: "pair",
      left: { type: "deletion", line: "-old2" },
      right: { type: "addition", line: "+new2" },
    });
    expect(paired[4]).toMatchObject({
      kind: "pair",
      left: undefined,
      right: { type: "addition", line: "+new3" },
    });
  });
});

describe("split row identity", () => {
  const [file] = parseUnifiedDiff(
    [
      "diff --git a/a.ts b/a.ts",
      "@@ -1,2 +1,2 @@",
      " keep",
      "-old",
      "+new",
    ].join("\n"),
  );

  it("derives unique keys from the paired line ids", () => {
    const keys = pairSplitDiffRows(file.lines).map(splitRowKey);
    expect(keys).toEqual(["s0", "s1", "p2:2", "p3:4"]);
  });

  it("reuses previous row objects when the same lines are paired again", () => {
    const prev = pairSplitDiffRows(file.lines);
    const next = reuseSplitRows(prev, pairSplitDiffRows(file.lines));
    next.forEach((row, i) => expect(row).toBe(prev[i]));
  });

  it("keeps new rows whose lines changed even when ids collide", () => {
    const prev = pairSplitDiffRows(file.lines);
    const marker = { id: 0, line: "changed", type: "header" as const };
    const next = reuseSplitRows(prev, [{ kind: "single", line: marker }]);
    expect(next[0]).not.toBe(prev[0]);
    expect(next[0]).toEqual({ kind: "single", line: marker });
  });
});
