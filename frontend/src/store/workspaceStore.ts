import {
  batch,
  createMemo,
  createRoot,
  createSignal,
  type Accessor,
} from "solid-js";
import type { RepoStatus } from "../types/git";
export {
  MAX_WORKSPACE_PANES,
  type DropZone,
  type WorkspaceActivity,
  type WorkspaceCommitDiffTab,
  type WorkspaceDiffTab,
  type WorkspaceFileTab,
  type WorkspaceLayoutNode,
  type WorkspacePane,
  type WorkspacePrTab,
  type WorkspaceTab,
} from "../types/workspace";
import type {
  DropZone,
  WorkspaceActivity,
  WorkspaceLayoutNode,
  WorkspacePane,
  WorkspaceTab,
} from "../types/workspace";
import { repoStore } from "./repoStore";
import {
  maxPaneSeq,
  type WorkspaceSessionSnapshot,
} from "../utils/workspaceSession";
import {
  clearNonHistoryTabsInPane,
  keepOnlyTabInPane,
  pinTabInPaneList,
  removePaneFromLayout,
  splitLayoutTree,
  trimTabsToRightInPane,
  updateBranchWeightsInLayout,
  upsertTabInPane,
} from "./workspacePaneOps";

export function createWorkspaceStore(
  repositories: Accessor<readonly Pick<RepoStatus, "path" | "isDirty">[]>,
) {
  let paneSeq = 1;
  const initialPaneId = `pane-${paneSeq}`;
  const [activeActivity, setActiveActivity] =
    createSignal<WorkspaceActivity>("git");
  const [checked, setChecked] = createSignal<string[]>([]);
  const [focused, setFocused] = createSignal<string | null>(null);
  const [previousChecked, setPreviousChecked] = createSignal<string[]>([]);
  const [panes, setPanes] = createSignal<WorkspacePane[]>([
    { id: initialPaneId, tabs: [], activeTabId: null },
  ]);
  const [layout, setLayout] = createSignal<WorkspaceLayoutNode>({
    kind: "leaf",
    paneId: initialPaneId,
  });
  const [activePaneId, setActivePaneId] = createSignal<string>(initialPaneId);

  const activePane = createMemo(
    () => panes().find((pane) => pane.id === activePaneId()) ?? panes()[0],
  );
  const openTabs = createMemo(() => activePane()?.tabs ?? []);
  const activeTabId = createMemo(() => activePane()?.activeTabId ?? null);

  const repoPaths = createMemo(
    () => repositories().map((repo) => repo.path),
    [],
    {
      equals: (previous, next) =>
        previous.length === next.length &&
        previous.every((path, index) => path === next[index]),
    },
  );
  const knownPaths = createMemo(() => new Set(repoPaths()));
  const checkedRepoPaths = createMemo(() =>
    checked().filter((path) => knownPaths().has(path)),
  );
  const previousCheckedRepoPaths = createMemo(() =>
    previousChecked().filter((path) => knownPaths().has(path)),
  );
  const focusedRepoPath = createMemo(() => {
    const path = focused();
    return path !== null && knownPaths().has(path) ? path : null;
  });
  const effectiveRepoPaths = createMemo(() => {
    const path = focusedRepoPath();
    if (path !== null) return [path];
    const paths = checkedRepoPaths();
    return paths.length ? paths : repoPaths();
  });

  function selectRepos(paths: string[]) {
    batch(() => { setChecked(paths); setFocused(null); setPreviousChecked([]); });
  }

  function toggleRepoChecked(path: string) {
    if (!knownPaths().has(path)) return;
    const paths = focusedRepoPath() === null ? checkedRepoPaths() : previousCheckedRepoPaths();
    selectRepos(paths.includes(path) ? paths.filter((v) => v !== path) : [...paths, path]);
  }

  function focusSingleRepo(path: string) {
    if (!knownPaths().has(path)) return;
    batch(() => {
      if (focusedRepoPath() === null) setPreviousChecked(checkedRepoPaths());
      setChecked([]);
      setFocused(path);
    });
  }

  function setActivePane(paneId: string) {
    if (panes().some((pane) => pane.id === paneId)) setActivePaneId(paneId);
  }

  function openTabInPane(paneId: string, tab: WorkspaceTab) {
    batch(() => {
      setPanes((current) => upsertTabInPane(current, paneId, tab));
      setActivePaneId(paneId);
    });
  }

  function pinTabInPane(paneId: string, tabId: string) {
    setPanes((current) => pinTabInPaneList(current, paneId, tabId));
  }

  function openTab(tab: WorkspaceTab) {
    openTabInPane(activePane().id, tab);
  }

  function splitPane(
    sourcePaneId: string,
    initialTab?: WorkspaceTab,
    zone: "left" | "right" | "top" | "bottom" = "right",
  ) {
    const current = panes();
    const sourceIndex = current.findIndex((pane) => pane.id === sourcePaneId);
    if (sourceIndex === -1) return;
    const source = current[sourceIndex];
    const fallbackTab =
      source.tabs.find((t) => t.id === source.activeTabId) ??
      source.tabs[0] ?? {
        id: "history",
        kind: "history" as const,
        title: "History",
      };
    const seedTab = initialTab ?? fallbackTab;
    const newPaneId = `pane-${++paneSeq}`;
    const newPane: WorkspacePane = {
      id: newPaneId,
      tabs: [{ ...seedTab, isPreview: false }],
      activeTabId: seedTab.id,
    };
    const next = [...current];
    next.splice(sourceIndex + 1, 0, newPane);
    batch(() => {
      setPanes(next);
      setLayout((prev) => splitLayoutTree(prev, sourcePaneId, newPaneId, zone));
      setActivePaneId(newPaneId);
    });
  }

  function openTabInSplit(tab: WorkspaceTab) {
    splitPane(activePane().id, tab, "right");
  }

  function closePane(paneId: string) {
    const current = panes();
    if (current.length <= 1) return;
    const index = current.findIndex((pane) => pane.id === paneId);
    if (index === -1) return;
    const remaining = current.filter((pane) => pane.id !== paneId);
    batch(() => {
      setPanes(remaining);
      setLayout(
        (prev) =>
          removePaneFromLayout(prev, paneId) ?? {
            kind: "leaf",
            paneId: remaining[0].id,
          },
      );
      if (activePaneId() === paneId) {
        const fallback = remaining[index] ?? remaining[index - 1] ?? remaining[0];
        setActivePaneId(fallback.id);
      }
    });
  }

  function closeTabInPane(paneId: string, id: string) {
    const current = panes();
    const pane = current.find((p) => p.id === paneId);
    if (!pane) return;
    const index = pane.tabs.findIndex((tab) => tab.id === id);
    if (index === -1) return;
    const remaining = pane.tabs.filter((tab) => tab.id !== id);
    if (remaining.length === 0 && current.length > 1) {
      closePane(paneId);
      return;
    }
    const nextActiveId =
      pane.activeTabId === id
        ? (remaining[index]?.id ?? remaining[index - 1]?.id ?? null)
        : pane.activeTabId;
    setPanes((list) =>
      list.map((p) =>
        p.id === paneId ? { ...p, tabs: remaining, activeTabId: nextActiveId } : p,
      ),
    );
  }

  function closeTab(id: string) {
    closeTabInPane(activePane().id, id);
  }

  function setActiveTabInPane(paneId: string, id: string) {
    const pane = panes().find((p) => p.id === paneId);
    if (!pane || !pane.tabs.some((tab) => tab.id === id)) return;
    batch(() => {
      setPanes((list) =>
        list.map((p) => (p.id === paneId ? { ...p, activeTabId: id } : p)),
      );
      setActivePaneId(paneId);
    });
  }

  function closeOtherTabsInPane(paneId: string, keepTabId: string) {
    setPanes((list) => keepOnlyTabInPane(list, paneId, keepTabId));
  }

  function closeTabsToRightInPane(paneId: string, tabId: string) {
    setPanes((list) => trimTabsToRightInPane(list, paneId, tabId));
  }

  function closeAllTabsInPane(paneId: string) {
    const current = panes();
    const pane = current.find((p) => p.id === paneId);
    if (!pane) return;
    if (!pane.tabs.some((t) => t.kind === "history") && current.length > 1) {
      closePane(paneId);
      return;
    }
    setPanes((list) => clearNonHistoryTabsInPane(list, paneId));
  }

  function moveTabToPane(fromPaneId: string, tabId: string, toPaneId: string) {
    if (fromPaneId === toPaneId) return;
    const fromPane = panes().find((p) => p.id === fromPaneId);
    const tab = fromPane?.tabs.find((t) => t.id === tabId);
    if (!tab || tab.kind === "history") return;
    batch(() => {
      openTabInPane(toPaneId, tab);
      closeTabInPane(fromPaneId, tabId);
    });
  }

  function dropTabOnPane(
    fromPaneId: string,
    tabId: string,
    targetPaneId: string,
    zone: DropZone,
  ) {
    if (zone === "center") {
      moveTabToPane(fromPaneId, tabId, targetPaneId);
      return;
    }
    const current = panes();
    const fromPane = current.find((p) => p.id === fromPaneId);
    const tab = fromPane?.tabs.find((t) => t.id === tabId);
    if (!tab) return;

    batch(() => {
      splitPane(targetPaneId, tab, zone);
      // Move dynamic tab out of source pane if source still has other tabs (VS Code behavior).
      if (tab.kind !== "history" && fromPane && fromPane.tabs.length > 1) {
        closeTabInPane(fromPaneId, tabId);
      }
    });
  }

  function updateBranchWeights(branchId: string, weights: number[]) {
    setLayout((prev) => updateBranchWeightsInLayout(prev, branchId, weights));
  }

  function resetToHistory() {
    const historyTab: WorkspaceTab = {
      id: "history",
      kind: "history",
      title: "History",
    };
    const nextPaneId = `pane-${++paneSeq}`;
    batch(() => {
      setPanes([
        { id: nextPaneId, tabs: [historyTab], activeTabId: historyTab.id },
      ]);
      setLayout({ kind: "leaf", paneId: nextPaneId });
      setActivePaneId(nextPaneId);
    });
  }

  function hasOpenTab(id: string) {
    return panes().some((pane) => pane.tabs.some((tab) => tab.id === id));
  }

  function exportSessionSnapshot(): WorkspaceSessionSnapshot {
    const act = activeActivity();
    return {
      version: 1,
      panes: panes(),
      layout: layout(),
      activePaneId: activePaneId(),
      activeActivity: act === "settings" ? "git" : act,
      checked: checkedRepoPaths(),
      focused: focusedRepoPath(),
    };
  }

  function restoreSessionSnapshot(snapshot: WorkspaceSessionSnapshot) {
    paneSeq = Math.max(paneSeq, maxPaneSeq(snapshot.panes));
    batch(() => {
      setPanes(snapshot.panes);
      setLayout(snapshot.layout);
      setActivePaneId(snapshot.activePaneId);
      setActiveActivity(snapshot.activeActivity);
      setChecked(snapshot.checked);
      setFocused(snapshot.focused);
      setPreviousChecked([]);
    });
  }

  return {
    activeActivity,
    setActiveActivity,
    checkedRepoPaths,
    focusedRepoPath,
    previousCheckedRepoPaths,
    previousEffectiveRepoPaths() {
      if (focusedRepoPath() === null) return [];
      const paths = previousCheckedRepoPaths();
      return paths.length ? paths : repoPaths();
    },
    repoPaths,
    effectiveRepoPaths,
    toggleRepoChecked,
    focusSingleRepo,
    restoreMultiSelect() {
      if (focused() !== null) selectRepos(previousCheckedRepoPaths());
    },
    selectAllRepos() {
      selectRepos(repoPaths());
    },
    selectDirtyRepos() {
      selectRepos(
        repositories().filter((r) => r.isDirty).map((r) => r.path),
      );
    },
    clearRepoSelection() {
      selectRepos([]);
    },
    panes,
    layout,
    updateBranchWeights,
    activePaneId,
    setActivePane,
    openTabs,
    activeTabId,
    openTab,
    openTabInPane,
    pinTabInPane,
    openTabInSplit,
    splitPane,
    closePane,
    closeTab,
    closeTabInPane,
    closeOtherTabsInPane,
    closeTabsToRightInPane,
    closeAllTabsInPane,
    moveTabToPane,
    dropTabOnPane,
    resetToHistory,
    hasOpenTab,
    exportSessionSnapshot,
    restoreSessionSnapshot,
    setActiveTabInPane,
    setActiveTab(id: string) {
      setActiveTabInPane(activePane().id, id);
    },
  };
}

export const workspaceStore = createRoot(() =>
  createWorkspaceStore(repoStore.repositories),
);
