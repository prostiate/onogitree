import { Component, onCleanup, onMount, Show } from "solid-js";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
  X,
} from "../../icons";
import { repoStore } from "../../store/repoStore";
import { updaterStore } from "../../store/updaterStore";

export const UpdateModal: Component = () => {
  onMount(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && updaterStore.isModalOpen()) {
        e.preventDefault();
        updaterStore.closeModal();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    onCleanup(() => window.removeEventListener("keydown", handleKeyDown));
  });

  return (
    <Show when={updaterStore.isModalOpen() && updaterStore.info()}>
      {(info) => (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Software Update"
          class="fixed inset-0 z-[65] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm select-none"
          onClick={(e) => {
            if (e.target === e.currentTarget && !updaterStore.isInstalling()) {
              updaterStore.closeModal();
            }
          }}
        >
          <div class="flex max-h-[80vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-theme-border bg-theme-surface text-xs text-theme-text shadow-2xl">
            <div class="flex items-center justify-between gap-2 border-b border-theme-border bg-theme-elevated px-4 py-3">
              <div class="flex items-center gap-2">
                <Download size={16} class="text-theme-accent" />
                <h2 class="text-sm font-semibold">
                  {info().hasUpdate
                    ? `Update Available: ${info().latestVersion}`
                    : "OnoGitTree is Up to Date"}
                </h2>
              </div>
              <button
                type="button"
                disabled={updaterStore.isInstalling()}
                onClick={() => updaterStore.closeModal()}
                title="Close (Esc)"
                class="cursor-pointer rounded p-1 text-theme-muted hover:bg-theme-hover hover:text-theme-text disabled:opacity-40"
              >
                <X size={15} />
              </button>
            </div>

            <div class="flex-1 space-y-3 overflow-y-auto p-4">
              <div class="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                <span class="rounded border border-theme-border bg-theme-elevated px-2 py-0.5 text-theme-muted">
                  Current: {info().currentVersion}
                </span>
                <span class="text-theme-muted">→</span>
                <span class="rounded border border-theme-accent/40 bg-theme-accent-soft px-2 py-0.5 font-semibold text-theme-accent">
                  Latest: {info().latestVersion}
                </span>
              </div>

              <Show when={info().releaseNotes}>
                <div class="max-h-60 overflow-y-auto rounded-lg border border-theme-border bg-theme-canvas p-3 font-mono text-[11px] whitespace-pre-wrap leading-relaxed text-theme-text/90">
                  {info().releaseNotes}
                </div>
              </Show>

              <Show when={updaterStore.error()}>
                {(err) => (
                  <div class="rounded border border-theme-deleted/40 bg-theme-deleted-bg p-2.5 text-theme-deleted">
                    {err()}
                  </div>
                )}
              </Show>

              <Show when={updaterStore.isInstalled()}>
                <div class="flex items-center gap-2 rounded border border-theme-added/40 bg-theme-added-bg p-2.5 text-theme-added">
                  <CheckCircle2 size={15} class="shrink-0" />
                  <span>
                    Update verified (SHA-256) and installed! Restart OnoGitTree
                    to use {info().latestVersion}.
                  </span>
                </div>
              </Show>
            </div>

            <div class="flex items-center justify-between gap-2 border-t border-theme-border bg-theme-elevated/60 px-4 py-2.5">
              <Show when={info().releaseUrl} fallback={<div />}>
                <button
                  type="button"
                  onClick={() => void repoStore.openPath(info().releaseUrl)}
                  class="flex cursor-pointer items-center gap-1 text-[11px] text-theme-muted hover:text-theme-accent"
                >
                  <ExternalLink size={12} />
                  <span>View on GitHub</span>
                </button>
              </Show>

              <div class="flex items-center gap-2">
                <button
                  type="button"
                  disabled={updaterStore.isInstalling()}
                  onClick={() => updaterStore.closeModal()}
                  class="cursor-pointer rounded border border-theme-border bg-theme-surface px-3 py-1.5 font-medium text-theme-text hover:bg-theme-hover disabled:opacity-40"
                >
                  Later
                </button>

                <Show
                  when={updaterStore.isInstalled()}
                  fallback={
                    <Show when={info().hasUpdate && info().canAutoInstall}>
                      <button
                        type="button"
                        disabled={updaterStore.isInstalling()}
                        onClick={() => void updaterStore.installUpdate()}
                        class="flex cursor-pointer items-center gap-1.5 rounded bg-theme-accent px-3 py-1.5 font-semibold text-theme-on-accent hover:opacity-90 disabled:opacity-60"
                      >
                        <Show
                          when={updaterStore.isInstalling()}
                          fallback={<Download size={13} />}
                        >
                          <Loader2 size={13} class="animate-spin" />
                        </Show>
                        <span>
                          {updaterStore.isInstalling()
                            ? "Downloading & Verifying..."
                            : "Download & Install"}
                        </span>
                      </button>
                    </Show>
                  }
                >
                  <button
                    type="button"
                    onClick={() => void updaterStore.restartApp()}
                    class="flex cursor-pointer items-center gap-1.5 rounded bg-theme-added px-3 py-1.5 font-semibold text-gray-950 hover:opacity-90"
                  >
                    <RefreshCw size={13} />
                    <span>Restart Now</span>
                  </button>
                </Show>
              </div>
            </div>
          </div>
        </div>
      )}
    </Show>
  );
};
