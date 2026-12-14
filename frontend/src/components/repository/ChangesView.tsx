import {
  Component,
  createSignal,
  createMemo,
  createEffect,
  Show,
} from "solid-js";
import { repoStore } from "../../store/repoStore";
import { FileStatus } from "../../types/git";
import { buildFileTree, sortFiles, FileTreeNode } from "../../utils/fileTree";
import { ChangesHeader } from "./changes/ChangesHeader";
import { CommitComposer } from "./changes/CommitComposer";
import { StagedSection } from "./changes/StagedSection";
import { UnstagedSection } from "./changes/UnstagedSection";
import { CommitChangesSection } from "./changes/CommitChangesSection";
import {
  WorkingTreeFileMenu,
  type WorkingTreeFileTarget,
} from "./changes/WorkingTreeFileMenu";

interface ChangesViewProps {
  isExpanded?: boolean;
  onToggleAccordion?: () => void;
}

export const ChangesView: Component<ChangesViewProps> = (props) => {
  const [viewMode, setViewMode] = createSignal<"list" | "tree">("tree");
  const [sortBy, setSortBy] = createSignal<"path" | "name" | "status">("path");
  const [activeTab, setActiveTab] = createSignal<"workingTree" | "commit">(
    "workingTree",
  );
  const [collapsedFolders, setCollapsedFolders] = createSignal<
    Record<string, boolean>
  >({});
  const [selectedContextMenu, setSelectedContextMenu] =
    createSignal<WorkingTreeFileTarget | null>(null);

  const isExpanded = () => props.isExpanded ?? true;

  const activeRepo = () => repoStore.selectedRepo();
  const rawFiles = () => activeRepo()?.files || [];

  // Active commit tracker: when diffing a commit or expanding one in history
  const activeCommitHash = createMemo(() => {
    const diff = repoStore.selectedFileDiff();
    if (diff?.repoPath === activeRepo()?.path && diff?.commitHash) {
      return diff.commitHash;
    }
    const expanded = repoStore.expandedCommitHash();
    if (expanded) {
      return expanded;
    }
    return null;
  });

  // Automatically switch tab to 'commit' whenever a new commit is selected/diffed
  createEffect(() => {
    const hash = activeCommitHash();
    if (hash) {
      setActiveTab("commit");
    }
  });

  const sortedFiles = createMemo(() => sortFiles(rawFiles(), sortBy()));
  const stagedFiles = createMemo(() => sortedFiles().filter((f) => f.staged));
  const unstagedFiles = createMemo(() =>
    sortedFiles().filter((f) => !f.staged),
  );

  const stagedTree = createMemo(() => buildFileTree(stagedFiles()));
  const unstagedTree = createMemo(() => buildFileTree(unstagedFiles()));

  const getAllTreeFolderIds = (nodes: FileTreeNode[]): string[] => {
    const ids: string[] = [];
    const traverse = (items: FileTreeNode[]) => {
      for (const item of items) {
        if (item.isFolder) {
          ids.push(item.id);
          traverse(item.children);
        }
      }
    };
    traverse(nodes);
    return ids;
  };

  const isAllTreeFoldersCollapsed = () => {
    const allIds = [
      ...getAllTreeFolderIds(stagedTree()),
      ...getAllTreeFolderIds(unstagedTree()),
    ];
    if (allIds.length === 0) return false;
    const collapsed = collapsedFolders();
    return allIds.every((id) => collapsed[id]);
  };

  const toggleExpandAllTreeFolders = () => {
    const allIds = [
      ...getAllTreeFolderIds(stagedTree()),
      ...getAllTreeFolderIds(unstagedTree()),
    ];
    const isCollapsed = isAllTreeFoldersCollapsed();
    const next: Record<string, boolean> = {};
    for (const id of allIds) {
      next[id] = !isCollapsed;
    }
    setCollapsedFolders(next);
  };

  const toggleFolder = (folderId: string) => {
    setCollapsedFolders((prev) => ({
      ...prev,
      [folderId]: !prev[folderId],
    }));
  };

  const handleContextMenu = (e: MouseEvent, file: FileStatus) => {
    setSelectedContextMenu({ x: e.clientX, y: e.clientY, file });
  };

  return (
    <div class="flex flex-col h-full bg-carbon-surface border-t border-carbon-border select-none text-xs overflow-hidden">
      <ChangesHeader
        repo={activeRepo()}
        viewMode={viewMode()}
        onViewModeChange={setViewMode}
        sortBy={sortBy()}
        onSortByChange={setSortBy}
        isAllCollapsed={isAllTreeFoldersCollapsed()}
        onToggleExpandAll={toggleExpandAllTreeFolders}
        onStageAll={() =>
          activeRepo() && repoStore.stageFiles(activeRepo()!.path, [])
        }
        onUnstageAll={() =>
          activeRepo() && repoStore.unstageFiles(activeRepo()!.path, [])
        }
        activeTab={activeTab()}
        onTabChange={setActiveTab}
        activeCommitHash={activeCommitHash()}
        totalWorkingChanges={rawFiles().length}
        isExpanded={isExpanded()}
        onToggleAccordion={props.onToggleAccordion}
      />

      <Show when={isExpanded()}>
        <Show
          when={activeRepo()}
          fallback={
            <div class="p-6 text-center text-xs text-gray-500 font-mono">
              Select a repository to view working tree changes.
            </div>
          }
        >
          {(repo) => (
            /* Whole content area is smoothly scrollable together */
            <div class="flex-1 overflow-y-auto p-3 space-y-3">
              {/* 1. If 'commit' tab is active, show the Commit Changes Section */}
              <Show
                when={activeTab() === "commit" && activeCommitHash()}
                fallback={
                  /* 2. Default: Working Tree Changes */
                  <>
                    <CommitComposer
                      repo={repo()}
                      stagedCount={stagedFiles().length}
                    />

                    <div class="space-y-3 pt-1">
                      <StagedSection
                        repoPath={repo().path}
                        files={stagedFiles()}
                        tree={stagedTree()}
                        viewMode={viewMode()}
                        isFolderCollapsed={(id) =>
                          collapsedFolders()[id] || false
                        }
                        onToggleFolder={toggleFolder}
                        onContextMenu={handleContextMenu}
                      />

                      <UnstagedSection
                        repoPath={repo().path}
                        files={unstagedFiles()}
                        tree={unstagedTree()}
                        viewMode={viewMode()}
                        isFolderCollapsed={(id) =>
                          collapsedFolders()[id] || false
                        }
                        onToggleFolder={toggleFolder}
                        onContextMenu={handleContextMenu}
                      />
                    </div>
                  </>
                }
              >
                <CommitChangesSection
                  repoPath={repo().path}
                  commitHash={activeCommitHash()!}
                  viewMode={viewMode()}
                  onClose={() => setActiveTab("workingTree")}
                />
              </Show>
            </div>
          )}
        </Show>
      </Show>

      {/* Right Click File Context Menu */}
      <Show when={activeRepo()}>
        {(repo) => (
          <Show when={selectedContextMenu()}>
            {(target) => (
              <WorkingTreeFileMenu
                repoPath={repo().path}
                target={target()}
                onClose={() => setSelectedContextMenu(null)}
              />
            )}
          </Show>
        )}
      </Show>
    </div>
  );
};
