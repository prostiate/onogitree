import { Component, For, Show } from "solid-js";
import { FileCode2, FileDiff, GitPullRequest, History, X } from "lucide-solid";
import type { WorkspaceTab } from "../../store/workspaceStore";

export const HISTORY_TAB_ID = "history";

interface WorkspaceTabBarProps {
  tabs: readonly WorkspaceTab[];
  activeTabId: string | null;
  onSelectHistory: () => void;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
}

function renderTabIcon(kind: WorkspaceTab["kind"]) {
  switch (kind) {
    case "pr":
      return <GitPullRequest class="w-3.5 h-3.5 flex-shrink-0" />;
    case "diff":
      return <FileDiff class="w-3.5 h-3.5 flex-shrink-0" />;
    case "file":
      return <FileCode2 class="w-3.5 h-3.5 flex-shrink-0" />;
    default:
      return <History class="w-3.5 h-3.5 flex-shrink-0" />;
  }
}

export const WorkspaceTabBar: Component<WorkspaceTabBarProps> = (props) => {
  const dynamicTabs = () =>
    props.tabs.filter(
      (tab) => tab.id !== HISTORY_TAB_ID && tab.kind !== "history",
    );

  const isHistoryActive = () =>
    props.activeTabId === null ||
    props.activeTabId === HISTORY_TAB_ID ||
    !dynamicTabs().some((tab) => tab.id === props.activeTabId);

  return (
    <div
      role="tablist"
      aria-label="Workspace tabs"
      class="h-9 bg-theme-surface border-b border-theme-border flex items-stretch overflow-x-auto flex-shrink-0 select-none"
    >
      {/* Pinned History tab */}
      <div
        class={`relative flex items-center border-r border-theme-border flex-shrink-0 ${
          isHistoryActive()
            ? "bg-theme-canvas text-theme-text"
            : "text-theme-muted hover:text-theme-text hover:bg-theme-hover/70"
        }`}
      >
        <button
          type="button"
          role="tab"
          aria-selected={isHistoryActive()}
          onClick={() => props.onSelectHistory()}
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

      {/* Dynamic closable tabs (PRs, diffs, code files) */}
      <For each={dynamicTabs()}>
        {(tab) => {
          const isActive = () => props.activeTabId === tab.id;

          return (
            <div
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
                type="button"
                role="tab"
                aria-selected={isActive()}
                onClick={() => props.onSelectTab(tab.id)}
                title={tab.title}
                class="h-full pl-3 pr-1.5 flex items-center gap-1.5 text-meta font-medium cursor-pointer min-w-0 transition-colors"
              >
                <span
                  class={isActive() ? "text-theme-accent" : "text-theme-muted"}
                >
                  {renderTabIcon(tab.kind)}
                </span>
                <span class="truncate">{tab.title}</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  props.onCloseTab(tab.id);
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
  );
};
