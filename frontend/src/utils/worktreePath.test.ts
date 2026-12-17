import { describe, expect, it } from "vitest";
import type { WorktreeInfo } from "../types/git";
import {
  isDirtyWorktreeError,
  otherWorktrees,
  sanitizeBranchForPath,
  suggestWorktreePath,
} from "./worktreePath";

const wt = (path: string, extra: Partial<WorktreeInfo> = {}): WorktreeInfo => ({
  path,
  name: path.split("/").pop() ?? path,
  head: "abc1234def",
  branch: "main",
  isMain: false,
  isBare: false,
  isDetached: false,
  isLocked: false,
  isPrunable: false,
  ...extra,
});

describe("sanitizeBranchForPath", () => {
  it("replaces slashes and unsafe characters with dashes", () => {
    expect(sanitizeBranchForPath("feat/new thing:v2")).toBe(
      "feat-new-thing-v2",
    );
  });

  it("collapses repeated dashes and trims leading/trailing separators", () => {
    expect(sanitizeBranchForPath("  --fix//bug..  ")).toBe("fix-bug");
  });

  it("keeps dots, underscores, and dashes inside the name", () => {
    expect(sanitizeBranchForPath("release_1.2-rc")).toBe("release_1.2-rc");
  });

  it("returns empty string for an empty or all-unsafe branch", () => {
    expect(sanitizeBranchForPath("")).toBe("");
    expect(sanitizeBranchForPath("///")).toBe("");
  });
});

describe("suggestWorktreePath", () => {
  it("places the worktree next to the repo using repo name and branch", () => {
    expect(suggestWorktreePath("/home/me/code/app", "feat/login")).toBe(
      "/home/me/code/app-wt-feat-login",
    );
  });

  it("ignores trailing separators on the repo path", () => {
    expect(suggestWorktreePath("/home/me/code/app/", "dev")).toBe(
      "/home/me/code/app-wt-dev",
    );
  });

  it("uses backslashes for Windows paths", () => {
    expect(suggestWorktreePath("C:\\code\\app", "feat/x")).toBe(
      "C:\\code\\app-wt-feat-x",
    );
  });

  it("returns empty string when the branch has no usable characters", () => {
    expect(suggestWorktreePath("/code/app", "  ")).toBe("");
  });

  it("handles a repo at the filesystem root", () => {
    expect(suggestWorktreePath("/app", "dev")).toBe("/app-wt-dev");
  });
});

describe("otherWorktrees", () => {
  it("excludes the repo's own worktree and bare entries", () => {
    const list = [
      wt("/code/app", { isMain: true }),
      wt("/code/app-wt-dev", { branch: "dev" }),
      wt("/code/bare", { isBare: true }),
    ];
    expect(otherWorktrees(list, "/code/app").map((w) => w.path)).toEqual([
      "/code/app-wt-dev",
    ]);
  });

  it("returns an empty array when worktrees are undefined", () => {
    expect(otherWorktrees(undefined, "/code/app")).toEqual([]);
  });
});

describe("isDirtyWorktreeError", () => {
  it("detects git's dirty worktree refusal", () => {
    expect(
      isDirtyWorktreeError(
        "fatal: '/code/app-wt' contains modified or untracked files, use --force to delete it",
      ),
    ).toBe(true);
  });

  it("does not match unrelated errors", () => {
    expect(isDirtyWorktreeError("fatal: '/x' is not a working tree")).toBe(
      false,
    );
  });
});
