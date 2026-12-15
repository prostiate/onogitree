import { Component, For, Show } from "solid-js";
import { Check } from "../../../icons";
import {
  THEME_PRESETS,
  type ThemePresetId,
} from "../../../store/settingsStore";

interface ThemePresetGridProps {
  activePreset: ThemePresetId;
  onSelectPreset: (presetId: ThemePresetId) => void;
}

const PRESET_DESCRIPTIONS: Record<ThemePresetId, string> = {
  "t3-code": "Crisp obsidian dark & cobalt blue accent",
  "t3-chat": "Signature plum dark & magenta rose accent",
  grove: "Deep forest green & soft emerald accent",
  ocean: "Deep oceanic slate & azure blue accent",
  ember: "Smoked charcoal & warm burnt-amber accent",
  iris: "Midnight indigo & soft violet accent",
};

const PRESET_IDS = Object.keys(THEME_PRESETS) as ThemePresetId[];

function orbBackground(canvas: string, accent: string): string {
  return `linear-gradient(135deg, ${canvas} 62%, ${accent} 62%)`;
}

export const ThemePresetGrid: Component<ThemePresetGridProps> = (props) => {
  const buttons: (HTMLButtonElement | undefined)[] = [];

  const handleKeyDown = (e: KeyboardEvent, index: number) => {
    let next = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      next = (index + 1) % PRESET_IDS.length;
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      next = (index - 1 + PRESET_IDS.length) % PRESET_IDS.length;
    }
    if (next >= 0) {
      e.preventDefault();
      props.onSelectPreset(PRESET_IDS[next]);
      buttons[next]?.focus();
    }
  };

  return (
    <div
      class="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
      role="radiogroup"
      aria-label="Theme preset"
    >
      <For each={PRESET_IDS}>
        {(presetId, idx) => {
          const preset = THEME_PRESETS[presetId];
          const isSelected = () => props.activePreset === presetId;

          return (
            <button
              ref={(el) => {
                buttons[idx()] = el;
              }}
              type="button"
              role="radio"
              aria-checked={isSelected()}
              tabIndex={isSelected() ? 0 : -1}
              onClick={() => props.onSelectPreset(presetId)}
              onKeyDown={(e) => handleKeyDown(e, idx())}
              class={`p-3 rounded-lg border text-left transition-colors cursor-pointer flex flex-col gap-3 ${
                isSelected()
                  ? "bg-theme-accent-soft/50 border-theme-accent ring-1 ring-theme-accent text-theme-text"
                  : "bg-theme-canvas border-theme-border text-theme-text hover:bg-theme-hover hover:border-theme-control-border"
              }`}
            >
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <span class="text-row font-semibold text-theme-text block truncate">
                    {preset.label}
                  </span>
                  <span class="text-meta text-theme-muted block truncate">
                    {PRESET_DESCRIPTIONS[presetId]}
                  </span>
                </div>
                <Show when={isSelected()}>
                  <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-theme-accent text-theme-on-accent text-[11px] font-semibold flex-shrink-0">
                    <Check class="w-3 h-3 stroke-[2.5]" />
                    <span>Active</span>
                  </span>
                </Show>
              </div>

              <div class="flex items-center gap-4">
                <div class="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    class="w-6 h-6 rounded-full border border-theme-control-border/70 flex-shrink-0"
                    style={{
                      background: orbBackground(
                        preset.dark.canvas,
                        preset.dark.accent,
                      ),
                    }}
                  />
                  <span class="text-meta text-theme-muted">Dark</span>
                </div>

                <div class="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    class="w-6 h-6 rounded-full border border-theme-control-border/70 flex-shrink-0"
                    style={{
                      background: orbBackground(
                        preset.light.canvas,
                        preset.light.accent,
                      ),
                    }}
                  />
                  <span class="text-meta text-theme-muted">Light</span>
                </div>
              </div>
            </button>
          );
        }}
      </For>
    </div>
  );
};
