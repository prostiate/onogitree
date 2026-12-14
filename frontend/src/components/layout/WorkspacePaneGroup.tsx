import {
  Component,
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createSignal,
  lazy,
  onCleanup,
} from "solid-js";
import { explorerStore } from "../../store/explorerStore";
import { repoStore } from "../../store/repoStore";
import {
  workspaceStore,
  type WorkspaceCommitDiffTab,
  type WorkspaceDiffTab,
  type WorkspaceFileTab,
  type WorkspacePane,
  type WorkspacePrTab,
  type WorkspaceTab,
} from "../../store/workspaceStore";
import type { RepoStatus } from "../../types/git";
import { CommitDiffTabView } from "../history/CommitDiffTabView";
import { DiffViewer } from "../repository/DiffViewer";
import { WorkspaceHistoryView } from "./WorkspaceHistoryView";
import { HISTORY_TAB_ID, WorkspaceTabBar } from "./WorkspaceTabBar";

const PrDetailView = lazy(() => import("../pr/PrDetailView"));
const CodeReaderView = lazy(() =>
  import("../explorer/CodeReaderView").then((module) => ({
    default: module.CodeReaderView,
  })),
);

const HISTORY_TAB: WorkspaceTab = {
  id: HISTORY_TAB_ID,
  kind: "history",
  title: "History",
};

interface WorkspacePaneGroupProps {
  selectedRepo: RepoStatus | null | undefined;
  diffTabId: string;
  onOpenRepo: () => void;
  onBranchPickerOpen: (repo: RepoStatus) => void;
}

