import { describe, expect, it } from "vitest";
import type { MultiRepoCommit } from "../types/git";
import { computeGitGraphLayout } from "./gitGraphLayout";

function makeCommit(
  hash: string,
  parents: string[],
  refs = "",
): MultiRepoCommit {
  return {
    hash,
    shortHash: hash.slice(0, 7),
    authorName: "Dev",
    authorEmail: "dev@example.com",
    date: "2026-12-15T10:00:00Z",
    relativeDate: "1h ago",
    subject: `Commit ${hash}`,
    refs,
    parents,
    repoPath: "/repo",
    repoName: "repo",
    timestampUnix: 1700000000,
    sourceRef: "main",
  };
}

describe("computeGitGraphLayout", () => {
  it("keeps linear history on lane 0", () => {
    const commits = [
      makeCommit("c3", ["c2"], "HEAD -> main"),
      makeCommit("c2", ["c1"]),
      makeCommit("c1", []),
    ];
    const layout = computeGitGraphLayout(commits);
    expect(layout.maxLanes).toBe(1);
    expect(layout.rows.map((r) => r.lane)).toEqual([0, 0, 0]);
    expect(layout.rows[0]?.isHead).toBe(true);
    expect(layout.rows[0]?.hasTopLine).toBe(false);
    expect(layout.rows[0]?.hasBottomLine).toBe(true);
    expect(layout.rows[2]?.hasBottomLine).toBe(false);
  });

  it("allocates a second lane for merge commits and converges back", () => {
    const commits = [
      makeCommit("m1", ["c2", "f1"], "HEAD -> main"),
      makeCommit("f1", ["c1"]),
      makeCommit("c2", ["c1"]),
      makeCommit("c1", []),
    ];
    const layout = computeGitGraphLayout(commits);
    expect(layout.maxLanes).toBe(2);
    expect(layout.rows[0]?.isMerge).toBe(true);
    expect(layout.rows[0]?.outgoingCurves).toHaveLength(1);
    expect(layout.rows[0]?.outgoingCurves[0]?.toLane).toBe(1);
    expect(layout.rows[1]?.lane).toBe(1);
    expect(layout.rows[2]?.lane).toBe(0);
    expect(layout.rows[3]?.lane).toBe(0);
    expect(layout.rows[3]?.incomingCurves.length).toBeGreaterThanOrEqual(1);
  });
});
