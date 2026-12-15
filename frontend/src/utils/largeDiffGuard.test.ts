import { describe, expect, it } from "vitest";
import {
  getLargeDiffGuard,
  isGeneratedOrLockfile,
  shouldSkipSyntaxHighlight,
} from "./largeDiffGuard";

describe("largeDiffGuard", () => {
  it("detects common lockfiles and generated assets regardless of directory", () => {
    expect(isGeneratedOrLockfile("pnpm-lock.yaml")).toBe(true);
    expect(isGeneratedOrLockfile("apps/web/package-lock.json")).toBe(true);
    expect(isGeneratedOrLockfile("yarn.lock")).toBe(true);
    expect(isGeneratedOrLockfile("go.sum")).toBe(true);
    expect(isGeneratedOrLockfile("dist/bundle.min.js")).toBe(true);
    expect(isGeneratedOrLockfile("styles/app.min.css")).toBe(true);
    expect(isGeneratedOrLockfile("src/App.tsx")).toBe(false);
    expect(isGeneratedOrLockfile("package.json")).toBe(false);
  });

  it("guards lockfiles above the generated threshold", () => {
    const smallLock = getLargeDiffGuard("pnpm-lock.yaml", 20);
    expect(smallLock.isGuarded).toBe(false);

    const largeLock = getLargeDiffGuard("pnpm-lock.yaml", 250);
    expect(largeLock.isGuarded).toBe(true);
    expect(largeLock.reason).toBe("lockfile");
    expect(largeLock.label).toBe("Lockfile");
  });

  it("guards regular files only when they reach the large-diff line threshold", () => {
    const normal = getLargeDiffGuard("src/index.ts", 200);
    expect(normal.isGuarded).toBe(false);

    const huge = getLargeDiffGuard("src/index.ts", 850);
    expect(huge.isGuarded).toBe(true);
    expect(huge.reason).toBe("large");
    expect(huge.label).toBe("Large diff");
  });

  it("skips syntax highlighting only for very large forced diffs", () => {
    expect(shouldSkipSyntaxHighlight(800)).toBe(false);
    expect(shouldSkipSyntaxHighlight(3000)).toBe(true);
  });
});
