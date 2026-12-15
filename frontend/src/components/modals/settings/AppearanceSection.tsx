import { Component, For } from "solid-js";
import {
  Monitor,
  Moon,
  Sun,
  PanelLeft,
  PanelRight,
  RotateCcw,
} from "../../../icons";
import {
  settingsStore,
  type SidebarSide,
  type ThemeAppearance,
} from "../../../store/settingsStore";
import { ThemePresetGrid } from "./ThemePresetGrid";
import { TypographyControls } from "./TypographyControls";

interface AppearanceSectionProps {
  onSavedToast: () => void;
}

const MODE_OPTIONS: readonly {
  value: ThemeAppearance;
  label: string;
  icon: Component<{ class?: string }>;
}[] = [
  { value: "dark", label: "Warm Dark", icon: Moon },
  { value: "light", label: "Warm Light", icon: Sun },
  { value: "system", label: "System", icon: Monitor },
];

const SIDEBAR_OPTIONS: readonly {
  value: SidebarSide;
  label: string;
  icon: Component<{ class?: string }>;
}[] = [
  { value: "right", label: "Right", icon: PanelRight },
  { value: "left", label: "Left", icon: PanelLeft },
];

export const AppearanceSection: Component<AppearanceSectionProps> = (props) => {
  const settings = () => settingsStore.settings();
  const modeButtons: (HTMLButtonElement | undefined)[] = [];
  const sidebarButtons: (HTMLButtonElement | undefined)[] = [];

  const selectSidebarSide = (side: SidebarSide) => {
    if (settings().sidebarSide !== side) {
      settingsStore.toggleSidebarSide();
      props.onSavedToast();
    }
  };

  const handleRadioNav = <T,>(
    e: KeyboardEvent,
    index: number,
    options: readonly { value: T }[],
    refs: (HTMLButtonElement | undefined)[],
    onSelect: (val: T) => void,
  ) => {
    let next = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      next = (index + 1) % options.length;
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      next = (index - 1 + options.length) % options.length;
    }
    if (next >= 0) {
      e.preventDefault();
      onSelect(options[next].value);
      refs[next]?.focus();
    }
  };

  return (
    <div class="space-y-6 select-none">
      <div class="flex items-start justify-between gap-3">
        <div>
          <h3 class="text-title text-theme-text">Appearance</h3>
          <p class="text-meta text-theme-muted mt-0.5">
            Configure color mode, surface preset, contrast, typography, and
            sidebar docking.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            settingsStore.resetSettings();
            props.onSavedToast();
          }}
          class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-theme-control-border bg-theme-canvas hover:bg-theme-hover text-meta font-medium text-theme-text transition-colors cursor-pointer flex-shrink-0"
          title="Reset appearance and sizing to T3 Code defaults (16px UI, 13px Mono, Ocean)"
        >
          <RotateCcw class="w-3.5 h-3.5 text-theme-muted" />
          <span>Reset to default</span>
        </button>
      </div>

      {/* Color Mode */}
      <section class="space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <h4 class="text-section text-theme-text">Color mode</h4>
          <span class="text-meta text-theme-muted">Ctrl+Shift+L</span>
        </div>

        <div
          class="inline-grid grid-cols-3 gap-1 p-1 rounded-lg bg-theme-canvas border border-theme-border w-full sm:w-auto"
          role="radiogroup"
          aria-label="Color mode"
        >
          <For each={MODE_OPTIONS}>
            {(option, idx) => {
              const Icon = option.icon;
              const isSelected = () => settings().themeMode === option.value;
              return (
                <button
                  ref={(el) => {
                    modeButtons[idx()] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={isSelected()}
                  tabIndex={isSelected() ? 0 : -1}
                  onClick={() => {
                    settingsStore.updateSetting("themeMode", option.value);
                    props.onSavedToast();
                  }}
                  onKeyDown={(e) =>
                    handleRadioNav(e, idx(), MODE_OPTIONS, modeButtons, (v) => {
                      settingsStore.updateSetting("themeMode", v);
                      props.onSavedToast();
                    })
                  }
                  class={`px-3 py-1.5 rounded text-row font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    isSelected()
                      ? "bg-theme-accent text-theme-on-accent"
                      : "text-theme-muted hover:bg-theme-hover hover:text-theme-text"
                  }`}
                >
                  <Icon class="w-3.5 h-3.5 flex-shrink-0" />
                  <span>{option.label}</span>
                </button>
              );
            }}
          </For>
        </div>
      </section>

      {/* Theme Presets */}
      <section class="space-y-2.5">
        <h4 class="text-section text-theme-text">Surface preset</h4>
        <ThemePresetGrid
          activePreset={settings().themePreset}
          onSelectPreset={(presetId) => {
            settingsStore.applyPreset(presetId);
            props.onSavedToast();
          }}
        />
      </section>

      {/* Contrast */}
      <section class="bg-theme-canvas border border-theme-border rounded-lg p-3.5 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <div>
            <label
              for="settings-contrast-slider"
              class="text-section text-theme-text block"
            >
              Contrast
            </label>
            <span class="text-meta text-theme-muted">
              Boost text ink strength without shifting surface tones
            </span>
          </div>
          <span class="font-mono text-row font-semibold text-theme-accent tabular-nums">
            {settings().contrastPercent}%
          </span>
        </div>

        <input
          id="settings-contrast-slider"
          aria-label="Text contrast percentage"
          type="range"
          min="100"
          max="125"
          step="1"
          value={settings().contrastPercent}
          onInput={(e) =>
            settingsStore.updateSetting(
              "contrastPercent",
              parseInt(e.currentTarget.value, 10),
            )
          }
          onChange={() => props.onSavedToast()}
          class="w-full accent-[var(--theme-accent)] cursor-pointer"
        />

        <div class="flex items-center justify-between text-[11px] text-theme-muted font-mono tabular-nums">
          <span>100% Standard</span>
          <span>112%</span>
          <span>125% High</span>
        </div>
      </section>

      {/* Typography */}
      <section class="space-y-2.5">
        <h4 class="text-section text-theme-text">Typography</h4>
        <TypographyControls
          uiFont={settings().uiFont}
          uiFontSize={settings().uiFontSize}
          monoFont={settings().monoFont}
          monoFontSize={settings().monoFontSize}
          fontSmoothing={settings().fontSmoothing}
          wordWrap={settings().wordWrap}
          onUiFontChange={(font) => {
            settingsStore.updateSetting("uiFont", font);
            props.onSavedToast();
          }}
          onUiFontSizeChange={(size) =>
            settingsStore.updateSetting("uiFontSize", size)
          }
          onMonoFontChange={(font) => {
            settingsStore.updateSetting("monoFont", font);
            props.onSavedToast();
          }}
          onMonoFontSizeChange={(size) =>
            settingsStore.updateSetting("monoFontSize", size)
          }
          onFontSmoothingChange={(enabled) => {
            settingsStore.updateSetting("fontSmoothing", enabled);
            props.onSavedToast();
          }}
          onWordWrapChange={(enabled) => {
            settingsStore.updateSetting("wordWrap", enabled);
            props.onSavedToast();
          }}
        />
      </section>

      {/* Sidebar Position */}
      <section class="space-y-2.5">
        <div>
          <h4 class="text-section text-theme-text">Sidebar position</h4>
          <p class="text-meta text-theme-muted">
            Dock the activity rail and repository sidebar on either side of the
            canvas.
          </p>
        </div>

        <div
          class="inline-grid grid-cols-2 gap-1 p-1 rounded-lg bg-theme-canvas border border-theme-border"
          role="radiogroup"
          aria-label="Sidebar position"
        >
          <For each={SIDEBAR_OPTIONS}>
            {(option, idx) => {
              const Icon = option.icon;
              const isSelected = () => settings().sidebarSide === option.value;
              return (
                <button
                  ref={(el) => {
                    sidebarButtons[idx()] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={isSelected()}
                  tabIndex={isSelected() ? 0 : -1}
                  onClick={() => selectSidebarSide(option.value)}
                  onKeyDown={(e) =>
                    handleRadioNav(
                      e,
                      idx(),
                      SIDEBAR_OPTIONS,
                      sidebarButtons,
                      selectSidebarSide,
                    )
                  }
                  class={`px-3.5 py-1.5 rounded text-row font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    isSelected()
                      ? "bg-theme-accent text-theme-on-accent"
                      : "text-theme-muted hover:bg-theme-hover hover:text-theme-text"
                  }`}
                >
                  <Icon class="w-3.5 h-3.5 flex-shrink-0" />
                  <span>{option.label}</span>
                </button>
              );
            }}
          </For>
        </div>
      </section>
      {/* Custom CSS */}
      <section class="bg-theme-canvas border border-theme-border rounded-lg p-3.5 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <div>
            <label
              for="settings-custom-css"
              class="text-section text-theme-text block"
            >
              Custom CSS
            </label>
            <span class="text-meta text-theme-muted">
              Optional stylesheet overrides injected into the app window.
            </span>
          </div>
          {settings().customCss.trim() && (
            <button
              type="button"
              onClick={() => {
                settingsStore.updateSetting("customCss", "");
                props.onSavedToast();
              }}
              class="px-2 py-1 rounded border border-theme-border text-meta text-theme-muted hover:text-theme-text hover:bg-theme-hover cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
        <textarea
          id="settings-custom-css"
          rows={4}
          spellcheck={false}
          value={settings().customCss}
          placeholder="/* Example: :root { --theme-accent: #a78bfa; } */"
          onInput={(e) =>
            settingsStore.updateSetting("customCss", e.currentTarget.value)
          }
          onBlur={() => props.onSavedToast()}
          class="w-full rounded border border-theme-border bg-theme-surface p-2.5 font-mono text-code text-theme-text placeholder:text-theme-muted/50 focus:border-theme-accent focus:outline-none select-text"
        />
      </section>
    </div>
  );
};
