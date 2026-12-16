import {
  Component,
  ErrorBoundary,
  For,
  Match,
  Show,
  Suspense,
  Switch,
  createSignal,
  lazy,
  onCleanup,
} from "solid-js";
import { explorerStore } from "../../store/explorerStore";
import { repoStore } from "../../store/repoStore";
import {
  workspaceStore,
  type DropZone,
  type WorkspaceCommitDiffTab,
  type WorkspaceDiffTab,
  type WorkspaceFileTab,
  type WorkspaceLayoutNode,
  type WorkspacePrTab,
  type WorkspaceTab,
} from "../../store/workspaceStore";
import type { WorkspaceBranchesTab } from "../../types/workspace";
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
const BranchAuditView = lazy(() =>
  import("../repository/BranchAuditView").then((module) => ({
    default: module.BranchAuditView,
  })),
);

const HISTORY_TAB: WorkspaceTab = {
  id: HISTORY_TAB_ID,
  kind: "history",
  title: "History",
};

const DROP_LABELS: Record<DropZone, string> = {
  left: "Split Left",
  right: "Split Right",
  top: "Split Up",
  bottom: "Split Down",
  center: "Move Tab Here",
};

function computeDropZone(
  rect: DOMRect,
  clientX: number,
  clientY: number,
): DropZone {
  const rx = rect.width > 0 ? (clientX - rect.left) / rect.width : 0.5;
  const ry = rect.height > 0 ? (clientY - rect.top) / rect.height : 0.5;
  const distLeft = rx;
  const distRight = 1 - rx;
  const distTop = ry;
  const distBottom = 1 - ry;
  const minEdge = Math.min(distLeft, distRight, distTop, distBottom);

  // VS Code-style 30% edge threshold for 4-way splitting.
  if (minEdge <= 0.3) {
    if (minEdge === distLeft) return "left";
    if (minEdge === distRight) return "right";
    if (minEdge === distTop) return "top";
    return "bottom";
  }
  return "center";
}

function overlayPositionClass(zone: DropZone): string {
  switch (zone) {
    case "left":
      return "inset-y-0 left-0 w-1/2";
    case "right":
      return "inset-y-0 right-0 w-1/2";
    case "top":
      return "inset-x-0 top-0 h-1/2";
    case "bottom":
      return "inset-x-0 bottom-0 h-1/2";
    default:
      return "inset-0";
  }
}

interface WorkspacePaneGroupProps {
  selectedRepo: RepoStatus | null | undefined;
  diffTabId: string;
  onOpenRepo: () => void;
  onBranchPickerOpen: (repo: RepoStatus) => void;
}

