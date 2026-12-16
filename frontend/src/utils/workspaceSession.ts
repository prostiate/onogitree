import type {
  WorkspaceActivity,
  WorkspaceLayoutNode,
  WorkspacePane,
  WorkspaceTab,
} from "../types/workspace";

export type PersistedWorkspaceActivity = Exclude<WorkspaceActivity, "settings">;

export interface WorkspaceSessionSnapshot {
  version: 1;
  panes: WorkspacePane[];
  layout: WorkspaceLayoutNode;
  activePaneId: string;
  activeActivity: PersistedWorkspaceActivity;
  checked: string[];
  focused: string | null;
}

const SESSION_KEY_PREFIX = "onogitree_session_v1:";

const VALID_ACTIVITIES = new Set<PersistedWorkspaceActivity>([
  "git",
  "prs",
  "explorer",
  "search",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function parseTab(raw: unknown): WorkspaceTab | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== "string" || typeof raw.title !== "string") return null;
  const isPreview = typeof raw.isPreview === "boolean" ? raw.isPreview : undefined;

  switch (raw.kind) {
    case "history":
      return { id: raw.id, kind: "history", title: raw.title, isPreview };
    case "file":
      if (typeof raw.repoPath !== "string" || typeof raw.relPath !== "string") {
        return null;
      }
      return {
        id: raw.id,
        kind: "file",
        title: raw.title,
        repoPath: raw.repoPath,
        relPath: raw.relPath,
        isPreview,
      };
    case "diff":
      if (
        typeof raw.repoPath !== "string" ||
        typeof raw.filePath !== "string" ||
        typeof raw.staged !== "boolean"
      ) {
        return null;
      }
      return {
        id: raw.id,
        kind: "diff",
        title: raw.title,
        repoPath: raw.repoPath,
        filePath: raw.filePath,
        staged: raw.staged,
        commitHash:
          typeof raw.commitHash === "string" ? raw.commitHash : undefined,
        isPreview,
      };
    case "commit-diff":
      if (
        typeof raw.repoPath !== "string" ||
        typeof raw.repoName !== "string" ||
        typeof raw.hash !== "string" ||
        typeof raw.shortHash !== "string" ||
        typeof raw.subject !== "string"
      ) {
        return null;
      }
      return {
        id: raw.id,
        kind: "commit-diff",
        title: raw.title,
        repoPath: raw.repoPath,
        repoName: raw.repoName,
        hash: raw.hash,
        shortHash: raw.shortHash,
        subject: raw.subject,
        isPreview,
      };
    case "pr":
      if (typeof raw.repoPath !== "string" || typeof raw.number !== "number") {
        return null;
      }
      return {
        id: raw.id,
        kind: "pr",
        title: raw.title,
        repoPath: raw.repoPath,
        number: raw.number,
        isPreview,
      };
    case "branches":
      if (
        typeof raw.repoPath !== "string" ||
        typeof raw.repoName !== "string"
      ) {
        return null;
      }
      return {
        id: raw.id,
        kind: "branches",
        title: raw.title,
        repoPath: raw.repoPath,
        repoName: raw.repoName,
        isPreview,
      };
    default:
      return null;
  }
}

function parseLayoutNode(raw: unknown): WorkspaceLayoutNode | null {
  if (!isRecord(raw)) return null;
  if (raw.kind === "leaf" && typeof raw.paneId === "string") {
    return { kind: "leaf", paneId: raw.paneId };
  }
  if (
    raw.kind === "branch" &&
    typeof raw.id === "string" &&
    (raw.direction === "horizontal" || raw.direction === "vertical") &&
    Array.isArray(raw.children) &&
    Array.isArray(raw.weights) &&
    raw.children.length === raw.weights.length &&
    raw.children.length > 0
  ) {
    const children: WorkspaceLayoutNode[] = [];
    for (const child of raw.children) {
      const parsed = parseLayoutNode(child);
      if (!parsed) return null;
      children.push(parsed);
    }
    const weights = raw.weights.filter(
      (w): w is number => typeof w === "number" && Number.isFinite(w) && w > 0,
    );
    if (weights.length !== children.length) return null;
    return {
      kind: "branch",
      id: raw.id,
      direction: raw.direction,
      children,
      weights,
    };
  }
  return null;
}

