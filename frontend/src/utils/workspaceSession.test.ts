// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  clearWorkspaceSession,
  loadWorkspaceSession,
  maxPaneSeq,
  saveWorkspaceSession,
  type WorkspaceSessionSnapshot,
} from "./workspaceSession";

describe("workspaceSession", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("saves and restores a multi-pane workspace session", () => {
    const snapshot: WorkspaceSessionSnapshot = {
      version: 1,
      panes: [
        {
          id: "pane-1",
          tabs: [
            { id: "history", kind: "history", title: "History" },
            {
              id: "file:/repo/a:README.md",
              kind: "file",
              title: "README.md",
              repoPath: "/repo/a",
              relPath: "README.md",
            },
          ],
          activeTabId: "file:/repo/a:README.md",
        },
        {
          id: "pane-4",
          tabs: [
            {
              id: "pr:/repo/b:12",
              kind: "pr",
              title: "#12 Fix",
              repoPath: "/repo/b",
              number: 12,
            },
          ],
          activeTabId: "pr:/repo/b:12",
        },
      ],
      layout: {
        kind: "branch",
        id: "branch-1",
        direction: "horizontal",
        weights: [0.6, 0.4],
        children: [
          { kind: "leaf", paneId: "pane-1" },
          { kind: "leaf", paneId: "pane-4" },
        ],
      },
      activePaneId: "pane-4",
      activeActivity: "prs",
      checked: ["/repo/a"],
      focused: "/repo/b",
    };

    saveWorkspaceSession("ws-1", snapshot);
    const loaded = loadWorkspaceSession("ws-1", new Set(["/repo/a", "/repo/b"]));

    expect(loaded).toEqual(snapshot);
    expect(maxPaneSeq(loaded?.panes ?? [])).toBe(4);
  });

  it("prunes tabs and repo selections for repositories removed from workspace", () => {
    const snapshot: WorkspaceSessionSnapshot = {
      version: 1,
      panes: [
        {
          id: "pane-1",
          tabs: [
            { id: "history", kind: "history", title: "History" },
            {
              id: "file:/repo/gone:a.ts",
              kind: "file",
              title: "a.ts",
              repoPath: "/repo/gone",
              relPath: "a.ts",
            },
            {
              id: "diff:/repo/keep:b.ts:false:",
              kind: "diff",
              title: "b.ts",
              repoPath: "/repo/keep",
              filePath: "b.ts",
              staged: false,
            },
          ],
          activeTabId: "file:/repo/gone:a.ts",
        },
      ],
      layout: { kind: "leaf", paneId: "pane-1" },
      activePaneId: "pane-1",
      activeActivity: "git",
      checked: ["/repo/gone", "/repo/keep"],
      focused: "/repo/gone",
    };

    saveWorkspaceSession("ws-2", snapshot);
    const loaded = loadWorkspaceSession("ws-2", new Set(["/repo/keep"]));

    expect(loaded).not.toBeNull();
    expect(loaded!.panes[0].tabs.map((t) => t.id)).toEqual([
      "history",
      "diff:/repo/keep:b.ts:false:",
    ]);
    expect(loaded!.panes[0].activeTabId).toBe("history");
    expect(loaded!.checked).toEqual(["/repo/keep"]);
    expect(loaded!.focused).toBeNull();
  });

  it("returns null for corrupt storage and clears saved sessions", () => {
    localStorage.setItem("onogitree_session_v1:ws-bad", "{not-json");
    expect(loadWorkspaceSession("ws-bad", new Set())).toBeNull();

    saveWorkspaceSession("ws-clear", {
      version: 1,
      panes: [
        {
          id: "pane-1",
          tabs: [{ id: "history", kind: "history", title: "History" }],
          activeTabId: "history",
        },
      ],
      layout: { kind: "leaf", paneId: "pane-1" },
      activePaneId: "pane-1",
      activeActivity: "git",
      checked: [],
      focused: null,
    });
    clearWorkspaceSession("ws-clear");
    expect(loadWorkspaceSession("ws-clear", new Set())).toBeNull();
  });
});
