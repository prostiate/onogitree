import {
  batch,
  createMemo,
  createSignal,
  For,
  Show,
  type Component,
  type JSX,
} from "solid-js";
import { historyStore } from "../../store/historyStore";
import { repoStore } from "../../store/repoStore";
import {
  workspaceStore,
  type WorkspaceCommitDiffTab,
} from "../../store/workspaceStore";
import type { MultiRepoCommit } from "../../types/git";
import { ContextMenu, type MenuItem } from "../common/ContextMenu";
import { CommitCompareInspector } from "./CommitCompareInspector";
import { GitGraphHistoryView } from "./GitGraphHistoryView";
import { buildCommitContextMenuItems } from "./historyCommitMenu";
import { HistoryFilterBar } from "./HistoryFilterBar";
import { GroupedHistoryView } from "./GroupedHistoryView";
import {
  UnifiedTimelineView,
  type ScrollToCommitRequest,
} from "./UnifiedTimelineView";
import { HistoryDiffInspector } from "./HistoryDiffInspector";

function toCommitDiffTab(commit: MultiRepoCommit): WorkspaceCommitDiffTab {
  return {
    id: `commit:${commit.repoPath}:${commit.hash}`,
    kind: "commit-diff",
    title: `${commit.shortHash} · ${commit.repoName}`,
    repoPath: commit.repoPath,
    repoName: commit.repoName,
    hash: commit.hash,
    shortHash: commit.shortHash,
    subject: commit.subject,
  };
}

interface HistoryCanvasProps {
  children: JSX.Element;
}