function collectLeafPaneIds(node: WorkspaceLayoutNode, out: Set<string>) {
  if (node.kind === "leaf") {
    out.add(node.paneId);
    return;
  }
  for (const child of node.children) collectLeafPaneIds(child, out);
}

function normalizeLayoutForPanes(
  layout: WorkspaceLayoutNode | null,
  panes: WorkspacePane[],
): WorkspaceLayoutNode {
  if (layout) {
    const leafIds = new Set<string>();
    collectLeafPaneIds(layout, leafIds);
    if (
      leafIds.size === panes.length &&
      panes.every((pane) => leafIds.has(pane.id))
    ) {
      return layout;
    }
  }
  return { kind: "leaf", paneId: panes[0].id };
}

export function maxPaneSeq(panes: readonly WorkspacePane[]): number {
  let max = 1;
  for (const pane of panes) {
    const match = /^pane-(\d+)$/.exec(pane.id);
    if (match) {
      const num = Number(match[1]);
      if (Number.isFinite(num) && num > max) max = num;
    }
  }
  return max;
}

export function saveWorkspaceSession(
  workspaceId: string,
  snapshot: WorkspaceSessionSnapshot,
): void {
  if (!workspaceId) return;
  try {
    localStorage.setItem(
      `${SESSION_KEY_PREFIX}${workspaceId}`,
      JSON.stringify(snapshot),
    );
  } catch {
    // Storage can be unavailable or full.
  }
}

export function loadWorkspaceSession(
  workspaceId: string,
  knownRepoPaths: ReadonlySet<string>,
): WorkspaceSessionSnapshot | null {
  if (!workspaceId) return null;
  let parsed: unknown;
  try {
    const raw = localStorage.getItem(`${SESSION_KEY_PREFIX}${workspaceId}`);
    if (!raw) return null;
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || parsed.version !== 1 || !Array.isArray(parsed.panes)) {
    return null;
  }

  const filterRepos = knownRepoPaths.size > 0;
  const panes: WorkspacePane[] = [];
  for (const rawPane of parsed.panes) {
    if (!isRecord(rawPane) || typeof rawPane.id !== "string" || !Array.isArray(rawPane.tabs)) {
      continue;
    }
    const tabs = rawPane.tabs
      .map(parseTab)
      .filter((tab): tab is WorkspaceTab => tab !== null)
      .filter((tab) => {
        if (!filterRepos || tab.kind === "history") return true;
        return knownRepoPaths.has(tab.repoPath);
      });
    if (tabs.length === 0) continue;

    const activeTabId =
      typeof rawPane.activeTabId === "string" &&
      tabs.some((tab) => tab.id === rawPane.activeTabId)
        ? rawPane.activeTabId
        : tabs[0].id;
    panes.push({ id: rawPane.id, tabs, activeTabId });
  }

  if (panes.length === 0) return null;

  const layout = normalizeLayoutForPanes(parseLayoutNode(parsed.layout), panes);
  const activePaneId =
    typeof parsed.activePaneId === "string" &&
    panes.some((pane) => pane.id === parsed.activePaneId)
      ? parsed.activePaneId
      : panes[0].id;
  const activeActivity: PersistedWorkspaceActivity =
    typeof parsed.activeActivity === "string" &&
    VALID_ACTIVITIES.has(parsed.activeActivity as PersistedWorkspaceActivity)
      ? (parsed.activeActivity as PersistedWorkspaceActivity)
      : "git";

  const checked = Array.isArray(parsed.checked)
    ? parsed.checked.filter(
        (p): p is string =>
          typeof p === "string" && (!filterRepos || knownRepoPaths.has(p)),
      )
    : [];
  const focused =
    typeof parsed.focused === "string" &&
    (!filterRepos || knownRepoPaths.has(parsed.focused))
      ? parsed.focused
      : null;

  return {
    version: 1,
    panes,
    layout,
    activePaneId,
    activeActivity,
    checked,
    focused,
  };
}

export function clearWorkspaceSession(workspaceId?: string): void {
  try {
    if (workspaceId) {
      localStorage.removeItem(`${SESSION_KEY_PREFIX}${workspaceId}`);
      return;
    }
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(SESSION_KEY_PREFIX)) toRemove.push(key);
    }
    for (const key of toRemove) localStorage.removeItem(key);
  } catch {
    // Ignore storage errors.
  }
}
