import { Component, createMemo, createSignal, For, Show } from "solid-js";
import {
  Columns2,
  FileCode2,
  FileDiff,
  GitCommitHorizontal,
  GitPullRequest,
  History,
  Rows2,
  X,
} from "../../icons";
import type { WorkspaceTab } from "../../store/workspaceStore";
import { ContextMenu, type MenuItem } from "../common/ContextMenu";

export const HISTORY_TAB_ID = "history";

interface WorkspaceTabBarProps {
  paneId: string;
  tabs: readonly WorkspaceTab[];
  activeTabId: string | null;
  showPinnedHistory?: boolean;
  canSplit?: boolean;
  canClosePane?: boolean;
  onSelectHistory: () => void;
  onSelectTab: (id: string) => void;
  onPinTab?: (id: string) => void;
  onCloseTab: (id: string) => void;
  onCloseOtherTabs?: (id: string) => void;
  onCloseTabsToRight?: (id: string) => void;
  onCloseAllTabs?: () => void;
  onSplitPane?: (zone?: "left" | "right" | "top" | "bottom") => void;
  onSplitTabRight?: (tab: WorkspaceTab) => void;
  onSplitTabDown?: (tab: WorkspaceTab) => void;
  onClosePane?: () => void;
  onDropTab?: (fromPaneId: string, tabId: string) => void;
}

function renderTabIcon(kind: WorkspaceTab["kind"]) {
  switch (kind) {
    case "pr":
      return <GitPullRequest class="w-3.5 h-3.5 flex-shrink-0" />;
    case "diff":
      return <FileDiff class="w-3.5 h-3.5 flex-shrink-0" />;
    case "commit-diff":
      return <GitCommitHorizontal class="w-3.5 h-3.5 flex-shrink-0" />;
    case "file":
      return <FileCode2 class="w-3.5 h-3.5 flex-shrink-0" />;
    default:
      return <History class="w-3.5 h-3.5 flex-shrink-0" />;
  }
}

