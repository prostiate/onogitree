import { Component, For } from "solid-js";
import { WrapText } from "../../../icons";
import type {
  MonoFontFamily,
  UiFontFamily,
} from "../../../store/settingsStore";
import {
  MONO_FONT_PRESETS,
  UI_FONT_PRESETS,
} from "../../../utils/appearanceFonts";

interface TypographyControlsProps {
  uiFont: UiFontFamily;
  uiFontSize: number;
  monoFont: MonoFontFamily;
  monoFontSize: number;
  fontSmoothing: boolean;
  wordWrap: boolean;
  onUiFontChange: (font: UiFontFamily) => void;
  onUiFontSizeChange: (size: number) => void;
  onMonoFontChange: (font: MonoFontFamily) => void;
  onMonoFontSizeChange: (size: number) => void;
  onFontSmoothingChange: (enabled: boolean) => void;
  onWordWrapChange: (enabled: boolean) => void;
}

const PREVIEW_LINES = [
  {
    line: "41",
    tone: "text-theme-muted",
    text: "  const gutterWidth = lineCount >= 1000 ? 48 : 36;",
  },
  {
    line: "42",
    tone: "bg-theme-deleted-bg text-theme-deleted",
    text: "- return formatDiffRow(line, { wrap: false, keepGutterAligned: false });",
  },
  {
    line: "42",
    tone: "bg-theme-added-bg text-theme-added",
    text: "+ return formatDiffRow(line, { wrap: settings.wordWrap, keepGutterAligned: true });",
  },
] as const;

interface FontPickerCardProps {
  id: string;
  label: string;
  sizeLabel: string;
  customPlaceholder: string;
  value: string;
  size: number;
  min: number;
  max: number;
  defaultSize: number;
  options: readonly string[];
  onFontChange: (value: string) => void;
  onSizeChange: (size: number) => void;
}

const FontPickerCard: Component<FontPickerCardProps> = (props) => {
  const isPreset = () => props.options.includes(props.value);

  return (
    <div class="bg-theme-canvas border border-theme-border rounded-lg p-3.5 space-y-3">
      <div class="flex items-center justify-between gap-2">
        <label for={props.id} class="text-row font-semibold text-theme-text">
          {props.label}
        </label>
        <span class="font-mono text-meta text-theme-accent tabular-nums">
          {props.size}px
        </span>
      </div>

      <select
        id={props.id}
        value={isPreset() ? props.value : "__custom__"}
        onChange={(e) => {
          const val = e.currentTarget.value;
          if (val !== "__custom__") props.onFontChange(val);
        }}
        class="w-full px-2.5 py-1.5 rounded border border-theme-control-border bg-theme-surface text-theme-text text-row cursor-pointer"
      >
        <For each={props.options}>
          {(font) => <option value={font}>{font}</option>}
        </For>
        <option value="__custom__">Custom font…</option>
      </select>

      <input
        type="text"
        aria-label={`${props.label} custom family`}
        value={props.value}
        placeholder={props.customPlaceholder}
        onChange={(e) => {
          const trimmed = e.currentTarget.value.trim();
          if (trimmed) props.onFontChange(trimmed);
        }}
        class="w-full px-2.5 py-1.5 rounded border border-theme-border bg-theme-surface text-theme-text text-meta font-mono placeholder:text-theme-muted/60 focus:border-theme-accent focus:outline-none"
      />

      <div class="space-y-1">
        <input
          aria-label={props.sizeLabel}
          type="range"
          min={props.min}
          max={props.max}
          step="1"
          value={props.size}
          onInput={(e) =>
            props.onSizeChange(parseInt(e.currentTarget.value, 10))
          }
          class="w-full accent-[var(--theme-accent)] cursor-pointer"
        />
        <div class="flex justify-between text-[11px] text-theme-muted font-mono tabular-nums">
          <span>{props.min}px</span>
          <span>{props.defaultSize}px default</span>
          <span>{props.max}px</span>
        </div>
      </div>
    </div>
  );
};

