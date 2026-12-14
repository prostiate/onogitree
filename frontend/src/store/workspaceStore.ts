import {
  batch,
  createMemo,
  createRoot,
  createSignal,
  type Accessor,
} from "solid-js";
import type { RepoStatus } from "../types/git";
import {
  MAX_WORKSPACE_PANES,
  type WorkspaceActivity,
  type WorkspaceCommitDiffTab,
  type WorkspaceDiffTab,
  type WorkspaceFileTab,
  type WorkspacePane,
  type WorkspacePrTab,
  type WorkspaceTab,
} from "../types/workspace";
import { repoStore } from "./repoStore";

export {
  MAX_WORKSPACE_PANES,
  type WorkspaceActivity,
  type WorkspaceCommitDiffTab,
  type WorkspaceDiffTab,
  type WorkspaceFileTab,
  type WorkspacePane,
  type WorkspacePrTab,
  type WorkspaceTab,
};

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
    batch(() => {
      setChecked(paths);
      setFocused(null);
      setPreviousChecked([]);
    });
  }

  function toggleRepoChecked(path: string) {
    if (!knownPaths().has(path)) return;
    const paths =
      focusedRepoPath() === null
        ? checkedRepoPaths()
        : previousCheckedRepoPaths();
    selectRepos(
      paths.includes(path)
        ? paths.filter((value) => value !== path)
        : [...paths, path],
    );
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
    if (panes().some((pane) => pane.id === paneId)) {
      setActivePaneId(paneId);
    }
  }

  function openTabInPane(paneId: string, tab: WorkspaceTab) {
    batch(() => {
      setPanes((current) =>
        current.map((pane) => {
          if (pane.id !== paneId) return pane;
          const existingIdx = pane.tabs.findIndex(({ id }) => id === tab.id);
          if (existingIdx !== -1) {
            const existing = pane.tabs[existingIdx];
            if (existing.isPreview && !tab.isPreview) {
              const updated = [...pane.tabs];
              updated[existingIdx] = { ...existing, isPreview: false };
              return { ...pane, tabs: updated, activeTabId: tab.id };
            }
            return { ...pane, activeTabId: tab.id };
          }
          if (tab.isPreview) {
            const previewIdx = pane.tabs.findIndex((t) => t.isPreview);
            if (previewIdx !== -1) {
              const updated = [...pane.tabs];
              updated[previewIdx] = tab;
              return { ...pane, tabs: updated, activeTabId: tab.id };
            }
          }
          return {
            ...pane,
            tabs: [...pane.tabs, tab],
            activeTabId: tab.id,
          };
        }),
      );
      setActivePaneId(paneId);
    });
  }

  function pinTabInPane(paneId: string, tabId: string) {
    setPanes((current) =>
      current.map((pane) => {
        if (pane.id !== paneId) return pane;
        return {
          ...pane,
          tabs: pane.tabs.map((tab) =>
            tab.id === tabId ? { ...tab, isPreview: false } : tab,
          ),
        };
      }),
    );
  }

  function openTab(tab: WorkspaceTab) {
    openTabInPane(activePane().id, tab);
  }

  function splitPane(sourcePaneId: string, initialTab?: WorkspaceTab) {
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
      tabs: [seedTab],
      activeTabId: seedTab.id,
    };
    const next = [...current];
    next.splice(sourceIndex + 1, 0, newPane);
    batch(() => {
      setPanes(next);
      setActivePaneId(newPaneId);
    });
  }

  function openTabInSplit(tab: WorkspaceTab) {
    splitPane(activePane().id, tab);
  }

  function closePane(paneId: string) {
    const current = panes();
    if (current.length <= 1) return;
    const index = current.findIndex((pane) => pane.id === paneId);
    if (index === -1) return;
    const remaining = current.filter((pane) => pane.id !== paneId);
    batch(() => {
      setPanes(remaining);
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
    const pane = panes().find((p) => p.id === paneId);
    if (!pane) return;
    const kept = pane.tabs.filter(
      (tab) => tab.id === keepTabId || tab.kind === "history",
    );
    const nextActive = kept.some((t) => t.id === keepTabId)
      ? keepTabId
      : (kept[0]?.id ?? null);
    setPanes((list) =>
      list.map((p) =>
        p.id === paneId ? { ...p, tabs: kept, activeTabId: nextActive } : p,
      ),
    );
  }

  function closeTabsToRightInPane(paneId: string, tabId: string) {
    const pane = panes().find((p) => p.id === paneId);
    if (!pane) return;
    const index = pane.tabs.findIndex((t) => t.id === tabId);
    if (index === -1) return;
    const kept = pane.tabs.filter(
      (tab, i) => i <= index || tab.kind === "history",
    );
    const nextActive = kept.some((t) => t.id === pane.activeTabId)
      ? pane.activeTabId
      : (kept[kept.length - 1]?.id ?? null);
    setPanes((list) =>
      list.map((p) =>
        p.id === paneId ? { ...p, tabs: kept, activeTabId: nextActive } : p,
      ),
    );
  }

  function closeAllTabsInPane(paneId: string) {
    const current = panes();
    const pane = current.find((p) => p.id === paneId);
    if (!pane) return;
    const kept = pane.tabs.filter((t) => t.kind === "history");
    if (kept.length === 0 && current.length > 1) {
      closePane(paneId);
      return;
    }
    setPanes((list) =>
      list.map((p) =>
        p.id === paneId
          ? { ...p, tabs: kept, activeTabId: kept[0]?.id ?? null }
          : p,
      ),
    );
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

  function hasOpenTab(id: string) {
    return panes().some((pane) => pane.tabs.some((tab) => tab.id === id));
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
        repositories()
          .filter((repo) => repo.isDirty)
          .map((repo) => repo.path),
      );
    },
    clearRepoSelection() {
      selectRepos([]);
    },
    panes,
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
    hasOpenTab,
    setActiveTabInPane,
    setActiveTab(id: string) {
      setActiveTabInPane(activePane().id, id);
    },
  };
}

export const workspaceStore = createRoot(() =>
  createWorkspaceStore(repoStore.repositories),
);
