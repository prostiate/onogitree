import type {
  SplitDirection,
  WorkspaceLayoutNode,
  WorkspacePane,
  WorkspaceTab,
} from "../types/workspace";

let branchSeq = 1;

export function splitLayoutTree(
  node: WorkspaceLayoutNode,
  targetPaneId: string,
  newPaneId: string,
  zone: "left" | "right" | "top" | "bottom",
): WorkspaceLayoutNode {
  const direction: SplitDirection =
    zone === "left" || zone === "right" ? "horizontal" : "vertical";
  const insertBefore = zone === "left" || zone === "top";
  const newLeaf: WorkspaceLayoutNode = { kind: "leaf", paneId: newPaneId };

  if (node.kind === "leaf") {
    if (node.paneId !== targetPaneId) return node;
    return {
      kind: "branch",
      id: `branch-${++branchSeq}`,
      direction,
      children: insertBefore ? [newLeaf, node] : [node, newLeaf],
      weights: [1, 1],
    };
  }

  const directIdx = node.children.findIndex(
    (c) => c.kind === "leaf" && c.paneId === targetPaneId,
  );
  if (directIdx !== -1 && node.direction === direction) {
    const insertAt = insertBefore ? directIdx : directIdx + 1;
    const children = [...node.children];
    children.splice(insertAt, 0, newLeaf);
    const weights = [...node.weights];
    const half = (weights[directIdx] ?? 1) / 2;
    weights[directIdx] = half;
    weights.splice(insertAt, 0, half);
    return { ...node, children, weights };
  }

  return {
    ...node,
    children: node.children.map((child) =>
      splitLayoutTree(child, targetPaneId, newPaneId, zone),
    ),
  };
}

export function removePaneFromLayout(
  node: WorkspaceLayoutNode,
  paneId: string,
): WorkspaceLayoutNode | null {
  if (node.kind === "leaf") {
    return node.paneId === paneId ? null : node;
  }
  const nextChildren: WorkspaceLayoutNode[] = [];
  const nextWeights: number[] = [];
  for (let i = 0; i < node.children.length; i++) {
    const updated = removePaneFromLayout(node.children[i], paneId);
    if (updated) {
      nextChildren.push(updated);
      nextWeights.push(node.weights[i] ?? 1);
    }
  }
  if (nextChildren.length === 0) return null;
  if (nextChildren.length === 1) return nextChildren[0];
  return { ...node, children: nextChildren, weights: nextWeights };
}

export function updateBranchWeightsInLayout(
  node: WorkspaceLayoutNode,
  branchId: string,
  weights: number[],
): WorkspaceLayoutNode {
  if (node.kind === "leaf") return node;
  if (node.id === branchId) return { ...node, weights };
  return {
    ...node,
    children: node.children.map((c) =>
      updateBranchWeightsInLayout(c, branchId, weights),
    ),
  };
}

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

export function pinTabInPaneList(
  panes: readonly WorkspacePane[],
  paneId: string,
  tabId: string,
): WorkspacePane[] {
  return panes.map((pane) =>
    pane.id !== paneId
      ? pane
      : {
          ...pane,
          tabs: pane.tabs.map((tab) =>
            tab.id === tabId ? { ...tab, isPreview: false } : tab,
          ),
        },
  );
}

export function clearNonHistoryTabsInPane(
  panes: readonly WorkspacePane[],
  paneId: string,
): WorkspacePane[] {
  return panes.map((p) => {
    if (p.id !== paneId) return p;
    const kept = p.tabs.filter((t) => t.kind === "history");
    return { ...p, tabs: kept, activeTabId: kept[0]?.id ?? null };
  });
}