export const HistoryCanvas: Component<HistoryCanvasProps> = (props) => {
  const [inspectedCommit, setInspectedCommit] =
    createSignal<MultiRepoCommit | null>(null);
  const [comparePair, setComparePair] = createSignal<{
    base: MultiRepoCommit;
    target: MultiRepoCommit;
  } | null>(null);
  const [collapsedRepos, setCollapsedRepos] = createSignal<Set<string>>(
    new Set(),
  );
  const [scrollRequest, setScrollRequest] =
    createSignal<ScrollToCommitRequest | null>(null);
  const [contextMenu, setContextMenu] = createSignal<{
    x: number;
    y: number;
    commit: MultiRepoCommit;
  } | null>(null);
  let scrollSeq = 0;
  let commitTrigger: HTMLButtonElement | undefined;
  let canvas: HTMLDivElement | undefined;

  const locateCommit = (commit: MultiRepoCommit) => {
    if (collapsedRepos().has(commit.repoPath)) {
      setCollapsedRepos((prev) => {
        const next = new Set(prev);
        next.delete(commit.repoPath);
        return next;
      });
    }
    setScrollRequest({
      repoPath: commit.repoPath,
      hash: commit.hash,
      seq: ++scrollSeq,
    });
  };

  const openCommitContextMenu = (
    commit: MultiRepoCommit,
    event: MouseEvent,
  ) => {
    setContextMenu({ x: event.clientX, y: event.clientY, commit });
  };

  const contextMenuItems = createMemo<MenuItem[]>(() => {
    const target = contextMenu()?.commit;
    if (!target) return [];
    return buildCommitContextMenuItems({
      target,
      currentInspected: inspectedCommit(),
      toCommitDiffTab,
      onCompare: (base, compareTarget) => {
        setInspectedCommit(null);
        setComparePair({ base, target: compareTarget });
      },
    });
  });

  const groupPaths = createMemo(() =>
    Object.keys(historyStore.groupedCommits()),
  );
  const allGroupsCollapsed = createMemo(() => {
    const paths = groupPaths();
    if (paths.length === 0) return false;
    const collapsed = collapsedRepos();
    return paths.every((path) => collapsed.has(path));
  });
  const toggleRepoCollapsed = (path: string) => {
    setCollapsedRepos((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };
  const toggleAllGroups = () => {
    if (allGroupsCollapsed()) {
      setCollapsedRepos(new Set<string>());
    } else {
      setCollapsedRepos(new Set(groupPaths()));
    }
  };

  const repositories = createMemo(() => {
    const activePaths = new Set(workspaceStore.effectiveRepoPaths());
    return repoStore
      .repositories()
      .filter((repo) => activePaths.has(repo.path));
  });
  const selected = (commit: MultiRepoCommit) => {
    const current = historyStore.selectedCommit();
    return (
      current?.repoPath === commit.repoPath && current.hash === commit.hash
    );
  };
  const activeInspector = createMemo(() => {
    const commit = inspectedCommit();
    return commit && selected(commit) ? commit : null;
  });

  const graphTargetRepo = createMemo(() => {
    const filter = historyStore.repoFilter();
    const list = repositories();
    if (filter) {
      return list.find((r) => r.path === filter) ?? list[0] ?? null;
    }
    return list[0] ?? null;
  });

  const graphCommits = createMemo(() => {
    const repo = graphTargetRepo();
    if (!repo) return [];
    return historyStore
      .timelineCommits()
      .filter((c) => c.repoPath === repo.path);
  });

  const inspectFromGraph = (
    commit: MultiRepoCommit,
    trigger: HTMLButtonElement,
    event: MouseEvent,
  ) => {
    if (event.ctrlKey || event.metaKey) {
      const base = inspectedCommit() ?? comparePair()?.base ?? null;
      if (base && base.repoPath === commit.repoPath && base.hash !== commit.hash) {
        setInspectedCommit(null);
        setComparePair({ base, target: commit });
        return;
      }
    }
    setComparePair(null);
    inspect(commit, trigger);
  };

  let lastClick: { key: string; at: number } | undefined;

  const inspect = (commit: MultiRepoCommit, trigger: HTMLButtonElement) => {
    const key = `${commit.repoPath}::${commit.hash}`;
    const now = Date.now();
    // Relaxed double-click (within 650ms) opens commit diff directly in a new tab.
    if (lastClick && lastClick.key === key && now - lastClick.at <= 650) {
      lastClick = undefined;
      workspaceStore.openTab(toCommitDiffTab(commit));
      return;
    }
    lastClick = { key, at: now };
    commitTrigger = trigger;
    batch(() => {
      setInspectedCommit(commit);
      void historyStore.selectCommit(commit.repoPath, commit.hash);
    });
  };
  const closeInspector = () => {
    if (commitTrigger?.isConnected) commitTrigger.focus();
    else canvas?.querySelector<HTMLInputElement>("input[type=search]")?.focus();
    historyStore.clearSelectedCommit();
    setInspectedCommit(null);
  };
  const refreshHistory = () => {
    void historyStore.loadHistoryForSelection(
      workspaceStore.effectiveRepoPaths(),
      true,
    );
  };

  return (
    <Show
      when={workspaceStore.effectiveRepoPaths().length > 0}
      fallback={props.children}
    >
      <div
        ref={canvas}
        class="flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden"
      >
        <HistoryFilterBar
          repositories={repositories()}
          onRefresh={refreshHistory}
          showExpandToggle={
            historyStore.historyMode() === "grouped" && groupPaths().length > 0
          }
          allCollapsed={allGroupsCollapsed()}
          onToggleExpandAll={toggleAllGroups}
        />
        <div class="min-h-0 flex flex-1 flex-col">
          <Show when={historyStore.repoErrors().length}>
            <ul
              role="status"
              class="max-h-24 overflow-auto border-b border-theme-border bg-theme-deleted-bg px-3 py-1.5 text-meta text-theme-deleted"
            >
              <For each={historyStore.repoErrors()}>
                {(failure) => (
                  <li class="truncate" title={failure.error}>
                    <strong>{failure.repoName}</strong> · {failure.error}
                  </li>
                )}
              </For>
            </ul>
          </Show>
          <Show
            when={historyStore.timelineCommits().length}
            fallback={
              <div role="status" class="flex-1 p-4 text-meta text-theme-muted">
                {historyStore.isLoadingHistory()
                  ? "Loading commit history…"
                  : historyStore.searchQuery().trim()
                    ? "No commits match your search."
                    : "No commits to show."}
              </div>
            }
          >
            <Show
              when={historyStore.historyMode() === "graph"}
              fallback={
                <Show
                  when={historyStore.historyMode() === "timeline"}
                  fallback={
                    <GroupedHistoryView
                      groups={historyStore.groupedCommits()}
                      collapsedRepos={collapsedRepos()}
                      onToggleRepo={toggleRepoCollapsed}
                      isSelected={selected}
                      onSelect={inspect}
                      onContextMenu={openCommitContextMenu}
                      scrollRequest={scrollRequest()}
                    />
                  }
                >
                  <UnifiedTimelineView
                    commits={historyStore.timelineCommits()}
                    isSelected={selected}
                    onSelect={inspect}
                    onContextMenu={openCommitContextMenu}
                    scrollRequest={scrollRequest()}
                  />
                </Show>
              }
            >
              <GitGraphHistoryView
                commits={graphCommits()}
                repoName={graphTargetRepo()?.name ?? "Repository"}
                isSelected={selected}
                compareBaseHash={comparePair()?.base.hash}
                compareTargetHash={comparePair()?.target.hash}
                onSelect={inspectFromGraph}
                onContextMenu={openCommitContextMenu}
              />
            </Show>
          </Show>
          <Show when={comparePair()}>
            {(pair) => (
              <CommitCompareInspector
                base={pair().base}
                target={pair().target}
                onSwap={() =>
                  setComparePair({ base: pair().target, target: pair().base })
                }
                onClose={() => setComparePair(null)}
              />
            )}
          </Show>
          <Show when={!comparePair() && activeInspector()}>
            {(commit) => (
              <HistoryDiffInspector
                commit={commit()}
                onClose={closeInspector}
                onLocateCommit={() => locateCommit(commit())}
                onOpenInTab={() =>
                  workspaceStore.openTab(toCommitDiffTab(commit()))
                }
                onOpenInSplit={() =>
                  workspaceStore.openTabInSplit(toCommitDiffTab(commit()))
                }
              />
            )}
          </Show>
          <ContextMenu
            x={contextMenu()?.x ?? 0}
            y={contextMenu()?.y ?? 0}
            isOpen={contextMenu() !== null}
            items={contextMenuItems()}
            onClose={() => setContextMenu(null)}
          />
        </div>
      </div>
    </Show>
  );
};
