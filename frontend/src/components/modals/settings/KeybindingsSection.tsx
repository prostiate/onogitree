import {
  Component,
  createMemo,
  createSignal,
  For,
  onCleanup,
  onMount,
  Show,
} from "solid-js";
import { AlertTriangle, RotateCcw, Search, X } from "../../../icons";
import { settingsStore } from "../../../store/settingsStore";
import {
  eventToCombo,
  findKeybindingConflicts,
  formatComboForDisplay,
  getEffectiveCombo,
  KEYBINDING_DEFS,
  type KeybindingCategory,
  type KeybindingId,
} from "../../../utils/keybindings";

const CATEGORIES: readonly KeybindingCategory[] = [
  "Workspace",
  "Views & Graph",
  "Git",
  "Tabs",
];

interface KeybindingsSectionProps {
  onSavedToast?: () => void;
}

export const KeybindingsSection: Component<KeybindingsSectionProps> = (
  props,
) => {
  const [search, setSearch] = createSignal("");
  const [recordingId, setRecordingId] = createSignal<KeybindingId | null>(null);

  const overrides = () => settingsStore.settings().keybindings ?? {};
  const hasCustomizations = () => Object.keys(overrides()).length > 0;

  onMount(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const targetId = recordingId();
      if (!targetId) return;
      event.preventDefault();
      event.stopPropagation();

      if (event.key === "Escape") {
        setRecordingId(null);
        return;
      }
      if (
        (event.key === "Backspace" || event.key === "Delete") &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey
      ) {
        settingsStore.setKeybinding(targetId, "");
        setRecordingId(null);
        props.onSavedToast?.();
        return;
      }
      const combo = eventToCombo(event);
      if (!combo) return;
      settingsStore.setKeybinding(targetId, combo);
      setRecordingId(null);
      props.onSavedToast?.();
    };
    window.addEventListener("keydown", handleKeyDown, true);
    onCleanup(() => window.removeEventListener("keydown", handleKeyDown, true));
  });

  const filteredDefs = createMemo(() => {
    const q = search().trim().toLowerCase();
    if (!q) return KEYBINDING_DEFS;
    return KEYBINDING_DEFS.filter((def) => {
      const combo = formatComboForDisplay(
        getEffectiveCombo(def.id, overrides()),
      ).toLowerCase();
      return (
        def.label.toLowerCase().includes(q) ||
        def.description.toLowerCase().includes(q) ||
        def.category.toLowerCase().includes(q) ||
        combo.includes(q)
      );
    });
  });

  return (
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="text-sm font-semibold text-theme-text">
            Keyboard Shortcuts
          </h3>
          <p class="text-[11px] text-theme-muted">
            Click any shortcut to record a new key combination. Press{" "}
            <kbd class="rounded border border-theme-border bg-theme-elevated px-1 font-mono text-[10px]">
              Esc
            </kbd>{" "}
            to cancel or{" "}
            <kbd class="rounded border border-theme-border bg-theme-elevated px-1 font-mono text-[10px]">
              Backspace
            </kbd>{" "}
            to unbind.
          </p>
        </div>

        <Show when={hasCustomizations()}>
          <button
            type="button"
            onClick={() => {
              settingsStore.resetAllKeybindings();
              props.onSavedToast?.();
            }}
            class="flex cursor-pointer items-center gap-1.5 rounded border border-theme-border bg-theme-elevated px-2.5 py-1.5 text-[11px] font-medium text-theme-text hover:bg-theme-hover"
          >
            <RotateCcw size={12} />
            <span>Reset All Defaults</span>
          </button>
        </Show>
      </div>

      <div class="relative flex items-center">
        <Search
          size={13}
          class="pointer-events-none absolute left-2.5 text-theme-muted"
        />
        <input
          type="text"
          value={search()}
          onInput={(e) => setSearch(e.currentTarget.value)}
          placeholder="Search commands or shortcuts..."
          class="w-full rounded border border-theme-control-border bg-theme-canvas py-1.5 pl-8 pr-7 font-mono text-xs text-theme-text focus:border-theme-accent focus:outline-none"
        />
        <Show when={search()}>
          <button
            type="button"
            onClick={() => setSearch("")}
            aria-label="Clear search"
            class="absolute right-2 cursor-pointer rounded p-0.5 text-theme-muted hover:text-theme-text"
          >
            <X size={12} />
          </button>
        </Show>
      </div>

      <div class="space-y-4">
        <For each={CATEGORIES}>
          {(category) => {
            const items = () =>
              filteredDefs().filter((d) => d.category === category);
            return (
              <Show when={items().length > 0}>
                <div class="space-y-1.5">
                  <div class="text-[10.5px] font-semibold uppercase tracking-wider text-theme-muted">
                    {category}
                  </div>
                  <div class="divide-y divide-theme-border rounded-lg border border-theme-border bg-theme-canvas">
                    <For each={items()}>
                      {(def) => {
                        const combo = () =>
                          getEffectiveCombo(def.id, overrides());
                        const isCustomized = () => def.id in overrides();
                        const isRecording = () => recordingId() === def.id;
                        const conflicts = () =>
                          findKeybindingConflicts(
                            overrides(),
                            def.id,
                            combo(),
                          );
                        return (
                          <div class="flex items-center justify-between gap-3 px-3 py-2">
                            <div class="min-w-0 flex-1">
                              <div class="flex items-center gap-2">
                                <span class="font-medium text-theme-text">
                                  {def.label}
                                </span>
                                <Show when={isCustomized()}>
                                  <span class="rounded bg-theme-accent-soft px-1.5 py-0.5 text-[9.5px] font-semibold text-theme-accent">
                                    Custom
                                  </span>
                                </Show>
                              </div>
                              <p class="truncate text-[11px] text-theme-muted">
                                {def.description}
                              </p>
                              <Show when={conflicts().length > 0}>
                                <div class="mt-1 flex items-center gap-1 text-[10.5px] text-theme-modified">
                                  <AlertTriangle size={11} />
                                  <span>
                                    Conflicts with:{" "}
                                    {conflicts()
                                      .map((c) => c.label)
                                      .join(", ")}
                                  </span>
                                </div>
                              </Show>
                            </div>

                            <div class="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setRecordingId(isRecording() ? null : def.id)
                                }
                                title="Click to record a new shortcut"
                                class={`min-w-[112px] cursor-pointer rounded border px-2.5 py-1 text-center font-mono text-[11px] font-semibold transition-colors ${
                                  isRecording()
                                    ? "animate-pulse border-theme-accent bg-theme-accent-soft text-theme-accent"
                                    : combo()
                                      ? "border-theme-control-border bg-theme-elevated text-theme-text hover:border-theme-accent"
                                      : "border-dashed border-theme-border bg-theme-surface text-theme-muted hover:border-theme-accent"
                                }`}
                              >
                                {isRecording()
                                  ? "Press keys..."
                                  : formatComboForDisplay(combo())}
                              </button>

                              <Show when={isCustomized()}>
                                <button
                                  type="button"
                                  title={`Reset to default (${formatComboForDisplay(def.defaultCombo)})`}
                                  aria-label={`Reset ${def.label} to default`}
                                  onClick={() => {
                                    settingsStore.resetKeybinding(def.id);
                                    props.onSavedToast?.();
                                  }}
                                  class="cursor-pointer rounded p-1 text-theme-muted hover:bg-theme-hover hover:text-theme-text"
                                >
                                  <RotateCcw size={12} />
                                </button>
                              </Show>
                            </div>
                          </div>
                        );
                      }}
                    </For>
                  </div>
                </div>
              </Show>
            );
          }}
        </For>
      </div>
    </div>
  );
};
