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
