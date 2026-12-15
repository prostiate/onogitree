import { Component, createSignal, onCleanup, Show } from "solid-js";
import { DropdownMenu } from "@kobalte/core/dropdown-menu";
import {
  Check,
  ChevronDown,
  LoaderCircle,
  RefreshCw,
  Sparkles,
} from "../../../icons";
import { aiBridge } from "../../../services/aiBridge";
import { aiSettingsStore } from "../../../store/aiSettingsStore";
import { repoStore } from "../../../store/repoStore";
import { batchStore } from "../../../store/batchStore";
import { PROMPT_SETTING, type CommitPromptMode } from "../../../types/ai";
import { RepoStatus } from "../../../types/git";

interface CommitComposerProps {
  repo: RepoStatus;
  stagedCount: number;
}

export const CommitComposer: Component<CommitComposerProps> = (props) => {
  const [commitMessage, setCommitMessage] = createSignal<string>("");
  const [isAmending, setIsAmending] = createSignal<boolean>(false);
  const [showCommitMenu, setShowCommitMenu] = createSignal<boolean>(false);
  const [isCommitting, setIsCommitting] = createSignal(false);
  const [isGenerating, setIsGenerating] = createSignal(false);
  const [generationError, setGenerationError] = createSignal("");
  let textarea: HTMLTextAreaElement | undefined;
  let draftRevision = 0;
  onCleanup(() => {
    draftRevision += 1;
  });

  const canCommit = () =>
    !isCommitting() &&
    !props.repo.hasConflicts &&
    (isAmending() || (props.stagedCount > 0 && !!commitMessage().trim()));

  const handleCommit = async () => {
    if (!canCommit()) return;
    draftRevision += 1;
    const amend = isAmending();
    const msg = commitMessage().trim();
    setIsCommitting(true);
    try {
      await repoStore.commit(props.repo.path, msg, amend);
      setCommitMessage("");
      setIsAmending(false);
      setShowCommitMenu(false);
    } catch (err) {
      console.error("Commit failed:", err);
    } finally {
      setIsCommitting(false);
    }
  };

  const generateMessage = async (mode: CommitPromptMode) => {
    const settings = aiSettingsStore.settings();
    if (!settings.enabled || isGenerating() || isCommitting()) return;

    const { path, currentBranch } = props.repo;
    const revision = draftRevision;
    const isCurrentDraft = () =>
      draftRevision === revision &&
      props.repo.path === path &&
      props.repo.currentBranch === currentBranch &&
      aiSettingsStore.settings().enabled;

    setGenerationError("");
    setIsGenerating(true);
    try {
      const result = await aiBridge.generateCommitMessage({
        repoPath: path,
        provider: settings.provider,
        enabledProviders: settings.enabledProviders,
        models: settings.models,
        mode,
        customPrompt: settings[PROMPT_SETTING[mode]],
        maxDiffBytes: settings.maxDiffBytes,
      });
      if (isCurrentDraft()) {
        setCommitMessage(result.message);
        if (document.activeElement === document.body) textarea?.focus();
      }
    } catch (error) {
      if (isCurrentDraft()) {
        setGenerationError(
          typeof error === "string"
            ? error
            : error instanceof Error
              ? error.message
              : "Could not generate a commit message.",
        );
      }
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div class="flex flex-col gap-2 select-none">
      {/* Sync Changes Banner if unpushed/unpulled commits */}
      <Show when={props.repo.aheadCount > 0 || props.repo.behindCount > 0}>
        <button
          onClick={() => batchStore.setIsPushModalOpen(true)}
          class="w-full flex items-center justify-center gap-2 py-1.5 px-3 bg-theme-elevated hover:bg-theme-hover border border-theme-control-border text-theme-text font-semibold rounded text-meta cursor-pointer"
          title="Synchronize and push outgoing commits"
        >
          <RefreshCw class="w-3.5 h-3.5" />
          <span>
            Sync Changes{" "}
            {props.repo.aheadCount > 0 ? `${props.repo.aheadCount}↑` : ""}{" "}
            {props.repo.behindCount > 0 ? `${props.repo.behindCount}↓` : ""}
          </span>
        </button>
      </Show>

      {/* Commit Message Box */}
      <div class="flex flex-col gap-1.5">
        <div class="flex items-stretch gap-1.5">
          <Show when={aiSettingsStore.settings().enabled}>
            <div class="flex shrink-0 flex-col">
              <button
                type="button"
                aria-label="Generate commit message"
                title="Generate commit message using the default mode"
                disabled={isGenerating() || isCommitting()}
                onClick={() =>
                  void generateMessage(aiSettingsStore.settings().defaultMode)
                }
                class="inline-flex flex-1 min-h-7 w-7 items-center justify-center rounded-t border border-theme-control-border bg-theme-elevated text-theme-accent hover:bg-theme-hover focus-visible:z-10 disabled:cursor-default disabled:opacity-60 cursor-pointer"
              >
                <Show
                  when={isGenerating()}
                  fallback={<Sparkles class="size-3.5" aria-hidden="true" />}
                >
                  <LoaderCircle
                    class="size-3.5 motion-safe:animate-spin"
                    aria-hidden="true"
                  />
                </Show>
              </button>
              <DropdownMenu placement="bottom-start" gutter={4}>
                <DropdownMenu.Trigger
                  aria-label="Choose commit generation mode"
                  title="Choose commit generation mode"
                  disabled={isGenerating() || isCommitting()}
                  class="inline-flex h-4 w-7 items-center justify-center rounded-b border border-t-0 border-theme-control-border bg-theme-elevated text-theme-muted hover:bg-theme-hover hover:text-theme-text focus-visible:z-10 disabled:cursor-default disabled:opacity-60 cursor-pointer"
                >
                  <ChevronDown class="size-3" aria-hidden="true" />
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content class="z-50 max-w-[calc(100vw-1rem)] overflow-hidden rounded border border-theme-control-border bg-theme-elevated p-1 text-meta text-theme-text shadow-lg">
                    <DropdownMenu.Item
                      class="cursor-pointer rounded px-2.5 py-1.5 outline-none data-[highlighted]:bg-theme-hover"
                      onSelect={() => void generateMessage("quick")}
                    >
                      Quick Summary (1 line)
                    </DropdownMenu.Item>
                    <DropdownMenu.Item
                      class="cursor-pointer rounded px-2.5 py-1.5 outline-none data-[highlighted]:bg-theme-hover"
                      onSelect={() => void generateMessage("indepth")}
                    >
                      In-Depth (Subject + Bullets)
                    </DropdownMenu.Item>
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu>
            </div>
            <Show when={isGenerating()}>
              <span class="sr-only" role="status">
                Generating commit message…
              </span>
            </Show>
          </Show>
          <textarea
            ref={textarea}
            aria-label={`Commit message for ${props.repo.name}`}
            placeholder={`Message (Ctrl+Enter to commit on "${props.repo.currentBranch}")`}
            value={commitMessage()}
            readOnly={isCommitting()}
            onInput={(e) => {
              draftRevision += 1;
              setCommitMessage(e.currentTarget.value);
            }}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                void handleCommit();
              }
            }}
            rows={Math.min(5, Math.max(2, commitMessage().split("\n").length))}
            class="min-w-0 flex-1 px-2.5 py-1.5 bg-theme-canvas border border-theme-control-border rounded text-theme-text placeholder:text-theme-muted text-meta resize-none"
          />
        </div>
        <Show when={aiSettingsStore.settings().enabled && generationError()}>
          <p
            role="alert"
            class="max-h-24 overflow-y-auto break-words text-meta text-theme-deleted"
          >
            {generationError()}
          </p>
        </Show>

        {/* Commit Button & Dropdown */}
        <div class="flex items-center gap-1">
          <button
            onClick={() => void handleCommit()}
            disabled={!canCommit()}
            class="flex-1 flex items-center justify-center gap-1.5 py-1.5 bg-theme-accent hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed text-theme-on-accent font-semibold rounded text-meta cursor-pointer"
          >
            <Check class="w-4 h-4 stroke-[3]" />
            <span>
              {isCommitting()
                ? "Committing…"
                : isAmending()
                  ? "Amend Commit"
                  : "Commit"}
            </span>
            <span class="text-[10px] opacity-80 font-normal">
              ({props.stagedCount} staged)
            </span>
          </button>

          <div class="relative">
            <button
              onClick={() => setShowCommitMenu(!showCommitMenu())}
              aria-label="Commit options"
              aria-expanded={showCommitMenu()}
              disabled={isCommitting()}
              class="p-1.5 bg-theme-elevated hover:bg-theme-hover border border-theme-control-border text-theme-text rounded cursor-pointer disabled:opacity-50"
            >
              <ChevronDown class="w-4 h-4" />
            </button>

            <Show when={showCommitMenu()}>
              <div class="absolute right-0 bottom-8 w-44 bg-carbon-elevated border border-carbon-border rounded shadow-xl py-1 z-30 text-xs">
                <button
                  onClick={() => {
                    setIsAmending(!isAmending());
                    setShowCommitMenu(false);
                  }}
                  class="w-full text-left px-3 py-1.5 hover:bg-carbon-hover text-gray-200"
                >
                  {isAmending() ? "✓ Amend Mode Active" : "Toggle Amend Mode"}
                </button>
              </div>
            </Show>
          </div>
        </div>
      </div>
    </div>
  );
};
