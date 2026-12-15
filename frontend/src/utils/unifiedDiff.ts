export interface ParsedLine {
  id: number;
  line: string;
  type: "header" | "hunk" | "addition" | "deletion" | "context";
  oldLineNo?: number;
  newLineNo?: number;
}

export interface FileDiffSection {
  id: string;
  filePath: string;
  lines: ParsedLine[];
  additions: number;
  deletions: number;
}

function decodePath(path: string): string {
  if (!path.startsWith('"')) return path;
  const escaped: Record<string, number> = {
    a: 7,
    b: 8,
    t: 9,
    n: 10,
    v: 11,
    f: 12,
    r: 13,
    '"': 34,
    "\\": 92,
  };
  const bytes = Array.from(
    path.slice(1, -1).matchAll(/\\([0-7]{3}|.)|([^\\]+)/g),
    ([, escape, plain]) =>
      plain === undefined
        ? [escaped[escape] ?? parseInt(escape, 8)]
        : Array.from(new TextEncoder().encode(plain)),
  ).flat();
  return new TextDecoder().decode(Uint8Array.from(bytes));
}

function headerPath(header: string): string {
  const quoted = header.match(/^"(?:[^"\\]|\\.)*" ("(?:[^"\\]|\\.)*"|b\/.*)$/);
  if (quoted) return decodePath(quoted[1]).slice(2);
  const quotedDestination = header.match(/ ("b\/(?:[^"\\]|\\.)*")$/);
  if (quotedDestination) return decodePath(quotedDestination[1]).slice(2);
  const separator = [...header.matchAll(/ b\//g)].find(
    ({ index }) => header.slice(2, index) === header.slice(index + 3),
  );
  return header.slice((separator?.index ?? header.lastIndexOf(" b/")) + 3);
}

export function parseUnifiedDiff(
  raw: string,
  fallbackPath = "diff-output",
): FileDiffSection[] {
  if (!raw) return [];
  const sections: FileDiffSection[] = [];
  let section: FileDiffSection | undefined;
  let hunk = false;
  let oldLine = 0;
  let newLine = 0;

  const startFile = (filePath: string) => {
    const file = {
      id: `file-${sections.length}`,
      filePath,
      lines: [],
      additions: 0,
      deletions: 0,
    };
    sections.push(file);
    hunk = false;
    return file;
  };

  const lines = raw.replace(/\n$/, "").split("\n");
  const hasGitDiffHeader = lines.some((l) => l.startsWith("diff --git "));
  for (const [id, line] of lines.entries()) {
    if (line.startsWith("diff --git ")) {
      section = startFile(headerPath(line.slice(11)));
    } else if (!section && hasGitDiffHeader) {
      // Skip git show commit metadata preamble before the first diff --git section.
      continue;
    }
    section ??= startFile(fallbackPath);
    const row: ParsedLine = { id, line, type: "header" };
    const range = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (range) {
      hunk = true;
      oldLine = Number(range[1]);
      newLine = Number(range[2]);
      row.type = "hunk";
    } else if (hunk) {
      if (line.startsWith("+")) {
        row.type = "addition";
        row.newLineNo = newLine++;
        section.additions++;
      } else if (line.startsWith("-")) {
        row.type = "deletion";
        row.oldLineNo = oldLine++;
        section.deletions++;
      } else if (line.startsWith(" ")) {
        row.type = "context";
        row.oldLineNo = oldLine++;
        row.newLineNo = newLine++;
      }
    } else if (line.startsWith("rename to ") || line.startsWith("copy to ")) {
      section.filePath = decodePath(line.slice(line.indexOf(" to ") + 4));
    }
    section.lines.push(row);
  }
  return sections;
}

export type SplitDiffRow =
  | { kind: "single"; line: ParsedLine }
  | { kind: "pair"; left?: ParsedLine; right?: ParsedLine };

/**
 * Pairs consecutive deletion and addition blocks row-by-row for true side-by-side diffs
 * (matching VS Code and GitHub split diff alignment).
 */
export function pairSplitDiffRows(
  lines: readonly ParsedLine[],
): SplitDiffRow[] {
  const rows: SplitDiffRow[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.type === "hunk" || line.type === "header") {
      rows.push({ kind: "single", line });
      i++;
      continue;
    }
    if (line.type === "context") {
      rows.push({ kind: "pair", left: line, right: line });
      i++;
      continue;
    }
    const deletions: ParsedLine[] = [];
    while (i < lines.length && lines[i].type === "deletion") {
      deletions.push(lines[i++]);
    }
    const additions: ParsedLine[] = [];
    while (i < lines.length && lines[i].type === "addition") {
      additions.push(lines[i++]);
    }
    const count = Math.max(deletions.length, additions.length);
    for (let j = 0; j < count; j++) {
      rows.push({
        kind: "pair",
        left: deletions[j],
        right: additions[j],
      });
    }
  }
  return rows;
}

/** Stable identity for a split row, derived from the ids of the lines it shows. */
export function splitRowKey(row: SplitDiffRow): string {
  return row.kind === "single"
    ? `s${row.line.id}`
    : `p${row.left?.id ?? ""}:${row.right?.id ?? ""}`;
}

function sameSplitRow(a: SplitDiffRow, b: SplitDiffRow): boolean {
  if (a.kind === "single") return b.kind === "single" && a.line === b.line;
  return b.kind === "pair" && a.left === b.left && a.right === b.right;
}

/**
 * Reuses row objects from the previous pairing when they show the same lines,
 * so keyed lists keep their DOM nodes across recomputations.
 */
export function reuseSplitRows(
  prev: readonly SplitDiffRow[],
  next: SplitDiffRow[],
): SplitDiffRow[] {
  if (prev.length === 0) return next;
  const known = new Map(prev.map((row) => [splitRowKey(row), row]));
  return next.map((row) => {
    const old = known.get(splitRowKey(row));
    return old && sameSplitRow(old, row) ? old : row;
  });
}
