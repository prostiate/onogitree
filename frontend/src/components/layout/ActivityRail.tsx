import { Component, For, Show } from "solid-js";
import {
  FolderTree,
  GitBranch,
  GitPullRequest,
  Search,
  Settings,
} from "../../icons";
import { settingsStore, type SidebarSide } from "../../store/settingsStore";
import type { WorkspaceActivity } from "../../store/workspaceStore";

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
  id: Exclude<WorkspaceActivity, "settings">;
  label: string;
  renderIcon: () => ReturnType<typeof GitBranch>;
}

const RAIL_ITEMS: readonly RailItem[] = [
  {
    id: "git",
    label: "Source Control",
    renderIcon: () => <GitBranch class="w-4 h-4" />,
  },
  {
    id: "prs",
    label: "Pull Requests",
    renderIcon: () => <GitPullRequest class="w-4 h-4" />,
  },
  {
    id: "explorer",
    label: "Code Explorer",
    renderIcon: () => <FolderTree class="w-4 h-4" />,
  },
  {
    id: "search",
    label: "Search & Replace (Ctrl+Shift+F)",
    renderIcon: () => <Search class="w-4 h-4" />,
  },
];

function formatBadgeCount(count: number): string {
  return count > 99 ? "99+" : String(count);
}

export const ActivityRail: Component<ActivityRailProps> = (props) => {
  const isRightDocked = () => props.sidebarSide === "right";
  const openPrCount = () => props.openPrCount ?? 0;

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
        <For each={RAIL_ITEMS}>
          {(item) => {
            const isActive = () =>
              !props.isSidebarCollapsed && props.activeActivity === item.id;
            const showPrBadge = () => item.id === "prs" && openPrCount() > 0;

            return (
              <div class="relative w-full flex justify-center">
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
                  onClick={() => props.onSelectActivity(item.id)}
                  aria-label={
                    showPrBadge()
                      ? `${item.label} (${openPrCount()} open)`
                      : item.label
                  }
                  aria-pressed={isActive()}
                  title={
                    item.id === "search"
                      ? `Search & Replace (${settingsStore.getShortcutLabel("searchWorkspace")})`
                      : showPrBadge()
                        ? `${item.label} (${openPrCount()} open)`
                        : item.label
                  }
                  class={`relative w-8 h-8 rounded flex items-center justify-center transition-colors cursor-pointer ${
                    isActive()
                      ? "bg-theme-accent-soft text-theme-accent"
                      : "text-theme-muted hover:text-theme-text hover:bg-theme-hover"
                  }`}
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
