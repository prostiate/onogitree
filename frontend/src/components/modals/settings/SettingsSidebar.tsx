import { Component, For, Show } from "solid-js";
import { ArrowLeft, Search } from "../../../icons";
import { settingsStore, THEME_PRESETS } from "../../../store/settingsStore";

export type SettingsSection =
  | "general"
  | "appearance"
  | "keybindings"
  | "concurrency"
  | "integrations"
  | "ai"
  | "diagnostics";

export interface SettingsSectionItem {
  id: SettingsSection;
  label: string;
  icon: Component<{ class?: string }>;
}

interface SettingsSidebarProps {
  sections: SettingsSectionItem[];
  activeSection: SettingsSection;
  onSelectSection: (section: SettingsSection) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onBack?: () => void;
}

export const SettingsSidebar: Component<SettingsSidebarProps> = (props) => {
  const settings = () => settingsStore.settings();

  return (
    <aside
      aria-label="Settings navigation"
      class="w-60 bg-theme-surface border-r border-theme-border flex flex-col flex-shrink-0 select-none"
    >
      {/* Back to Workspace button (T3 Code full-page style) */}
      <Show when={props.onBack}>
        {(onBack) => (
          <div class="px-3 pt-3 pb-2 border-b border-theme-border">
            <button
              type="button"
              onClick={() => onBack()()}
              class="w-full inline-flex items-center gap-2 px-2.5 py-1.5 rounded-md text-row font-medium text-theme-text hover:bg-theme-hover transition-colors cursor-pointer"
            >
              <ArrowLeft class="w-4 h-4 text-theme-muted flex-shrink-0" />
              <span>Back to Workspace</span>
              <span class="ml-auto text-[11px] font-mono text-theme-muted">
                Esc
              </span>
            </button>
          </div>
        )}
      </Show>

      {/* Settings Search Bar */}
      <div class="p-3 border-b border-theme-border">
        <div class="relative flex items-center">
          <Search class="w-3.5 h-3.5 text-theme-muted absolute left-2.5 pointer-events-none" />
          <input
            type="text"
            aria-label="Search settings"
            placeholder="Search settings..."
            value={props.searchQuery}
            onInput={(e) => props.onSearchChange(e.currentTarget.value)}
            class="w-full pl-8 pr-2.5 py-1.5 bg-theme-canvas border border-theme-border rounded-md text-theme-text text-meta focus:outline-none focus:border-theme-accent placeholder:text-theme-muted/70"
          />
        </div>
      </div>

      {/* Category List */}
      <nav class="p-2 space-y-0.5 overflow-y-auto flex-1">
        <For each={props.sections}>
          {(sec) => {
            const Icon = sec.icon;
            const isActive = () => props.activeSection === sec.id;
            return (
              <button
                type="button"
                aria-current={isActive() ? "page" : undefined}
                onClick={() => props.onSelectSection(sec.id)}
                class={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-row font-medium transition-colors text-left cursor-pointer ${
                  isActive()
                    ? "bg-theme-accent-soft text-theme-accent font-semibold"
                    : "text-theme-muted hover:text-theme-text hover:bg-theme-hover"
                }`}
              >
                <Icon class="w-4 h-4 flex-shrink-0" />
                <span class="truncate">{sec.label}</span>
              </button>
            );
          }}
        </For>
      </nav>

      {/* Active preset footer */}
      <div class="px-3 py-2.5 border-t border-theme-border bg-theme-canvas/40 text-meta text-theme-muted flex items-center justify-between">
        <span>Theme</span>
        <span class="font-semibold text-theme-text font-mono truncate max-w-[130px]">
          {THEME_PRESETS[settings().themePreset].label}
        </span>
      </div>
    </aside>
  );
};
