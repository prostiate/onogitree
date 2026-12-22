export function joinFullPath(repoPath: string, relPath: string): string {
  const cleanRel = relPath.replace(/^[/\\]+/, "");
  const sep = repoPath.includes("\\") && !repoPath.includes("/") ? "\\" : "/";
  const rel = sep === "\\" ? cleanRel.replaceAll("/", "\\") : cleanRel;
  if (!rel) return repoPath;
  return repoPath.endsWith(sep) ? repoPath + rel : `${repoPath}${sep}${rel}`;
}

export function parentDir(fullPath: string): string {
  const sep = fullPath.includes("\\") && !fullPath.includes("/") ? "\\" : "/";
  const idx = fullPath.lastIndexOf(sep);
  return idx > 0 ? fullPath.slice(0, idx) : fullPath;
}

/**
 * Returns every ancestor directory relative path from the repo root ("") down to
 * the immediate parent of relPath (inclusive), for expanding in Code Explorer.
 */
export function ancestorDirs(relPath: string): string[] {
  const normalized = relPath.replaceAll("\\", "/").replace(/^\/+|\/+$/g, "");
  const parts = normalized.split("/").filter(Boolean);
  const dirs = [""];
  let acc = "";
  for (let i = 0; i < parts.length - 1; i++) {
    acc = acc ? `${acc}/${parts[i]}` : parts[i];
    dirs.push(acc);
  }
  return dirs;
}

function fuzzyMatch(text: string, query: string): boolean {
  let position = 0;
  for (const char of query) {
    const match = text.indexOf(char, position);
    if (match < 0) return false;
    position = match + char.length;
  }
  return true;
}

export function matchFileRank(path: string, query: string): number {
  const name = path.slice(path.lastIndexOf("/") + 1);
  const extension = name.lastIndexOf(".");
  if (name === query || (extension > 0 && name.slice(0, extension) === query))
    return 0;
  if (name.startsWith(query)) return 1;
  if (name.includes(query)) return 2;
  if (fuzzyMatch(name, query)) return 3;
  if (path.includes(query)) return 4;
  if (fuzzyMatch(path, query)) return 5;
  return -1;
}
