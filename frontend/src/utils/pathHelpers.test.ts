import { describe, expect, it } from "vitest";
import { ancestorDirs, joinFullPath, parentDir } from "./pathHelpers";

describe("pathHelpers", () => {
  it("joins posix and windows full paths cleanly", () => {
    expect(joinFullPath("/home/user/repo", "src/App.tsx")).toBe(
      "/home/user/repo/src/App.tsx",
    );
    expect(joinFullPath("/home/user/repo/", "src/App.tsx")).toBe(
      "/home/user/repo/src/App.tsx",
    );
    expect(joinFullPath("C:\\work\\repo", "src/App.tsx")).toBe(
      "C:\\work\\repo\\src\\App.tsx",
    );
  });

  it("extracts parent directory", () => {
    expect(parentDir("/home/user/repo/src/App.tsx")).toBe(
      "/home/user/repo/src",
    );
    expect(parentDir("C:\\work\\repo\\src\\App.tsx")).toBe(
      "C:\\work\\repo\\src",
    );
  });

  it("computes ancestor directories from root down to parent", () => {
    expect(ancestorDirs("README.md")).toEqual([""]);
    expect(ancestorDirs("src/components/pr/PrDetailView.tsx")).toEqual([
      "",
      "src",
      "src/components",
      "src/components/pr",
    ]);
    expect(ancestorDirs("/src/a/b.ts")).toEqual(["", "src", "src/a"]);
  });
});
