import { createRoot, createSignal } from "solid-js";
import { describe, expect, it } from "vitest";
import { createWorkspaceStore } from "./workspaceStore";

const repos = [
  { path: "/repo1", isDirty: false },
  { path: "/repo2", isDirty: true },
  { path: "/repo3", isDirty: false },
  { path: "/repo4", isDirty: true },
];

describe("workspaceStore", () => {
  it("offers a return to the implicit all-repository view after focusing", () =>
    createRoot((dispose) => {
      const store = createWorkspaceStore(() => repos);
      store.focusSingleRepo("/repo2");
      expect(store.previousEffectiveRepoPaths?.()).toEqual([
        "/repo1",
        "/repo2",
        "/repo3",
        "/repo4",
      ]);
      store.restoreMultiSelect();
      expect(store.effectiveRepoPaths()).toHaveLength(4);
      expect(store.checkedRepoPaths()).toEqual([]);
      dispose();
    }));

  it("keeps the effective path list stable across status-only refreshes", () =>
    createRoot((dispose) => {
      const [repositories, setRepositories] = createSignal(repos);
      const store = createWorkspaceStore(repositories);
      const paths = store.effectiveRepoPaths();
      setRepositories(
        repos.map((repo) => ({ ...repo, isDirty: !repo.isDirty })),
      );
      expect(store.effectiveRepoPaths()).toBe(paths);
      dispose();
    }));

  it("uses the three checked repositories", () =>
    createRoot((dispose) => {
      const store = createWorkspaceStore(() => repos);
      for (const path of ["/repo1", "/repo2", "/repo3"]) {
        store.toggleRepoChecked(path);
      }
      expect(store.effectiveRepoPaths()).toEqual([
        "/repo1",
        "/repo2",
        "/repo3",
      ]);
      dispose();
    }));

  it("restores the checked repositories after changing single focus", () =>
    createRoot((dispose) => {
      const store = createWorkspaceStore(() => repos);
      for (const path of ["/repo1", "/repo2", "/repo3"]) {
        store.toggleRepoChecked(path);
      }
      store.focusSingleRepo("/repo2");
      store.focusSingleRepo("/repo4");
      expect(store.effectiveRepoPaths()).toEqual(["/repo4"]);
      expect(store.previousCheckedRepoPaths()).toEqual([
        "/repo1",
        "/repo2",
        "/repo3",
      ]);
      store.restoreMultiSelect();
      expect(store.effectiveRepoPaths()).toEqual([
        "/repo1",
        "/repo2",
        "/repo3",
      ]);
      dispose();
    }));

  it("falls back to all live workspace repos when the selection is empty", () =>
    createRoot((dispose) => {
      const [repositories, setRepositories] = createSignal(repos);
      const store = createWorkspaceStore(repositories);
      expect(store.effectiveRepoPaths()).toEqual([
        "/repo1",
        "/repo2",
        "/repo3",
        "/repo4",
      ]);
      store.focusSingleRepo("/repo4");
      store.selectAllRepos();
      expect(store.checkedRepoPaths()).toEqual([
        "/repo1",
        "/repo2",
        "/repo3",
        "/repo4",
      ]);
      store.selectDirtyRepos();
      expect(store.effectiveRepoPaths()).toEqual(["/repo2", "/repo4"]);
      store.clearRepoSelection();
      expect(store.checkedRepoPaths()).toEqual([]);
      setRepositories(repos.slice(0, 2));
      expect(store.effectiveRepoPaths()).toEqual(["/repo1", "/repo2"]);
      dispose();
    }));

  it("activates an existing tab without replacing it and selects a neighbor on close", () =>
    createRoot((dispose) => {
      const store = createWorkspaceStore(() => repos);
      const history = {
        id: "history",
        kind: "history",
        title: "History",
      } as const;
      const file = {
        id: "file",
        kind: "file",
        title: "README",
        repoPath: "/repo1",
        relPath: "README",
      } as const;
      store.openTab(history);
      store.openTab(file);
      store.openTab({ ...history, title: "Duplicate" });
      expect(store.openTabs()).toEqual([history, file]);
      expect(store.activeTabId()).toBe("history");
      store.closeTab("history");
      expect(store.activeTabId()).toBe("file");
      dispose();
    }));

  it("supports up to 4 split panes, independent commit-diff tabs, and auto-closing empty secondary panes", () =>
    createRoot((dispose) => {
      const store = createWorkspaceStore(() => repos);
      const history = {
        id: "history",
        kind: "history",
        title: "History",
      } as const;
      const commitA = {
        id: "commit:/repo1:aaaa111",
        kind: "commit-diff",
        title: "aaaa111 · repo1",
        repoPath: "/repo1",
        repoName: "repo1",
        hash: "aaaa1111111",
        shortHash: "aaaa111",
        subject: "First commit",
      } as const;
      const commitB = {
        id: "commit:/repo2:bbbb222",
        kind: "commit-diff",
        title: "bbbb222 · repo2",
        repoPath: "/repo2",
        repoName: "repo2",
        hash: "bbbb2222222",
        shortHash: "bbbb222",
        subject: "Second commit",
      } as const;

      store.openTab(history);
      expect(store.panes()).toHaveLength(1);

      store.openTabInSplit(commitA);
      expect(store.panes()).toHaveLength(2);
      expect(store.activePaneId()).toBe(store.panes()[1].id);
      expect(store.openTabs()).toEqual([{ ...commitA, isPreview: false }]);

      store.openTabInSplit(commitB);
      store.splitPane(store.activePaneId());
      expect(store.panes()).toHaveLength(4);

      // Unlimited splits supported for wide monitors.
      store.splitPane(store.activePaneId());
      expect(store.panes()).toHaveLength(5);

      // Closing the only tab in a secondary pane closes that pane.
      const secondPaneId = store.panes()[1].id;
      store.closeTabInPane(secondPaneId, commitA.id);
      expect(store.panes()).toHaveLength(4);

      // Closing down to 1 pane never deletes the last remaining pane.
      for (const pane of store.panes().slice(1)) {
        store.closePane(pane.id);
      }
      expect(store.panes()).toHaveLength(1);
      store.closePane(store.panes()[0].id);
      expect(store.panes()).toHaveLength(1);
      dispose();
    }));

  it("replaces preview tabs on single-click and pins them on double-click (VS Code style)", () =>
    createRoot((dispose) => {
      const store = createWorkspaceStore(() => repos);
      const diffA = {
        id: "diff:/repo1:a.ts:false",
        kind: "diff",
        title: "a.ts",
        repoPath: "/repo1",
        filePath: "a.ts",
        staged: false,
        isPreview: true,
      } as const;
      const diffB = {
        id: "diff:/repo1:b.ts:false",
        kind: "diff",
        title: "b.ts",
        repoPath: "/repo1",
        filePath: "b.ts",
        staged: false,
        isPreview: true,
      } as const;

      store.openTab(diffA);
      expect(store.openTabs()).toEqual([diffA]);

      // Opening another preview tab replaces diffA.
      store.openTab(diffB);
      expect(store.openTabs()).toEqual([diffB]);

      // Pinning diffB (double-click) removes preview flag so next preview opens as new tab.
      store.pinTabInPane(store.activePaneId(), diffB.id);
      expect(store.openTabs()[0].isPreview).toBe(false);

      store.openTab(diffA);
      expect(store.openTabs().map((t) => t.id)).toEqual([diffB.id, diffA.id]);

      // Dragging diffA to the right zone splits horizontally, then bottom splits vertically.
      const firstPaneId = store.panes()[0].id;
      store.dropTabOnPane(firstPaneId, diffA.id, firstPaneId, "right");
      expect(store.panes()).toHaveLength(2);
      expect(store.layout().kind).toBe("branch");
      expect(store.panes()[0].tabs.map((t) => t.id)).toEqual([diffB.id]);
      expect(store.panes()[1].tabs.map((t) => t.id)).toEqual([diffA.id]);
      expect(store.panes()[1].tabs[0].isPreview).toBe(false);

      const secondPaneId = store.panes()[1].id;
      store.splitPane(secondPaneId, diffB, "bottom");
      expect(store.panes()).toHaveLength(3);
      const rootLayout = store.layout();
      expect(rootLayout.kind).toBe("branch");
      if (rootLayout.kind === "branch") {
        expect(rootLayout.direction).toBe("horizontal");
        expect(rootLayout.children[1].kind).toBe("branch");
        if (rootLayout.children[1].kind === "branch") {
          expect(rootLayout.children[1].direction).toBe("vertical");
        }
      }
      dispose();
    }));
});
