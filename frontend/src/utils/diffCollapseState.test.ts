import { describe, expect, it } from "vitest";
import { computeNextCollapsedFileIds } from "./diffCollapseState";

function makeSection(id: string, filePath: string, lineCount = 10) {
  return {
    id,
    filePath,
    lines: Array.from({ length: lineCount }, () => ({ line: "x" })),
  };
}

describe("computeNextCollapsedFileIds", () => {
  it("preserves expanded state for existing files and defaults new files to collapsed on large refresh", () => {
    const prevSections = [
      makeSection("0:a.ts", "a.ts"),
      makeSection("1:b.ts", "b.ts"),
      makeSection("2:c.ts", "c.ts"),
      makeSection("3:d.ts", "d.ts"),
      makeSection("4:e.ts", "e.ts"),
      makeSection("5:f.ts", "f.ts"),
      makeSection("6:g.ts", "g.ts"),
    ];
    // User clicked "Expand all" so nothing is collapsed, except they manually collapsed "c.ts".
    const prevCollapsed = new Set<string>(["2:c.ts"]);

    // On refresh, a new file "00-new.ts" appears at index 0 (shifting all IDs!) and "z-new.ts" appears at the end.
    const nextSections = [
      makeSection("0:00-new.ts", "00-new.ts"),
      makeSection("1:a.ts", "a.ts"),
      makeSection("2:b.ts", "b.ts"),
      makeSection("3:c.ts", "c.ts"),
      makeSection("4:d.ts", "d.ts"),
      makeSection("5:e.ts", "e.ts"),
      makeSection("6:f.ts", "f.ts"),
      makeSection("7:g.ts", "g.ts"),
      makeSection("8:z-new.ts", "z-new.ts"),
    ];

    const nextCollapsed = computeNextCollapsedFileIds({
      nextSections,
      prevSections,
      prevCollapsedIds: prevCollapsed,
      isSameTarget: true,
    });

    // Previously expanded files stay expanded even though their index IDs shifted.
    expect(nextCollapsed.has("1:a.ts")).toBe(false);
    expect(nextCollapsed.has("2:b.ts")).toBe(false);
    expect(nextCollapsed.has("4:d.ts")).toBe(false);
    expect(nextCollapsed.has("7:g.ts")).toBe(false);

    // Previously collapsed file stays collapsed.
    expect(nextCollapsed.has("3:c.ts")).toBe(true);

    // Newly added files on refresh default to collapsed.
    expect(nextCollapsed.has("0:00-new.ts")).toBe(true);
    expect(nextCollapsed.has("8:z-new.ts")).toBe(true);
  });

  it("resets to default auto-collapse when switching to a different diff target", () => {
    const prevSections = [makeSection("0:a.ts", "a.ts")];
    const nextSections = Array.from({ length: 8 }, (_, i) =>
      makeSection(`${i}:file-${i}.ts`, `file-${i}.ts`),
    );

    const nextCollapsed = computeNextCollapsedFileIds({
      nextSections,
      prevSections,
      prevCollapsedIds: new Set(),
      isSameTarget: false,
    });

    expect(nextCollapsed.has("0:file-0.ts")).toBe(false);
    expect(nextCollapsed.has("1:file-1.ts")).toBe(false);
    expect(nextCollapsed.has("2:file-2.ts")).toBe(true);
    expect(nextCollapsed.has("7:file-7.ts")).toBe(true);
  });
});
