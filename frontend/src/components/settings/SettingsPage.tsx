import { Component, createSignal, onCleanup, onMount, Show } from "solid-js";
import {
  Check,
  Cpu,
  HardDrive,
  Key,
  Palette,
  Settings,
  Sliders,
  Sparkles,
  Zap,
} from "../../icons";
import { WailsBridge } from "../../services/wailsBridge";
import { settingsStore, THEME_PRESETS } from "../../store/settingsStore";
import type { ResourceStats } from "../../types/git";
import { AISection } from "../modals/settings/AISection";
import { AppearanceSection } from "../modals/settings/AppearanceSection";
import { ConcurrencySection } from "../modals/settings/ConcurrencySection";
import { DiagnosticsSection } from "../modals/settings/DiagnosticsSection";
import { GeneralSection } from "../modals/settings/GeneralSection";
import { IntegrationsSection } from "../modals/settings/IntegrationsSection";
import { KeybindingsSection } from "../modals/settings/KeybindingsSection";
import {
  SettingsSidebar,
  type SettingsSection,
  type SettingsSectionItem,
} from "../modals/settings/SettingsSidebar";

interface SettingsPageProps {
  onClose: () => void;
}

const SECTIONS: readonly SettingsSectionItem[] = [
  { id: "general", label: "General & Git", icon: Sliders },
  { id: "appearance", label: "Appearance & Themes", icon: Palette },
  { id: "keybindings", label: "Keyboard Shortcuts", icon: Zap },
  { id: "concurrency", label: "Batch & Concurrency", icon: Cpu },
  { id: "integrations", label: "CLI & Auth", icon: Key },
  { id: "ai", label: "AI Commit Messages", icon: Sparkles },
  { id: "diagnostics", label: "Diagnostics", icon: HardDrive },
];

export const SettingsPage: Component<SettingsPageProps> = (props) => {
  const [activeSection, setActiveSection] =
    createSignal<SettingsSection>("appearance");
  const [searchQuery, setSearchQuery] = createSignal<string>("");
  const [cliAuth, setCliAuth] = createSignal<{ gh: boolean; glab: boolean }>({
    gh: false,
    glab: false,
  });
  const [stats, setStats] = createSignal<ResourceStats | null>(null);
  const [savedToast, setSavedToast] = createSignal<boolean>(false);
  let toastTimer: ReturnType<typeof setTimeout> | undefined;

  const settings = () => settingsStore.settings();

  const triggerToast = () => {
    clearTimeout(toastTimer);
    setSavedToast(true);
    toastTimer = setTimeout(() => setSavedToast(false), 1600);
  };

  onMount(async () => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      if (
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT"
      ) {
        return;
      }
      e.preventDefault();
      props.onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    onCleanup(() => {
      window.removeEventListener("keydown", onKeyDown);
      clearTimeout(toastTimer);
    });

    try {
      const auth = await WailsBridge.checkCLIAuth();
      setCliAuth(auth as { gh: boolean; glab: boolean });
      const currentStats = await WailsBridge.getResourceStats();
      setStats(currentStats);
    } catch {
      // Non-fatal: diagnostics and CLI status stay at defaults.
    }
  });

  const filteredSections = () => {
    const q = searchQuery().toLowerCase().trim();
    if (!q) return [...SECTIONS];
    return SECTIONS.filter(
      (s) =>
        s.label.toLowerCase().includes(q) ||
        (s.id === "appearance" &&
          (q.includes("theme") ||
            q.includes("color") ||
            q.includes("font") ||
            q.includes("css") ||
            q.includes("preset") ||
            q.includes("smooth") ||
            q.includes("sidebar"))) ||
        (s.id === "keybindings" &&
          (q.includes("key") ||
            q.includes("shortcut") ||
            q.includes("hotkey") ||
            q.includes("bind"))) ||
        (s.id === "general" &&
          (q.includes("fetch") ||
            q.includes("git") ||
            q.includes("update") ||
            q.includes("interval"))),
    );
  };

  return (
    <section
      aria-label="Settings"
      class="relative flex flex-1 min-h-0 min-w-0 bg-theme-canvas text-theme-text overflow-hidden"
    >
      <SettingsSidebar
        sections={filteredSections()}
        activeSection={activeSection()}
        onSelectSection={setActiveSection}
        searchQuery={searchQuery()}
        onSearchChange={setSearchQuery}
        onBack={props.onClose}
      />

      <div class="flex flex-1 flex-col min-w-0 min-h-0 bg-theme-canvas">
        <header class="shrink-0 flex items-center justify-between gap-3 px-8 py-4 border-b border-theme-border bg-theme-surface/60">
          <div class="flex items-center gap-2.5 min-w-0">
            <Settings class="w-4 h-4 text-theme-accent flex-shrink-0" />
            <h1 class="text-title font-semibold text-theme-text truncate">
              Settings
            </h1>
            <span class="px-2 py-0.5 rounded bg-theme-elevated border border-theme-border text-meta font-mono text-theme-muted">
              {THEME_PRESETS[settings().themePreset].label}
            </span>
          </div>
          <span class="text-meta text-theme-muted hidden sm:inline">
            Changes save automatically
          </span>
        </header>

        <div class="flex-1 min-h-0 overflow-y-auto px-8 py-7">
          <div class="mx-auto w-full max-w-3xl space-y-6 pb-10">
            <Show when={activeSection() === "general"}>
              <GeneralSection />
            </Show>
            <Show when={activeSection() === "appearance"}>
              <AppearanceSection onSavedToast={triggerToast} />
            </Show>
            <Show when={activeSection() === "keybindings"}>
              <KeybindingsSection onSavedToast={triggerToast} />
            </Show>
            <Show when={activeSection() === "concurrency"}>
              <ConcurrencySection />
            </Show>
            <Show when={activeSection() === "integrations"}>
              <IntegrationsSection cliAuth={cliAuth()} />
            </Show>
            <Show when={activeSection() === "ai"}>
              <AISection />
            </Show>
            <Show when={activeSection() === "diagnostics"}>
              <DiagnosticsSection stats={stats()} onSavedToast={triggerToast} />
            </Show>
          </div>
        </div>
      </div>

      <Show when={savedToast()}>
        <div
          role="status"
          class="absolute bottom-5 right-6 z-20 flex items-center gap-1.5 rounded-lg border border-theme-added/40 bg-theme-added-bg px-3 py-1.5 text-meta font-semibold text-theme-added shadow-lg"
        >
          <Check class="w-3.5 h-3.5" />
          <span>Settings applied & saved</span>
        </div>
      </Show>
    </section>
  );
};
