import {
  Component,
  createSignal,
  createUniqueId,
  For,
  onMount,
  Show,
} from "solid-js";
import { Switch } from "@kobalte/core/switch";
import { LoaderCircle, RefreshCw, RotateCcw } from "../../../icons";
import { aiSettingsStore } from "../../../store/aiSettingsStore";
import {
  AI_PROVIDER_IDS,
  isAIProviderId,
  PROMPT_SETTING,
  type AIProviderId,
  type CommitPromptMode,
} from "../../../types/ai";

const PROVIDERS: Record<AIProviderId, { label: string; example: string }> = {
  claude: { label: "Claude", example: "claude-haiku-5-5" },
  codex: { label: "Codex", example: "gpt-6-luna" },
  agy: { label: "Antigravity (agy)", example: "gemini-4-hydrogen" },
};

const MODES: readonly {
  id: CommitPromptMode;
  label: string;
  promptLabel: string;
}[] = [
  { id: "quick", label: "Quick Summary", promptLabel: "Quick Prompt" },
  { id: "indepth", label: "In-Depth", promptLabel: "In-Depth Prompt" },
];

const actionClass =
  "inline-flex items-center justify-center gap-1.5 rounded border border-theme-control-border bg-theme-canvas px-2.5 py-1.5 text-meta font-medium text-theme-text hover:bg-theme-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-theme-accent cursor-pointer disabled:cursor-wait disabled:opacity-60";
const inputClass =
  "w-full min-w-0 rounded border border-theme-control-border bg-theme-canvas px-2.5 py-1.5 text-row text-theme-text placeholder:text-theme-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-theme-accent";

interface ToggleProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  compact?: boolean;
}

const Toggle: Component<ToggleProps> = (props) => (
  <Switch
    checked={props.checked}
    onChange={props.onChange}
    class="inline-flex min-w-0 items-center gap-2.5"
  >
    <Switch.Input class="peer" />
    <Switch.Label
      class={
        props.compact
          ? "sr-only"
          : "cursor-pointer text-section text-theme-text"
      }
    >
      {props.label}
    </Switch.Label>
    <Switch.Control class="flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-theme-control-border bg-theme-elevated px-0.5 data-[checked]:border-theme-accent data-[checked]:bg-theme-accent peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-theme-accent">
      <Switch.Thumb class="size-3 rounded-full bg-theme-muted motion-safe:transition-transform data-[checked]:translate-x-4 data-[checked]:bg-theme-on-accent" />
    </Switch.Control>
  </Switch>
);