export const WorkspaceTabBar: Component<WorkspaceTabBarProps> = (props) => {
  const tabRefs = new Map<string, HTMLButtonElement>();
  const [contextMenu, setContextMenu] = createSignal<{
    x: number;
    y: number;
    tabId: string;
    tab?: WorkspaceTab;
    mode?: "tab" | "split-button";
  } | null>(null);
  const [isDragOver, setIsDragOver] = createSignal(false);

  const showPinned = () =>
    props.showPinnedHistory !== false ||
    props.tabs.some(
      (tab) => tab.id === HISTORY_TAB_ID || tab.kind === "history",
    );

  const dynamicTabs = () =>
    props.tabs.filter(
      (tab) => tab.id !== HISTORY_TAB_ID && tab.kind !== "history",
    );

  const menuItems = createMemo<MenuItem[]>(() => {
    const target = contextMenu();
    if (!target) return [];
    if (target.mode === "split-button") {
      return [
        {
          id: "split-btn-right",
          label: "Split Right",
          icon: <Columns2 class="w-3.5 h-3.5" />,
          onClick: () => props.onSplitPane?.("right"),
        },
        {
          id: "split-btn-left",
          label: "Split Left",
          icon: <Columns2 class="w-3.5 h-3.5" />,
          onClick: () => props.onSplitPane?.("left"),
        },
        {
          id: "split-btn-down",
          label: "Split Down",
          icon: <Rows2 class="w-3.5 h-3.5" />,
          onClick: () => props.onSplitPane?.("bottom"),
        },
        {
          id: "split-btn-up",
          label: "Split Up",
          icon: <Rows2 class="w-3.5 h-3.5" />,
          onClick: () => props.onSplitPane?.("top"),
        },
      ];
    }
    const dynamics = dynamicTabs();
    const isDynamic = target.tabId !== HISTORY_TAB_ID;
    const idx = dynamics.findIndex((t) => t.id === target.tabId);
    const hasOthers = isDynamic ? dynamics.length > 1 : dynamics.length > 0;
    const hasRight = isDynamic
      ? idx >= 0 && idx < dynamics.length - 1
      : dynamics.length > 0;
    const items: MenuItem[] = [];
    if (isDynamic) {
      items.push({
        id: "close-tab",
        label: "Close Tab",
        shortcut: "Ctrl+W",
        onClick: () => props.onCloseTab(target.tabId),
      });
    }
    if (props.onCloseOtherTabs) {
      items.push({
        id: "close-others",
        label: "Close Others",
        disabled: !hasOthers,
        onClick: () => props.onCloseOtherTabs?.(target.tabId),
      });
    }
    if (props.onCloseTabsToRight) {
      items.push({
        id: "close-right",
        label: "Close Tabs to the Right",
        disabled: !hasRight,
        onClick: () => props.onCloseTabsToRight?.(target.tabId),
      });
    }
    if (props.onCloseAllTabs) {
      items.push({
        id: "close-all",
        label: "Close All Tabs",
        disabled: dynamics.length === 0,
        onClick: () => props.onCloseAllTabs?.(),
      });
    }
    if (props.canSplit && (props.onSplitTabRight || props.onSplitPane)) {
      items.push({ id: "div-split", label: "", divider: true });
      items.push({
        id: "split-right",
        label: "Split Right",
        icon: <Columns2 class="w-3.5 h-3.5" />,
        onClick: () => {
          if (target.tab && props.onSplitTabRight) {
            props.onSplitTabRight(target.tab);
          } else {
            props.onSplitPane?.();
          }
        },
      });
      if (props.onSplitTabDown && target.tab) {
        items.push({
          id: "split-down",
          label: "Split Down",
          icon: <Rows2 class="w-3.5 h-3.5" />,
          onClick: () => {
            if (target.tab) props.onSplitTabDown?.(target.tab);
          },
        });
      }
    }
    return items;
  });

  const allTabIds = () =>
    showPinned()
      ? [HISTORY_TAB_ID, ...dynamicTabs().map((t) => t.id)]
      : dynamicTabs().map((t) => t.id);

  const isHistoryActive = () =>
    showPinned() &&
    (props.activeTabId === null ||
      props.activeTabId === HISTORY_TAB_ID ||
      !dynamicTabs().some((tab) => tab.id === props.activeTabId));

  const focusAndSelect = (id: string) => {
    if (id === HISTORY_TAB_ID) props.onSelectHistory();
    else props.onSelectTab(id);
    tabRefs.get(id)?.focus();
  };

  const handleTabKeyDown = (e: KeyboardEvent, currentId: string) => {
    const ids = allTabIds();
    const index = ids.indexOf(currentId);
    if (index === -1) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      focusAndSelect(ids[(index + 1) % ids.length]);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      focusAndSelect(ids[(index - 1 + ids.length) % ids.length]);
    } else if (e.key === "Home") {
      e.preventDefault();
      focusAndSelect(ids[0]);
    } else if (e.key === "End") {
      e.preventDefault();
      focusAndSelect(ids[ids.length - 1]);
    }
  };

  const closeWithFocus = (tabId: string) => {
    const ids = allTabIds();
    const idx = ids.indexOf(tabId);
    const fallbackId = ids[idx - 1] ?? HISTORY_TAB_ID;
    props.onCloseTab(tabId);
    queueMicrotask(() => tabRefs.get(fallbackId)?.focus());
  };

  return (
    <div
      class={`h-9 bg-theme-surface border-b border-theme-border flex items-stretch flex-shrink-0 select-none ${
        isDragOver()
          ? "ring-1 ring-inset ring-theme-accent bg-theme-accent-soft/40"
          : ""
      }`}
      onDragOver={(e) => {
        if (!props.onDropTab) return;
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={(e) => {
        setIsDragOver(false);
        const raw = e.dataTransfer?.getData("application/x-onogitree-tab");
        if (!raw || !props.onDropTab) return;
        e.preventDefault();
        try {
          const parsed = JSON.parse(raw) as { paneId: string; tabId: string };
          if (parsed.paneId && parsed.tabId) {
            props.onDropTab(parsed.paneId, parsed.tabId);
          }
        } catch {
          // Ignore malformed drag payloads.
        }
      }}
    >
      <div
        role="tablist"
        aria-label="Workspace tabs"
        class="flex flex-1 min-w-0 items-stretch overflow-x-auto"
      >
        {/* Pinned History tab */}
        <Show when={showPinned()}>
          <div
            onContextMenu={(e) => {
              e.preventDefault();
              setContextMenu({
                x: e.clientX,
                y: e.clientY,
                tabId: HISTORY_TAB_ID,
              });
            }}
            class={`relative flex items-center border-r border-theme-border flex-shrink-0 ${
              isHistoryActive()
                ? "bg-theme-canvas text-theme-text"
                : "text-theme-muted hover:text-theme-text hover:bg-theme-hover/70"
            }`}
          >
            <button
              ref={(el) => tabRefs.set(HISTORY_TAB_ID, el)}
              type="button"
              role="tab"
              aria-selected={isHistoryActive()}
              aria-controls="workspace-tabpanel"
              tabIndex={isHistoryActive() ? 0 : -1}
              onClick={() => props.onSelectHistory()}
              onKeyDown={(e) => handleTabKeyDown(e, HISTORY_TAB_ID)}
              class="h-full px-3 flex items-center gap-1.5 text-meta font-medium cursor-pointer transition-colors"
            >
              <History
                class={`w-3.5 h-3.5 flex-shrink-0 ${
                  isHistoryActive() ? "text-theme-accent" : "text-theme-muted"
                }`}
              />
              <span>History</span>
            </button>
            <Show when={isHistoryActive()}>
              <span
                aria-hidden="true"
                class="absolute inset-x-0 bottom-0 h-0.5 bg-theme-accent pointer-events-none"
              />
            </Show>
          </div>
        </Show>

        {/* Dynamic closable tabs (PRs, diffs, commit diffs, code files) */}
        <For each={dynamicTabs()}>
          {(tab) => {
            const isActive = () => props.activeTabId === tab.id;

            return (
              <div
                draggable={true}
                onDragStart={(e) => {
                  e.dataTransfer?.setData(
                    "application/x-onogitree-tab",
                    JSON.stringify({ paneId: props.paneId, tabId: tab.id }),
                  );
                  if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setContextMenu({
                    x: e.clientX,
                    y: e.clientY,
                    tabId: tab.id,
                    tab,
                  });
                }}
                onAuxClick={(e) => {
                  if (e.button === 1) {
                    e.preventDefault();
                    props.onCloseTab(tab.id);
                  }
                }}
                class={`group relative flex items-center border-r border-theme-border flex-shrink-0 max-w-[220px] ${
                  isActive()
                    ? "bg-theme-canvas text-theme-text"
                    : "text-theme-muted hover:text-theme-text hover:bg-theme-hover/70"
                }`}
              >
                <button
                  ref={(el) => tabRefs.set(tab.id, el)}
                  type="button"
                  role="tab"
                  aria-selected={isActive()}
                  aria-controls="workspace-tabpanel"
                  tabIndex={isActive() ? 0 : -1}
                  onClick={() => props.onSelectTab(tab.id)}
                  onDblClick={() => props.onPinTab?.(tab.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, tab.id)}
                  title={
                    tab.isPreview
                      ? `${tab.title} (Preview — double-click to keep open)`
                      : tab.title
                  }
                  class="h-full pl-3 pr-1.5 flex items-center gap-1.5 text-meta font-medium cursor-pointer min-w-0 transition-colors"
                >
                  <span
                    class={
                      isActive() ? "text-theme-accent" : "text-theme-muted"
                    }
                  >
                    {renderTabIcon(tab.kind)}
                  </span>
                  <span
                    class="truncate"
                    classList={{ italic: Boolean(tab.isPreview) }}
                  >
                    {tab.title}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeWithFocus(tab.id);
                  }}
                  aria-label={`Close ${tab.title}`}
                  title={`Close ${tab.title}`}
                  class={`mr-1.5 p-0.5 rounded hover:bg-theme-hover text-theme-muted hover:text-theme-text transition-opacity cursor-pointer flex-shrink-0 ${
                    isActive()
                      ? "opacity-80 hover:opacity-100"
                      : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100"
                  }`}
                >
                  <X class="w-3 h-3" />
                </button>

                <Show when={isActive()}>
                  <span
                    aria-hidden="true"
                    class="absolute inset-x-0 bottom-0 h-0.5 bg-theme-accent pointer-events-none"
                  />
                </Show>
              </div>
            );
          }}
        </For>
      </div>

      {/* Pane controls: Split Right (up to 4 panes) & Close Pane */}
      <Show
        when={
          (props.canSplit && props.onSplitPane) ||
          (props.canClosePane && props.onClosePane)
        }
      >
        <div class="flex items-center gap-0.5 px-1.5 border-l border-theme-border flex-shrink-0">
          <Show when={props.canSplit && props.onSplitPane}>
            <button
              type="button"
              onClick={() => props.onSplitPane?.("right")}
              onContextMenu={(e) => {
                e.preventDefault();
                setContextMenu({
                  x: e.clientX,
                  y: e.clientY,
                  tabId: "",
                  mode: "split-button",
                });
              }}
              aria-label="Split pane right (Right-click for directions)"
              title="Split pane right (Right-click for Left / Right / Up / Down)"
              class="p-1 rounded text-theme-muted hover:bg-theme-hover hover:text-theme-text transition-colors cursor-pointer"
            >
              <Columns2 class="w-3.5 h-3.5" />
            </button>
          </Show>
          <Show when={props.canClosePane && props.onClosePane}>
            <button
              type="button"
              onClick={() => props.onClosePane?.()}
              aria-label="Close split pane"
              title="Close split pane"
              class="p-1 rounded text-theme-muted hover:bg-theme-hover hover:text-theme-text transition-colors cursor-pointer"
            >
              <X class="w-3.5 h-3.5" />
            </button>
          </Show>
        </div>
      </Show>
      <ContextMenu
        x={contextMenu()?.x ?? 0}
        y={contextMenu()?.y ?? 0}
        isOpen={contextMenu() !== null}
        items={menuItems()}
        onClose={() => setContextMenu(null)}
      />
    </div>
  );
};