export const TypographyControls: Component<TypographyControlsProps> = (
  props,
) => {
  const lineClass = () =>
    props.wordWrap
      ? "whitespace-pre-wrap break-words min-w-0"
      : "whitespace-pre";

  return (
    <div class="space-y-4">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <FontPickerCard
          id="settings-ui-font"
          label="Interface font"
          sizeLabel="Interface font size"
          customPlaceholder="e.g. Geist, Inter, Segoe UI"
          value={props.uiFont}
          size={props.uiFontSize}
          min={12}
          max={20}
          defaultSize={16}
          options={UI_FONT_PRESETS}
          onFontChange={(val) => props.onUiFontChange(val)}
          onSizeChange={(size) => props.onUiFontSizeChange(size)}
        />
        <FontPickerCard
          id="settings-mono-font"
          label="Code & diff font"
          sizeLabel="Code and diff font size"
          customPlaceholder="e.g. JetBrains Mono, Berkeley Mono"
          value={props.monoFont}
          size={props.monoFontSize}
          min={11}
          max={20}
          defaultSize={13}
          options={MONO_FONT_PRESETS}
          onFontChange={(val) => props.onMonoFontChange(val)}
          onSizeChange={(size) => props.onMonoFontSizeChange(size)}
        />
      </div>

      {/* Font Smoothing & Word Wrap switches */}
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div class="flex items-center justify-between gap-3 bg-theme-canvas border border-theme-border rounded-lg px-3.5 py-2.5">
          <div class="min-w-0">
            <span class="text-row font-semibold text-theme-text block">
              Font smoothing
            </span>
            <span class="text-meta text-theme-muted block">
              Use antialiased text rendering across UI and diffs
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={props.fontSmoothing}
            aria-label="Toggle font smoothing"
            onClick={() => props.onFontSmoothingChange(!props.fontSmoothing)}
            class={`inline-flex items-center px-2.5 py-1 rounded border text-meta font-semibold cursor-pointer transition-colors flex-shrink-0 ${
              props.fontSmoothing
                ? "bg-theme-accent text-theme-on-accent border-theme-accent"
                : "bg-theme-surface text-theme-muted border-theme-control-border hover:bg-theme-hover hover:text-theme-text"
            }`}
          >
            {props.fontSmoothing ? "On" : "Off"}
          </button>
        </div>

        <div class="flex items-center justify-between gap-3 bg-theme-canvas border border-theme-border rounded-lg px-3.5 py-2.5">
          <div class="flex items-center gap-2 min-w-0">
            <WrapText class="w-4 h-4 text-theme-accent flex-shrink-0" />
            <div class="min-w-0">
              <span class="text-row font-semibold text-theme-text block">
                Word wrap
              </span>
              <span class="text-meta text-theme-muted block">
                Wrap long lines in diff and code views
              </span>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={props.wordWrap}
            aria-label="Toggle word wrap"
            onClick={() => props.onWordWrapChange(!props.wordWrap)}
            class={`inline-flex items-center px-2.5 py-1 rounded border text-meta font-semibold cursor-pointer transition-colors flex-shrink-0 ${
              props.wordWrap
                ? "bg-theme-accent text-theme-on-accent border-theme-accent"
                : "bg-theme-surface text-theme-muted border-theme-control-border hover:bg-theme-hover hover:text-theme-text"
            }`}
          >
            {props.wordWrap ? "On" : "Off"}
          </button>
        </div>
      </div>

      {/* Live Preview */}
      <div class="bg-theme-canvas border border-theme-border rounded-lg overflow-hidden">
        <div class="px-3 py-2 bg-theme-elevated border-b border-theme-border flex items-center justify-between gap-2">
          <span class="text-row font-semibold text-theme-text truncate">
            feat(diff): align line numbers on wrapped hunks
          </span>
          <span class="text-meta text-theme-muted font-mono tabular-nums flex-shrink-0">
            7a9c2e1
          </span>
        </div>

        <div
          class={`font-mono text-code py-1.5 ${props.wordWrap ? "overflow-x-hidden" : "overflow-x-auto"}`}
        >
          <For each={PREVIEW_LINES}>
            {(row) => (
              <div class={`flex px-3 py-0.5 ${row.tone}`}>
                <span class="w-8 flex-shrink-0 select-none text-right pr-3 tabular-nums">
                  {row.line}
                </span>
                <span class={lineClass()}>{row.text}</span>
              </div>
            )}
          </For>
        </div>
      </div>
    </div>
  );
};