export const AISection: Component = () => {
  const { settings, providers, defaultPrompts } = aiSettingsStore;
  const [isDetecting, setIsDetecting] = createSignal(false);
  const [detectionError, setDetectionError] = createSignal("");
  const [promptError, setPromptError] = createSignal(false);
  const fieldId = createUniqueId();
  const diffKB = () => settings().maxDiffBytes / 1024;

  const refresh = async () => {
    setIsDetecting(true);
    setDetectionError("");
    try {
      await aiSettingsStore.refreshProviders();
    } catch {
      setDetectionError("Could not detect AI providers. Try refreshing.");
    } finally {
      setIsDetecting(false);
    }
  };

  const loadPrompts = async () => {
    setPromptError(false);
    try {
      await aiSettingsStore.loadDefaultPrompts();
    } catch {
      setPromptError(true);
    }
  };

  onMount(() => {
    void refresh();
    void loadPrompts();
  });

  return (
    <div class="min-w-0 space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="text-title text-theme-text">AI Commit Messages</h3>
        <button
          type="button"
          class={actionClass}
          onClick={aiSettingsStore.resetAll}
        >
          <RotateCcw class="size-3.5" aria-hidden="true" />
          Reset to default
        </button>
      </div>

      <div class="space-y-3">
        <Toggle
          label="Enable AI Commit Messages"
          checked={settings().enabled}
          onChange={(enabled) =>
            aiSettingsStore.updateSetting("enabled", enabled)
          }
        />
        <div class="grid items-start gap-x-4 gap-y-3 lg:grid-cols-2">
          <label class="block min-w-0 space-y-1.5">
            <span class="text-section text-theme-text">Active Provider</span>
            <select
              class={`${inputClass} cursor-pointer`}
              value={settings().provider}
              onChange={(event) => {
                const value = event.currentTarget.value;
                if (value === "auto" || isAIProviderId(value)) {
                  aiSettingsStore.updateSetting("provider", value);
                }
              }}
            >
              <option value="auto">Auto</option>
              <For each={AI_PROVIDER_IDS}>
                {(id) => <option value={id}>{PROVIDERS[id].label}</option>}
              </For>
            </select>
          </label>

          <fieldset class="min-w-0 space-y-1.5">
            <legend class="text-section text-theme-text">Default Mode</legend>
            <div class="inline-grid max-w-full grid-cols-2 gap-1 rounded border border-theme-control-border bg-theme-canvas p-1">
              <For each={MODES}>
                {(mode) => (
                  <label class="relative min-w-0">
                    <input
                      type="radio"
                      name={`${fieldId}-mode`}
                      checked={settings().defaultMode === mode.id}
                      onChange={() =>
                        aiSettingsStore.updateSetting("defaultMode", mode.id)
                      }
                      class="peer sr-only"
                    />
                    <span class="flex h-full cursor-pointer items-center justify-center rounded px-2.5 py-1 text-center text-meta font-medium text-theme-text hover:bg-theme-hover peer-checked:bg-theme-accent peer-checked:text-theme-on-accent peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-theme-accent">
                      {mode.label}
                    </span>
                  </label>
                )}
              </For>
            </div>
          </fieldset>
        </div>
      </div>

      <section class="space-y-2 border-t border-theme-border pt-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h4 class="text-section text-theme-text">Providers &amp; Models</h4>
          <button
            type="button"
            class={actionClass}
            onClick={() => void refresh()}
            disabled={isDetecting()}
          >
            <Show
              when={isDetecting()}
              fallback={<RefreshCw class="size-3.5" aria-hidden="true" />}
            >
              <LoaderCircle
                class="size-3.5 motion-safe:animate-spin"
                aria-hidden="true"
              />
            </Show>
            {isDetecting() ? "Detecting providers…" : "Refresh detection"}
          </button>
        </div>
        <Show when={detectionError()}>
          <p class="text-meta text-theme-deleted" role="alert">
            {detectionError()}
          </p>
        </Show>
        <For each={AI_PROVIDER_IDS}>
          {(id) => {
            const provider = PROVIDERS[id];
            const status = () => providers().find((item) => item.id === id);
            return (
              <div class="space-y-2 rounded-md border border-theme-border bg-theme-surface p-2.5">
                <div class="flex items-center justify-between gap-2">
                  <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h5 class="text-row font-semibold text-theme-text">
                      {provider.label}
                    </h5>
                    <span
                      class="rounded border border-theme-border bg-theme-canvas px-1.5 py-0.5 text-meta text-theme-muted"
                      title={status()?.binaryPath || undefined}
                    >
                      {status()?.installed
                        ? "Installed"
                        : status()
                          ? "Not found"
                          : isDetecting()
                            ? "Checking…"
                            : "Unknown"}
                    </span>
                  </div>
                  <Toggle
                    compact
                    label={`Enable ${provider.label}`}
                    checked={settings().enabledProviders[id]}
                    onChange={() => aiSettingsStore.toggleProviderEnabled(id)}
                  />
                </div>
                <label class="flex items-center gap-2 text-meta font-medium text-theme-muted">
                  <span>
                    Model<span class="sr-only"> for {provider.label}</span>
                  </span>
                  <input
                    type="text"
                    class={inputClass}
                    value={settings().models[id]}
                    placeholder={`CLI default (e.g. ${provider.example})`}
                    onInput={(event) =>
                      aiSettingsStore.setProviderModel(
                        id,
                        event.currentTarget.value,
                      )
                    }
                  />
                </label>
              </div>
            );
          }}
        </For>
      </section>

      <section class="space-y-1.5 border-t border-theme-border pt-4">
        <div class="flex items-center justify-between gap-2">
          <label for={`${fieldId}-diff`} class="text-section text-theme-text">
            Diff Context Limit
          </label>
          <output
            for={`${fieldId}-diff`}
            class="text-meta font-medium tabular-nums text-theme-text"
          >
            {Number(diffKB().toFixed(2))} KB
          </output>
        </div>
        <input
          type="range"
          id={`${fieldId}-diff`}
          min="4"
          max="32"
          step="1"
          value={diffKB()}
          aria-valuetext={`${Math.min(32, Math.max(4, diffKB()))} KB`}
          class="w-full cursor-pointer accent-[var(--theme-accent)]"
          onInput={(event) =>
            aiSettingsStore.updateSetting(
              "maxDiffBytes",
              event.currentTarget.valueAsNumber * 1024,
            )
          }
        />
        <div
          class="flex justify-between text-meta tabular-nums text-theme-muted"
          aria-hidden="true"
        >
          <span>4 KB</span>
          <span>32 KB</span>
        </div>
      </section>

      <section class="space-y-3 border-t border-theme-border pt-4">
        <h4 class="text-section text-theme-text">Prompt Templates</h4>
        <Show when={promptError()}>
          <div class="flex flex-wrap items-center gap-2">
            <p class="text-meta text-theme-deleted" role="alert">
              Could not load the default prompts.
            </p>
            <button
              type="button"
              class={actionClass}
              onClick={() => void loadPrompts()}
            >
              Try again
            </button>
          </div>
        </Show>
        <For each={MODES}>
          {(mode) => {
            const key = PROMPT_SETTING[mode.id];
            const id = `${fieldId}-${mode.id}-prompt`;
            return (
              <div class="space-y-1.5">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <label for={id} class="text-row font-medium text-theme-text">
                    {mode.promptLabel}
                  </label>
                  <button
                    type="button"
                    class={actionClass}
                    aria-label={`Reset ${mode.promptLabel.toLowerCase()}`}
                    onClick={() => aiSettingsStore.resetPrompt(mode.id)}
                  >
                    Reset prompt
                  </button>
                </div>
                <textarea
                  id={id}
                  rows={5}
                  class={`${inputClass} block resize-y`}
                  value={settings()[key]}
                  placeholder={defaultPrompts()?.[mode.id] ?? ""}
                  onInput={(event) =>
                    aiSettingsStore.updateSetting(
                      key,
                      event.currentTarget.value,
                    )
                  }
                />
              </div>
            );
          }}
        </For>
      </section>
    </div>
  );
};
