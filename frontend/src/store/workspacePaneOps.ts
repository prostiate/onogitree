import type { WorkspacePane, WorkspaceTab } from "../types/workspace";

export function upsertTabInPane(
  panes: readonly WorkspacePane[],
  paneId: string,
  tab: WorkspaceTab,
): WorkspacePane[] {
  return panes.map((pane) => {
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
  });
}

export function keepOnlyTabInPane(
  panes: readonly WorkspacePane[],
  paneId: string,
  keepTabId: string,
): WorkspacePane[] {
  return panes.map((pane) => {
    if (pane.id !== paneId) return pane;
    const kept = pane.tabs.filter(
      (tab) => tab.id === keepTabId || tab.kind === "history",
    );
    const nextActive = kept.some((t) => t.id === keepTabId)
      ? keepTabId
      : (kept[0]?.id ?? null);
    return { ...pane, tabs: kept, activeTabId: nextActive };
  });
}

export function trimTabsToRightInPane(
  panes: readonly WorkspacePane[],
  paneId: string,
  tabId: string,
): WorkspacePane[] {
  return panes.map((pane) => {
    if (pane.id !== paneId) return pane;
    const index = pane.tabs.findIndex((t) => t.id === tabId);
    if (index === -1) return pane;
    const kept = pane.tabs.filter(
      (tab, i) => i <= index || tab.kind === "history",
    );
    const nextActive = kept.some((t) => t.id === pane.activeTabId)
      ? pane.activeTabId
      : (kept[kept.length - 1]?.id ?? null);
    return { ...pane, tabs: kept, activeTabId: nextActive };
  });
}
