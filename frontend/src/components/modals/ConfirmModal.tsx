import { Component, onCleanup, onMount, Show } from "solid-js";
import { AlertTriangle, X } from "../../icons";
import { confirmStore } from "../../store/confirmStore";

export const ConfirmModal: Component = () => {
  onMount(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!confirmStore.active()) return;
      if (event.key === "Escape") {
        event.preventDefault();
        confirmStore.respond(false);
      } else if (event.key === "Enter") {
        event.preventDefault();
        confirmStore.respond(true);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    onCleanup(() => window.removeEventListener("keydown", handleKeyDown));
  });

  return (
    <Show when={confirmStore.active()}>
      {(req) => (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="confirm-modal-title"
          aria-describedby="confirm-modal-message"
          class="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm select-none"
          onClick={(e) => {
            if (e.target === e.currentTarget) confirmStore.respond(false);
          }}
        >
          <div class="w-full max-w-md overflow-hidden rounded-lg border border-theme-border bg-theme-surface text-xs text-theme-text shadow-2xl">
            <div class="flex items-center justify-between gap-2 border-b border-theme-border bg-theme-elevated px-4 py-3">
              <div class="flex items-center gap-2">
                <AlertTriangle
                  size={16}
                  class={
                    req().danger ? "text-theme-deleted" : "text-theme-modified"
                  }
                  aria-hidden="true"
                />
                <h2
                  id="confirm-modal-title"
                  class="text-sm font-semibold text-theme-text"
                >
                  {req().title}
                </h2>
              </div>
              <button
                type="button"
                title="Cancel (Esc)"
                aria-label="Cancel"
                onClick={() => confirmStore.respond(false)}
                class="cursor-pointer rounded p-1 text-theme-muted hover:bg-theme-hover hover:text-theme-text"
              >
                <X size={15} />
              </button>
            </div>

            <div class="px-4 py-3.5">
              <p
                id="confirm-modal-message"
                class="whitespace-pre-line leading-relaxed text-theme-text/90"
              >
                {req().message}
              </p>
            </div>

            <div class="flex items-center justify-end gap-2 border-t border-theme-border bg-theme-elevated/60 px-4 py-2.5">
              <button
                type="button"
                onClick={() => confirmStore.respond(false)}
                class="cursor-pointer rounded border border-theme-border bg-theme-surface px-3 py-1.5 font-medium text-theme-text hover:bg-theme-hover"
              >
                {req().cancelLabel || "Cancel"}
              </button>
              <button
                type="button"
                onClick={() => confirmStore.respond(true)}
                class={`cursor-pointer rounded px-3 py-1.5 font-semibold transition-opacity hover:opacity-90 ${
                  req().danger
                    ? "bg-theme-deleted text-white"
                    : "bg-theme-accent text-theme-on-accent"
                }`}
              >
                {req().confirmLabel || "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}
    </Show>
  );
};