export const WorkspacePaneGroup: Component<WorkspacePaneGroupProps> = (
  props,
) => {
  const [dropTarget, setDropTarget] = createSignal<{
    paneId: string;
    zone: DropZone;
  } | null>(null);

  let dragState:
    | {
        branchId: string;
        direction: "horizontal" | "vertical";
        index: number;
        startPos: number;
        weights: number[];
        totalSize: number;
      }
    | undefined;

  const handleMouseMove = (e: MouseEvent) => {
    if (!dragState || dragState.totalSize <= 0) return;
    const { branchId, direction, index, startPos, weights, totalSize } =
      dragState;
    const pos = direction === "horizontal" ? e.clientX : e.clientY;
    const sum = (weights[index] ?? 1) + (weights[index + 1] ?? 1);
    const totalWeight = weights.reduce((acc, w) => acc + w, 0);
    const delta = ((pos - startPos) / totalSize) * totalWeight;
    const minW = Math.min(sum * 0.25, totalWeight * 0.12);
    const nextFirst = Math.max(
      minW,
      Math.min(sum - minW, (weights[index] ?? 1) + delta),
    );
    const nextWeights = weights.map((w, i) =>
      i === index ? nextFirst : i === index + 1 ? sum - nextFirst : w,
    );
    workspaceStore.updateBranchWeights(branchId, nextWeights);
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

  const renderLeaf = (paneId: string) => {
    const pane = () => workspaceStore.panes().find((p) => p.id === paneId);
    const isPrimary = () => workspaceStore.panes()[0]?.id === paneId;
    const isActivePane = () =>
      workspaceStore.panes().length > 1 &&
      workspaceStore.activePaneId() === paneId;
    const activeTab = (): WorkspaceTab | undefined => {
      const p = pane();
      if (!p) return undefined;
      return p.tabs.find((tab) => tab.id === p.activeTabId) ?? p.tabs[0];
    };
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
    const activeBranchesTab = (): WorkspaceBranchesTab | undefined => {
      const tab = activeDynamicTab();
      return tab?.kind === "branches" ? tab : undefined;
    };

    return (
      <Show when={pane()}>
        {(currentPane) => (
          <section
            aria-label={`Workspace pane ${paneId}`}
            onMouseDown={() => workspaceStore.setActivePane(paneId)}
            class={`flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden ${
              isActivePane() ? "ring-1 ring-inset ring-theme-accent/40" : ""
            }`}
          >
            <WorkspaceTabBar
              paneId={paneId}
              tabs={currentPane().tabs}
              activeTabId={currentPane().activeTabId}
              showPinnedHistory={isPrimary()}
              canSplit={true}
              canClosePane={workspaceStore.panes().length > 1}
              onSelectHistory={() =>
                workspaceStore.openTabInPane(paneId, HISTORY_TAB)
              }
              onSelectTab={(id) =>
                workspaceStore.setActiveTabInPane(paneId, id)
              }
              onPinTab={(id) => workspaceStore.pinTabInPane(paneId, id)}
              onCloseTab={(id) => handleCloseTab(paneId, id)}
              onCloseOtherTabs={(id) =>
                workspaceStore.closeOtherTabsInPane(paneId, id)
              }
              onCloseTabsToRight={(id) =>
                workspaceStore.closeTabsToRightInPane(paneId, id)
              }
              onCloseAllTabs={() => workspaceStore.closeAllTabsInPane(paneId)}
              onSplitPane={(zone) =>
                workspaceStore.splitPane(paneId, undefined, zone ?? "right")
              }
              onSplitTabRight={(tab) =>
                workspaceStore.splitPane(paneId, tab, "right")
              }
              onSplitTabDown={(tab) =>
                workspaceStore.splitPane(paneId, tab, "bottom")
              }
              onClosePane={() => workspaceStore.closePane(paneId)}
              onDropTab={(fromPaneId, tabId) =>
                workspaceStore.moveTabToPane(fromPaneId, tabId, paneId)
              }
            />

            <div
              role="tabpanel"
              onDragOver={(e) => {
                if (
                  !e.dataTransfer?.types.includes("application/x-onogitree-tab")
                ) {
                  return;
                }
                e.preventDefault();
                if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
                const zone = computeDropZone(
                  e.currentTarget.getBoundingClientRect(),
                  e.clientX,
                  e.clientY,
                );
                setDropTarget({ paneId, zone });
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setDropTarget((cur) => (cur?.paneId === paneId ? null : cur));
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
                    const zone =
                      currentDrop?.paneId === paneId
                        ? currentDrop.zone
                        : "center";
                    workspaceStore.dropTabOnPane(
                      parsed.paneId,
                      parsed.tabId,
                      paneId,
                      zone,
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
                  dropTarget()?.paneId === paneId ? dropTarget() : undefined
                }
              >
                {(activeDrop) => (
                  <div
                    aria-hidden="true"
                    class={`pointer-events-none absolute z-30 flex items-center justify-center border-2 border-theme-accent bg-theme-accent/15 backdrop-blur-[1px] transition-all ${overlayPositionClass(
                      activeDrop().zone,
                    )}`}
                  >
                    <span class="rounded-md bg-theme-elevated/95 border border-theme-accent/60 px-3 py-1 text-meta font-semibold text-theme-text shadow-lg">
                      {DROP_LABELS[activeDrop().zone]}
                    </span>
                  </div>
                )}
              </Show>

              <Show
                when={!activeDynamicTab()}
                fallback={
                  <ErrorBoundary
                    fallback={(err, reset) => (
                      <div class="m-4 space-y-2 rounded-lg border border-theme-border bg-theme-surface p-4 text-row">
                        <p class="font-semibold text-theme-deleted">
                          Failed to render tab
                        </p>
                        <p class="font-mono text-meta text-theme-muted break-words">
                          {err instanceof Error ? err.message : String(err)}
                        </p>
                        <button
                          type="button"
                          class="cursor-pointer rounded border border-theme-border bg-theme-elevated px-2.5 py-1 text-meta text-theme-text hover:bg-theme-hover"
                          onClick={reset}
                        >
                          Retry
                        </button>
                      </div>
                    )}
                  >
                    <Suspense
                      fallback={
                        <div class="p-4 text-meta text-theme-muted">
                          Loading view…
                        </div>
                      }
                    >
                      <Switch
                        fallback={
                          <button
                            type="button"
                            class="m-4 self-start text-meta text-theme-accent cursor-pointer"
                            onClick={() =>
                              workspaceStore.openTabInPane(paneId, HISTORY_TAB)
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
                              onClose={() => handleCloseTab(paneId, tab.id)}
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
                        <Match when={activeBranchesTab()} keyed>
                          {(tab) => <BranchAuditView tab={tab} />}
                        </Match>
                      </Switch>
                    </Suspense>
                  </ErrorBoundary>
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
        )}
      </Show>
    );
  };

  const LayoutNodeView: Component<{ node: WorkspaceLayoutNode }> = (
    nodeProps,
  ) => {
    let branchEl: HTMLDivElement | undefined;
    return (
      <Show
        when={nodeProps.node.kind === "branch" ? nodeProps.node : undefined}
        fallback={renderLeaf(
          nodeProps.node.kind === "leaf" ? nodeProps.node.paneId : "",
        )}
      >
        {(branch) => (
          <div
            ref={branchEl}
            class={`flex flex-1 min-w-0 min-h-0 overflow-hidden ${
              branch().direction === "horizontal" ? "flex-row" : "flex-col"
            }`}
          >
            <For each={branch().children}>
              {(child, idx) => (
                <>
                  <Show when={idx() > 0}>
                    <div
                      onMouseDown={(e) => {
                        const isH = branch().direction === "horizontal";
                        const totalSize = isH
                          ? (branchEl?.clientWidth ?? 0)
                          : (branchEl?.clientHeight ?? 0);
                        dragState = {
                          branchId: branch().id,
                          direction: branch().direction,
                          index: idx() - 1,
                          startPos: isH ? e.clientX : e.clientY,
                          weights: [...branch().weights],
                          totalSize,
                        };
                      }}
                      onDblClick={() =>
                        workspaceStore.updateBranchWeights(
                          branch().id,
                          branch().children.map(() => 1),
                        )
                      }
                      class={
                        branch().direction === "horizontal"
                          ? "w-1 hover:w-1.5 bg-theme-border hover:bg-theme-accent cursor-col-resize transition-all z-10 flex-shrink-0"
                          : "h-1 hover:h-1.5 bg-theme-border hover:bg-theme-accent cursor-row-resize transition-all z-10 flex-shrink-0"
                      }
                      title="Drag to resize split pane (Double-click to equalize)"
                    />
                  </Show>
                  <div
                    style={{
                      flex: `${branch().weights[idx()] ?? 1} 1 0%`,
                    }}
                    class="flex min-w-0 min-h-0 overflow-hidden"
                  >
                    <LayoutNodeView node={child} />
                  </div>
                </>
              )}
            </For>
          </div>
        )}
      </Show>
    );
  };

  return (
    <main class="flex-1 min-w-0 bg-theme-canvas flex overflow-hidden">
      <LayoutNodeView node={workspaceStore.layout()} />
    </main>
  );
};
