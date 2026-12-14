import { Component, createSignal, Show } from "solid-js";
import { Check, ChevronDown, RefreshCw } from "lucide-solid";
import { repoStore } from "../../../store/repoStore";
import { batchStore } from "../../../store/batchStore";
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
  const canCommit = () =>
    !isCommitting() &&
    !props.repo.hasConflicts &&
    (isAmending() || (props.stagedCount > 0 && !!commitMessage().trim()));

  const handleCommit = async () => {
    if (!canCommit()) return;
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
        <div class="relative">
          <textarea
            aria-label={`Commit message for ${props.repo.name}`}
            placeholder={`Message (Ctrl+Enter to commit on "${props.repo.currentBranch}")`}
            value={commitMessage()}
            readOnly={isCommitting()}
            onInput={(e) => setCommitMessage(e.currentTarget.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                void handleCommit();
              }
            }}
            rows={2}
            class="w-full px-2.5 py-1.5 bg-theme-canvas border border-theme-control-border rounded text-theme-text placeholder:text-theme-muted text-meta resize-none"
          />
        </div>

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