export const WorkspacePaneGroup: Component<WorkspacePaneGroupProps> = (
  props,
) => {
  let containerRef: HTMLElement | undefined;
  const [weights, setWeights] = createSignal<number[]>([1]);
  const [dropTarget, setDropTarget] = createSignal<{
    paneId: string;
    zone: "left" | "right" | "center";
  } | null>(null);
  let dragState:
    | {
        index: number;
        startX: number;
        startLeft: number;
        startRight: number;
        totalWidth: number;
      }
    | undefined;

  createEffect(() => {
    const count = workspaceStore.panes().length;
    setWeights((prev) => {
      if (prev.length === count) return prev;
      return Array.from({ length: count }, () => 1);
    });
  });

  const handleMouseMove = (e: MouseEvent) => {
    if (!dragState || dragState.totalWidth <= 0) return;
    const { index, startX, startLeft, startRight, totalWidth } = dragState;
    const sum = startLeft + startRight;
    const currentTotal = weights().reduce((acc, w) => acc + w, 0);
    const deltaWeight = ((e.clientX - startX) / totalWidth) * currentTotal;
    const minWeight = Math.min(sum * 0.25, currentTotal * 0.15);
    const nextLeft = Math.max(
      minWeight,
      Math.min(sum - minWeight, startLeft + deltaWeight),
    );
    const nextRight = sum - nextLeft;
    setWeights((prev) =>
      prev.map((w, i) =>
        i === index ? nextLeft : i === index + 1 ? nextRight : w,
      ),
    );
  };

  const handleMouseUp = () => {
    dragState = undefined;
  };

  window.addEventListener("mousemove", handleMouseMove);
  window.addEventListener("mouseup", handleMouseUp);
  onCleanup(() => {
    window.removeEventListener("mousemove", handleMouseMove);
    window.removeEventListener("mouseup", handleMouseUp);
  });

  const handleCloseTab = (paneId: string, tabId: string) => {
    workspaceStore.closeTabInPane(paneId, tabId);
    if (tabId.startsWith("file:") && !workspaceStore.hasOpenTab(tabId)) {
      explorerStore.releaseFile(tabId);
    }
    if (tabId === props.diffTabId && !workspaceStore.hasOpenTab(tabId)) {
      repoStore.clearFileDiff();
    }
  };

  const resolveActiveTab = (pane: WorkspacePane): WorkspaceTab | undefined => {
    return (
      pane.tabs.find((tab) => tab.id === pane.activeTabId) ?? pane.tabs[0]
    );
  };

  return (
    <main
      ref={containerRef}
      class="flex-1 min-w-0 bg-theme-canvas flex flex-row overflow-hidden"
    >
      <For each={workspaceStore.panes()}>
        {(pane, index) => {
          const isPrimary = () => index() === 0;
          const isActivePane = () =>
            workspaceStore.panes().length > 1 &&
            workspaceStore.activePaneId() === pane.id;
          const activeTab = () => resolveActiveTab(pane);
          const activeDynamicTab = () => {
            const tab = activeTab();
            return tab && tab.kind !== "history" ? tab : undefined;
          };
          const activePrTab = (): WorkspacePrTab | undefined => {
            const tab = activeDynamicTab();
            return tab?.kind === "pr" ? tab : undefined;
          };
          const activeFileTab = (): WorkspaceFileTab | undefined => {
            const tab = activeDynamicTab();
            return tab?.kind === "file" ? tab : undefined;
          };
          const activeCommitTab = (): WorkspaceCommitDiffTab | undefined => {
            const tab = activeDynamicTab();
            return tab?.kind === "commit-diff" ? tab : undefined;
          };
          const activeDiffTab = (): WorkspaceDiffTab | undefined => {
            const tab = activeDynamicTab();
            return tab?.kind === "diff" ? tab : undefined;
          };

          return (
            <>
              <Show when={index() > 0}>
                <div
                  onMouseDown={(e) => {
                    const totalWidth = containerRef?.clientWidth ?? 0;
                    const list = weights();
                    const leftIdx = index() - 1;
                    dragState = {
                      index: leftIdx,
                      startX: e.clientX,
                      startLeft: list[leftIdx] ?? 1,
                      startRight: list[index()] ?? 1,
                      totalWidth,
                    };
                  }}
                  onDblClick={() =>
                    setWeights(
                      Array.from(
                        { length: workspaceStore.panes().length },
                        () => 1,
                      ),
                    )
                  }
                  class="w-1 hover:w-1.5 bg-theme-border hover:bg-theme-accent cursor-col-resize transition-all z-10 flex-shrink-0"
                  title="Drag to resize split pane (Double-click to equalize)"
                />
              </Show>

              <section
                aria-label={`Workspace pane ${index() + 1}`}
                onMouseDown={() => workspaceStore.setActivePane(pane.id)}
                style={{ flex: `${weights()[index()] ?? 1} 1 0%` }}
                class={`min-w-0 flex flex-col overflow-hidden ${
                  isActivePane()
                    ? "ring-1 ring-inset ring-theme-accent/40"
                    : ""
                }`}
              >
                <WorkspaceTabBar
                  paneId={pane.id}
                  tabs={pane.tabs}
                  activeTabId={pane.activeTabId}
                  showPinnedHistory={isPrimary()}
                  canSplit={true}
                  canClosePane={workspaceStore.panes().length > 1}
                  onSelectHistory={() =>
                    workspaceStore.openTabInPane(pane.id, HISTORY_TAB)
                  }
                  onSelectTab={(id) =>
                    workspaceStore.setActiveTabInPane(pane.id, id)
                  }
                  onPinTab={(id) => workspaceStore.pinTabInPane(pane.id, id)}
                  onCloseTab={(id) => handleCloseTab(pane.id, id)}
                  onCloseOtherTabs={(id) =>
                    workspaceStore.closeOtherTabsInPane(pane.id, id)
                  }
                  onCloseTabsToRight={(id) =>
                    workspaceStore.closeTabsToRightInPane(pane.id, id)
                  }
                  onCloseAllTabs={() =>
                    workspaceStore.closeAllTabsInPane(pane.id)
                  }
                  onSplitPane={() => workspaceStore.splitPane(pane.id)}
                  onSplitTabRight={(tab) =>
                    workspaceStore.splitPane(pane.id, tab)
                  }
                  onClosePane={() => workspaceStore.closePane(pane.id)}
                  onDropTab={(fromPaneId, tabId) =>
                    workspaceStore.moveTabToPane(fromPaneId, tabId, pane.id)
                  }
                />

                <div
                  role="tabpanel"
                  onDragOver={(e) => {
                    if (
                      !e.dataTransfer?.types.includes(
                        "application/x-onogitree-tab",
                      )
                    ) {
                      return;
                    }
                    e.preventDefault();
                    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
                    const rect = e.currentTarget.getBoundingClientRect();
                    const relX =
                      rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.5;
                    const zone: "left" | "right" | "center" =
                      relX < 0.28 ? "left" : relX > 0.72 ? "right" : "center";
                    setDropTarget({ paneId: pane.id, zone });
                  }}
                  onDragLeave={(e) => {
                    if (
                      !e.currentTarget.contains(e.relatedTarget as Node | null)
                    ) {
                      setDropTarget((cur) =>
                        cur?.paneId === pane.id ? null : cur,
                      );
                    }
                  }}
                  onDrop={(e) => {
                    const currentDrop = dropTarget();
                    setDropTarget(null);
                    const raw = e.dataTransfer?.getData(
                      "application/x-onogitree-tab",
                    );
                    if (!raw) return;
                    e.preventDefault();
                    try {
                      const parsed = JSON.parse(raw) as {
                        paneId: string;
                        tabId: string;
                      };
                      if (parsed.paneId && parsed.tabId) {
                        workspaceStore.dropTabOnPane(
                          parsed.paneId,
                          parsed.tabId,
                          pane.id,
                          currentDrop?.paneId === pane.id
                            ? currentDrop.zone
                            : "center",
                        );
                      }
                    } catch {
                      // Ignore malformed drag payloads.
                    }
                  }}
                  class="flex-1 flex flex-col overflow-hidden relative min-h-0"
                >
                  <Show
                    when={
                      dropTarget()?.paneId === pane.id ? dropTarget() : undefined
                    }
                  >
                    {(activeDrop) => (
                      <div
                        aria-hidden="true"
                        class={`pointer-events-none absolute inset-y-0 z-30 flex items-center justify-center border-2 border-theme-accent bg-theme-accent/15 backdrop-blur-[1px] transition-all ${
                          activeDrop().zone === "left"
                            ? "left-0 w-1/2"
                            : activeDrop().zone === "right"
                              ? "right-0 w-1/2"
                              : "inset-x-0"
                        }`}
                      >
                        <span class="rounded-md bg-theme-elevated/95 border border-theme-accent/60 px-3 py-1 text-meta font-semibold text-theme-text shadow-lg">
                          {activeDrop().zone === "left"
                            ? "Split Left"
                            : activeDrop().zone === "right"
                              ? "Split Right"
                              : "Move Tab Here"}
                        </span>
                      </div>
                    )}
                  </Show>
                  <Show
                    when={!activeDynamicTab()}
                    fallback={
                      <Switch
                        fallback={
                          <button
                            type="button"
                            class="m-4 self-start text-meta text-theme-accent cursor-pointer"
                            onClick={() =>
                              workspaceStore.openTabInPane(pane.id, HISTORY_TAB)
                            }
                          >
                            Return to History
                          </button>
                        }
                      >
                        <Match when={activeDiffTab()} keyed>
                          {(tab) => (
                            <DiffViewer
                              target={{
                                repoPath: tab.repoPath,
                                filePath: tab.filePath,
                                staged: tab.staged,
                                commitHash: tab.commitHash,
                              }}
                            />
                          )}
                        </Match>
                        <Match when={activeCommitTab()} keyed>
                          {(tab) => <CommitDiffTabView tab={tab} />}
                        </Match>
                        <Match when={activePrTab()} keyed>
                          {(tab) => <PrDetailView tab={tab} />}
                        </Match>
                        <Match when={activeFileTab()} keyed>
                          {(tab) => <CodeReaderView tab={tab} />}
                        </Match>
                      </Switch>
                    }
                  >
                    <WorkspaceHistoryView
                      repo={props.selectedRepo}
                      onOpenRepo={props.onOpenRepo}
                      onBranchPickerOpen={props.onBranchPickerOpen}
                    />
                  </Show>
                </div>
              </section>
            </>
          );
        }}
      </For>
    </main>
  );
};
