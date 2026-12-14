import {
  batch,
  createMemo,
  createRoot,
  createSignal,
  type Accessor,
} from "solid-js";
import type { RepoStatus } from "../types/git";
import { repoStore } from "./repoStore";

export type WorkspaceActivity = "git" | "prs" | "explorer" | "settings";

interface WorkspaceTabBase {
  id: string;
  title: string;
}

export interface WorkspacePrTab extends WorkspaceTabBase {
  kind: "pr";
  repoPath: string;
  number: number;
}

export interface WorkspaceFileTab extends WorkspaceTabBase {
  kind: "file";
  repoPath: string;
  relPath: string;
}

export type WorkspaceTab =
  | WorkspacePrTab
  | WorkspaceFileTab
  | (WorkspaceTabBase & {
      kind: "history" | "diff";
    });

export function createWorkspaceStore(
  repositories: Accessor<readonly Pick<RepoStatus, "path" | "isDirty">[]>,
) {
  const [activeActivity, setActiveActivity] =
    createSignal<WorkspaceActivity>("git");
  const [checked, setChecked] = createSignal<string[]>([]);
  const [focused, setFocused] = createSignal<string | null>(null);
  const [previousChecked, setPreviousChecked] = createSignal<string[]>([]);
  const [openTabs, setOpenTabs] = createSignal<WorkspaceTab[]>([]);
  const [activeTabId, setActiveTabId] = createSignal<string | null>(null);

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

  function openTab(tab: WorkspaceTab) {
    batch(() => {
      if (!openTabs().some(({ id }) => id === tab.id)) {
        setOpenTabs((tabs) => [...tabs, tab]);
      }
      setActiveTabId(tab.id);
    });
  }

  function closeTab(id: string) {
    const tabs = openTabs();
    const index = tabs.findIndex((tab) => tab.id === id);
    if (index === -1) return;
    const remaining = tabs.filter((tab) => tab.id !== id);
    batch(() => {
      setOpenTabs(remaining);
      if (activeTabId() === id) {
        setActiveTabId(
          remaining[index]?.id ?? remaining[index - 1]?.id ?? null,
        );
      }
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
        repositories()
          .filter((repo) => repo.isDirty)
          .map((repo) => repo.path),
      );
    },
    clearRepoSelection() {
      selectRepos([]);
    },
    openTabs,
    activeTabId,
    openTab,
    closeTab,
    setActiveTab(id: string) {
      if (openTabs().some((tab) => tab.id === id)) setActiveTabId(id);
    },
  };
}

export const workspaceStore = createRoot(() =>
  createWorkspaceStore(repoStore.repositories),
);
