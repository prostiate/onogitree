import { Component, For, Show, createMemo, createSignal } from "solid-js";
import {
  FolderTree,
  GitBranch,
  GitPullRequest,
  Search,
  Settings,
} from "../../icons";
import { settingsStore, type SidebarSide } from "../../store/settingsStore";
import type { WorkspaceActivity } from "../../store/workspaceStore";
import {
  reorderActivityRail,
  type ActivityRailId,
} from "../../utils/appearanceFonts";

interface ActivityRailProps {
  activeActivity: WorkspaceActivity;
  sidebarSide: SidebarSide;
  isSidebarCollapsed: boolean;
  isSettingsOpen?: boolean;
  openPrCount?: number;
  onSelectActivity: (activity: WorkspaceActivity) => void;
  onSettingsClick: () => void;
}

interface RailItem {
  id: ActivityRailId;
  label: string;
  renderIcon: () => ReturnType<typeof GitBranch>;
}

const RAIL_ITEM_MAP: Record<ActivityRailId, RailItem> = {
  git: {
    id: "git",
    label: "Source Control",
    renderIcon: () => <GitBranch class="w-4 h-4" />,
  },
  prs: {
    id: "prs",
    label: "Pull Requests",
    renderIcon: () => <GitPullRequest class="w-4 h-4" />,
  },
  explorer: {
    id: "explorer",
    label: "Code Explorer",
    renderIcon: () => <FolderTree class="w-4 h-4" />,
  },
  search: {
    id: "search",
    label: "Search & Replace",
    renderIcon: () => <Search class="w-4 h-4" />,
  },
};

function formatBadgeCount(count: number): string {
  return count > 99 ? "99+" : String(count);
}

export const ActivityRail: Component<ActivityRailProps> = (props) => {
  const isRightDocked = () => props.sidebarSide === "right";
  const openPrCount = () => props.openPrCount ?? 0;
  const [draggingId, setDraggingId] = createSignal<ActivityRailId | null>(null);
  const [dragOverId, setDragOverId] = createSignal<ActivityRailId | null>(null);

  const orderedItems = createMemo(() =>
    settingsStore.settings().activityRailOrder.map((id) => RAIL_ITEM_MAP[id]),
  );

  const handleDragStart = (e: DragEvent, id: ActivityRailId) => {
    setDraggingId(id);
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", id);
    }
  };

  const handleDragOver = (e: DragEvent, id: ActivityRailId) => {
    const active = draggingId();
    if (!active || active === id) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
    setDragOverId(id);
  };

  const handleDrop = (e: DragEvent, targetId: ActivityRailId) => {
    e.preventDefault();
    const sourceId = draggingId();
    setDraggingId(null);
    setDragOverId(null);
    if (!sourceId || sourceId === targetId) return;
    const nextOrder = reorderActivityRail(
      settingsStore.settings().activityRailOrder,
      sourceId,
      targetId,
    );
    settingsStore.updateSetting("activityRailOrder", nextOrder);
  };

  const handleDragEnd = () => {
    setDraggingId(null);
    setDragOverId(null);
  };

  return (
    <nav
      aria-label="Workspace activity"
      class={`w-[44px] flex-shrink-0 bg-theme-surface flex flex-col items-center justify-between py-1.5 select-none ${
        isRightDocked()
          ? "border-l border-theme-border"
          : "border-r border-theme-border"
      }`}
    >
      <div class="flex flex-col items-center gap-1 w-full px-1">
        <For each={orderedItems()}>
          {(item) => {
            const isActive = () =>
              !props.isSidebarCollapsed &&
              !props.isSettingsOpen &&
              props.activeActivity === item.id;
            const showPrBadge = () => item.id === "prs" && openPrCount() > 0;
            const isDragging = () => draggingId() === item.id;
            const isDropTarget = () =>
              dragOverId() === item.id && draggingId() !== item.id;

            return (
              <div
                class="relative w-full flex justify-center"
                onDragOver={(e) => handleDragOver(e, item.id)}
                onDragLeave={() => {
                  if (dragOverId() === item.id) setDragOverId(null);
                }}
                onDrop={(e) => handleDrop(e, item.id)}
              >
                <Show when={isDropTarget()}>
                  <span
                    aria-hidden="true"
                    class="pointer-events-none absolute -top-0.5 left-1.5 right-1.5 h-0.5 rounded-full bg-theme-accent"
                  />
                </Show>

                <Show when={isActive()}>
                  <span
                    aria-hidden="true"
                    class={`absolute top-1.5 bottom-1.5 w-0.5 rounded-full bg-theme-accent ${
                      isRightDocked() ? "-right-1" : "-left-1"
                    }`}
                  />
                </Show>

                <button
                  type="button"
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, item.id)}
                  onDragEnd={handleDragEnd}
                  onClick={() => props.onSelectActivity(item.id)}
                  aria-label={
                    showPrBadge()
                      ? `${item.label} (${openPrCount()} open)`
                      : item.label
                  }
                  aria-pressed={isActive()}
                  title={(() => {
                    const shortcutId =
                      item.id === "git"
                        ? "focusGit"
                        : item.id === "explorer"
                          ? "focusExplorer"
                          : item.id === "search"
                            ? "searchWorkspace"
                            : "focusPRs";
                    const shortcut = settingsStore.getShortcutLabel(shortcutId);
                    const suffix = showPrBadge()
                      ? ` (${openPrCount()} open)`
                      : "";
                    return `${item.label}${suffix} (${shortcut}) · Drag to reorder`;
                  })()}
                  class={`relative w-8 h-8 rounded flex items-center justify-center transition-colors cursor-pointer ${
                    isActive()
                      ? "bg-theme-accent-soft text-theme-accent"
                      : "text-theme-muted hover:text-theme-text hover:bg-theme-hover"
                  } ${isDragging() ? "opacity-40 scale-95" : ""}`}
                >
                  {item.renderIcon()}
                  <Show when={showPrBadge()}>
                    <span
                      aria-hidden="true"
                      class="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-theme-accent text-theme-on-accent text-[10px] font-semibold tabular-nums leading-none flex items-center justify-center"
                    >
                      {formatBadgeCount(openPrCount())}
                    </span>
                  </Show>
                </button>
              </div>
            );
          }}
        </For>
      </div>

      <div class="flex flex-col items-center gap-1 w-full px-1 pt-1.5 border-t border-theme-border/60">
        <div class="relative w-full flex justify-center">
          <Show when={props.isSettingsOpen}>
            <span
              aria-hidden="true"
              class={`absolute top-1.5 bottom-1.5 w-0.5 rounded-full bg-theme-accent ${
                isRightDocked() ? "-right-1" : "-left-1"
              }`}
            />
          </Show>
          <button
            type="button"
            onClick={() => props.onSettingsClick()}
            aria-label="Settings"
            aria-pressed={Boolean(props.isSettingsOpen)}
            title={`Preferences & Settings (${settingsStore.getShortcutLabel("openSettings")})`}
            class={`w-8 h-8 rounded flex items-center justify-center transition-colors cursor-pointer ${
              props.isSettingsOpen
                ? "bg-theme-accent-soft text-theme-accent"
                : "text-theme-muted hover:text-theme-text hover:bg-theme-hover"
            }`}
          >
            <Settings class="w-4 h-4" />
          </button>
        </div>
      </div>
    </nav>
  );
};
