import { Popover } from "@kobalte/core/popover";
import { ClipboardCheck } from "lucide-solid";
import { For, Show, createSignal, type Component } from "solid-js";
import { prStore } from "../../store/prStore";
import type { ReviewEvent } from "../../types/github";
import { prButton, prErrorText, prField, prPrimary } from "./prControls";

const events: readonly { value: ReviewEvent; label: string }[] = [
  { value: "COMMENT", label: "Comment" },
  { value: "APPROVE", label: "Approve" },
  { value: "REQUEST_CHANGES", label: "Request Changes" },
];

export const PrReviewBar: Component<{ disabled: boolean }> = (props) => {
  const [open, setOpen] = createSignal(false);
  const [event, setEvent] = createSignal<ReviewEvent>("COMMENT");
  const [body, setBody] = createSignal("");
  const [submitting, setSubmitting] = createSignal(false);
  const [error, setError] = createSignal("");
  const pending = prStore.pendingCommentsCount;
  const canSubmit = () =>
    !submitting() &&
    !props.disabled &&
    (event() === "APPROVE" ||
      Boolean(body().trim()) ||
      (event() === "COMMENT" && pending() > 0));

  async function submit() {
    if (!canSubmit()) return;
    setSubmitting(true);
    setError("");
    try {
      await prStore.submitReview(event(), body().trim());
      setOpen(false);
      setBody("");
      setEvent("COMMENT");
    } catch (cause) {
      setError(prErrorText(cause));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Popover
      gutter={8}
      placement="bottom-end"
      modal
      open={open()}
      onOpenChange={(next) => {
        if (!submitting()) setOpen(next);
      }}
    >
      <Popover.Trigger class={prPrimary} disabled={props.disabled}>
        <ClipboardCheck class="size-3.5" aria-hidden="true" />
        Submit Review ({pending()} pending)
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content class="z-50 w-80 max-w-[calc(100vw-1.5rem)] rounded-lg bg-theme-elevated p-3 text-theme-text shadow-xl">
          <Popover.Title class="text-section font-semibold">
            Submit review
          </Popover.Title>
          <Popover.Description class="mt-1 text-meta text-theme-muted">
            {pending()} pending {pending() === 1 ? "comment" : "comments"}
          </Popover.Description>
          <form
            class="mt-3 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <label class="block text-meta font-semibold">
              {event() === "REQUEST_CHANGES"
                ? "Review summary (required)"
                : "Review summary"}
              <textarea
                class={`mt-1 ${prField}`}
                rows={3}
                value={body()}
                readOnly={submitting()}
                onInput={(e) => setBody(e.currentTarget.value)}
              />
            </label>
            <fieldset class="space-y-1" disabled={submitting()}>
              <legend class="mb-1 text-meta font-semibold">
                Review decision
              </legend>
              <For each={events}>
                {(choice) => (
                  <label class="flex min-h-7 cursor-pointer items-center gap-2 text-row">
                    <input
                      type="radio"
                      name="pr-review-event"
                      class="accent-theme-accent"
                      checked={event() === choice.value}
                      onChange={() => setEvent(choice.value)}
                    />
                    {choice.label}
                  </label>
                )}
              </For>
            </fieldset>
            <Show when={error()}>
              <p role="alert" class="text-meta text-theme-deleted">
                {error()}
              </p>
            </Show>
            <div class="flex flex-wrap justify-end gap-2">
              <Popover.CloseButton class={prButton} disabled={submitting()}>
                Cancel
              </Popover.CloseButton>
              <button type="submit" class={prPrimary} disabled={!canSubmit()}>
                {submitting() ? "Submitting…" : "Submit review"}
              </button>
            </div>
          </form>
        </Popover.Content>
      </Popover.Portal>
    </Popover>
  );
};
