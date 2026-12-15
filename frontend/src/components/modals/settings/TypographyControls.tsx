import { Component, For } from "solid-js";
import { WrapText } from "../../../icons";
import type {
  MonoFontFamily,
  UiFontFamily,
} from "../../../store/settingsStore";

interface TypographyControlsProps {
  uiFont: UiFontFamily;
  uiFontSize: number;
  monoFont: MonoFontFamily;
  monoFontSize: number;
  wordWrap: boolean;
  onUiFontChange: (font: UiFontFamily) => void;
  onUiFontSizeChange: (size: number) => void;
  onMonoFontChange: (font: MonoFontFamily) => void;
  onMonoFontSizeChange: (size: number) => void;
  onWordWrapChange: (enabled: boolean) => void;
}

const UI_FONTS: readonly UiFontFamily[] = [
  "Inter Variable",
  "Inter",
  "system-ui",
];
const MONO_FONTS: readonly MonoFontFamily[] = [
  "Liberation Mono",
  "JetBrains Mono",
  "Fira Code",
];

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
  value: string;
  size: number;
  min: number;
  max: number;
  defaultSize: number;
  options: readonly string[];
  onFontChange: (value: string) => void;
  onSizeChange: (size: number) => void;
}

const FontPickerCard: Component<FontPickerCardProps> = (props) => (
  <div class="bg-theme-canvas border border-theme-border rounded-lg p-3 space-y-3">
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
      value={props.value}
      onChange={(e) => props.onFontChange(e.currentTarget.value)}
      class="w-full px-2.5 py-1.5 rounded border border-theme-control-border bg-theme-surface text-theme-text text-row cursor-pointer"
    >
      <For each={props.options}>
        {(font) => (
          <option value={font}>
            {font === "system-ui" ? "System UI" : font}
          </option>
        )}
      </For>
    </select>

    <div class="space-y-1">
      <input
        aria-label={props.sizeLabel}
        type="range"
        min={props.min}
        max={props.max}
        step="1"
        value={props.size}
        onInput={(e) => props.onSizeChange(parseInt(e.currentTarget.value, 10))}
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
          value={props.uiFont}
          size={props.uiFontSize}
          min={12}
          max={20}
          defaultSize={16}
          options={UI_FONTS}
          onFontChange={(val) => props.onUiFontChange(val as UiFontFamily)}
          onSizeChange={(size) => props.onUiFontSizeChange(size)}
        />
        <FontPickerCard
          id="settings-mono-font"
          label="Monospace font"
          sizeLabel="Monospace font size"
          value={props.monoFont}
          size={props.monoFontSize}
          min={11}
          max={18}
          defaultSize={13}
          options={MONO_FONTS}
          onFontChange={(val) => props.onMonoFontChange(val as MonoFontFamily)}
          onSizeChange={(size) => props.onMonoFontSizeChange(size)}
        />
      </div>

      {/* Word Wrap switch */}
      <div class="flex items-center justify-between gap-3 bg-theme-canvas border border-theme-border rounded-lg px-3 py-2.5">
        <div class="flex items-center gap-2 min-w-0">
          <WrapText class="w-4 h-4 text-theme-accent flex-shrink-0" />
          <div class="min-w-0">
            <span class="text-row font-semibold text-theme-text block">
              Word wrap
            </span>
            <span class="text-meta text-theme-muted block">
              Wrap long lines in the diff preview (saved for diff and code
              views)
            </span>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={props.wordWrap}
          aria-label="Toggle word wrap"
          onClick={() => props.onWordWrapChange(!props.wordWrap)}
          class={`inline-flex items-center gap-2 px-2.5 py-1 rounded border text-meta font-semibold cursor-pointer transition-colors flex-shrink-0 ${
            props.wordWrap
              ? "bg-theme-accent text-theme-on-accent border-theme-accent"
              : "bg-theme-surface text-theme-muted border-theme-control-border hover:bg-theme-hover hover:text-theme-text"
          }`}
        >
          <span>{props.wordWrap ? "On" : "Off"}</span>
        </button>
      </div>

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
