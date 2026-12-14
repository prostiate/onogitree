import { Component, For, Show } from "solid-js";
import { Monitor, Moon, Sun, Check, Type } from "lucide-solid";
import {
  settingsStore,
  type ThemeAppearance,
  type UiFontFamily,
} from "../../../store/settingsStore";

interface AppearanceSectionProps {
  onSavedToast: () => void;
}

export const AppearanceSection: Component<AppearanceSectionProps> = (props) => {
  const settings = () => settingsStore.settings();

  const themeOptions: {
    value: ThemeAppearance;
    label: string;
    icon: Component<{ class?: string }>;
    desc: string;
  }[] = [
    {
      value: "system",
      label: "System Default",
      icon: Monitor,
      desc: "Sync with OS light/dark appearance",
    },
    {
      value: "dark",
      label: "Warm Dark",
      icon: Moon,
      desc: "Dark workspace surfaces",
    },
    {
      value: "light",
      label: "Warm Light",
      icon: Sun,
      desc: "Crisp slate workspace for daylight",
    },
  ];

  const fontOptions: readonly UiFontFamily[] = [
    "Inter Variable",
    "Inter",
    "system-ui",
  ];

  return (
    <div class="space-y-6 select-none">
      <div>
        <h3 class="text-sm font-bold text-gray-100 mb-1">
          Appearance, Themes & Typography
        </h3>
        <p class="text-[11.5px] text-gray-400">
          Choose a color mode and interface font.
        </p>
      </div>

      {/* 1. Color modes Grid */}
      <div class="space-y-3">
        <label class="font-semibold text-gray-200 block text-xs">
          Color mode
        </label>
        <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
          <For each={themeOptions}>
            {(theme) => {
              const Icon = theme.icon;
              const isSelected = () => settings().themeMode === theme.value;
              return (
                <button
                  type="button"
                  aria-pressed={isSelected()}
                  onClick={() => {
                    settingsStore.updateSetting("themeMode", theme.value);
                    props.onSavedToast();
                  }}
                  class={`p-3 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                    isSelected()
                      ? "bg-git-indigo/15 border-git-indigo text-white shadow-md ring-1 ring-git-indigo"
                      : "bg-carbon-base border-carbon-border text-gray-300 hover:bg-carbon-elevated hover:border-gray-600"
                  }`}
                >
                  <div class="flex items-center justify-between mb-2">
                    <Icon class="w-4 h-4 text-git-indigo" />
                    <Show when={isSelected()}>
                      <Check class="w-3.5 h-3.5 text-git-indigo" />
                    </Show>
                  </div>
                  <div>
                    <span class="font-bold text-xs block">{theme.label}</span>
                    <span class="text-[10.5px] text-gray-400 leading-tight block mt-0.5">
                      {theme.desc}
                    </span>
                  </div>
                </button>
              );
            }}
          </For>
        </div>
      </div>

      {/* Custom Theme Color Inputs */}
      <div class="space-y-3">
        <div class="flex items-center justify-between">
          <label class="font-semibold text-gray-200 block text-xs flex items-center gap-1.5">
            <Type class="w-3.5 h-3.5 text-git-indigo" />
            <span>Workspace Typography</span>
          </label>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <For each={fontOptions}>
            {(font) => {
              const isSelected = () => settings().uiFont === font;
              return (
                <button
                  type="button"
                  aria-pressed={isSelected()}
                  onClick={() => {
                    settingsStore.updateSetting("uiFont", font);
                    props.onSavedToast();
                  }}
                  class={`p-2.5 rounded-lg border text-left cursor-pointer transition-all flex flex-col justify-between ${
                    isSelected()
                      ? "bg-git-indigo/15 border-git-indigo text-white shadow-sm"
                      : "bg-carbon-base border-carbon-border text-gray-300 hover:bg-carbon-elevated"
                  }`}
                >
                  <span class="font-bold text-xs block truncate">
                    {font === "system-ui" ? "System font" : font}
                  </span>
                </button>
              );
            }}
          </For>
        </div>
      </div>

      <div class="bg-carbon-base border border-carbon-border rounded-xl p-4 space-y-3">
        <div class="flex items-center justify-between">
          <span class="font-semibold text-gray-200 text-xs">
            Interface font size
          </span>
          <span class="font-mono text-xs font-bold text-git-indigo">
            {settings().uiFontSize} px
          </span>
        </div>
        <input
          aria-label="Interface font size"
          type="range"
          min="10"
          max="16"
          step="1"
          value={settings().uiFontSize}
          onInput={(e) =>
            settingsStore.updateSetting(
              "uiFontSize",
              parseInt(e.currentTarget.value, 10),
            )
          }
          class="w-full accent-git-indigo cursor-pointer"
        />
        <div class="flex items-center justify-between text-[10.5px] text-gray-400 font-mono">
          <span>Compact (10px)</span>
          <span>Standard (13px)</span>
          <span>Comfortable (16px)</span>
        </div>
      </div>
    </div>
  );
};
