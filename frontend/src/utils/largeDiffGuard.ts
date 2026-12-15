export const LARGE_DIFF_LINE_THRESHOLD = 500;
export const GENERATED_DIFF_LINE_THRESHOLD = 50;
export const PLAIN_TEXT_HIGHLIGHT_THRESHOLD = 2500;

const LOCKFILE_BASENAMES = new Set([
  "pnpm-lock.yaml",
  "package-lock.json",
  "yarn.lock",
  "bun.lock",
  "bun.lockb",
  "go.sum",
  "cargo.lock",
  "composer.lock",
  "poetry.lock",
  "uv.lock",
  "gemfile.lock",
  "flake.lock",
  "pipfile.lock",
  "podfile.lock",
]);

const GENERATED_SUFFIXES = [".min.js", ".min.css", ".map", ".snap"];

export type LargeDiffReason = "lockfile" | "generated" | "large" | null;

export interface LargeDiffGuardInfo {
  isGuarded: boolean;
  reason: LargeDiffReason;
  label: string;
  lineCount: number;
}

function getBasename(filePath: string): string {
  const normalized = filePath.replace(/\\/g, "/");
  return (normalized.split("/").pop() ?? "").toLowerCase();
}

export function isGeneratedOrLockfile(filePath: string): boolean {
  const base = getBasename(filePath);
  if (!base) return false;
  if (LOCKFILE_BASENAMES.has(base)) return true;
  return GENERATED_SUFFIXES.some((suffix) => base.endsWith(suffix));
}

export function getLargeDiffGuard(
  filePath: string,
  lineCount: number,
): LargeDiffGuardInfo {
  const base = getBasename(filePath);
  if (LOCKFILE_BASENAMES.has(base)) {
    const isGuarded = lineCount >= GENERATED_DIFF_LINE_THRESHOLD;
    return {
      isGuarded,
      reason: isGuarded ? "lockfile" : null,
      label: isGuarded ? "Lockfile" : "",
      lineCount,
    };
  }
  if (GENERATED_SUFFIXES.some((suffix) => base.endsWith(suffix))) {
    const isGuarded = lineCount >= GENERATED_DIFF_LINE_THRESHOLD;
    return {
      isGuarded,
      reason: isGuarded ? "generated" : null,
      label: isGuarded ? "Generated" : "",
      lineCount,
    };
  }
  if (lineCount >= LARGE_DIFF_LINE_THRESHOLD) {
    return {
      isGuarded: true,
      reason: "large",
      label: "Large diff",
      lineCount,
    };
  }
  return {
    isGuarded: false,
    reason: null,
    label: "",
    lineCount,
  };
}

export function shouldSkipSyntaxHighlight(lineCount: number): boolean {
  return lineCount > PLAIN_TEXT_HIGHLIGHT_THRESHOLD;
}
