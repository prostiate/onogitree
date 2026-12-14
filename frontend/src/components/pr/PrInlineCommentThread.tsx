import { For, Show, createSignal, onMount, type Component } from "solid-js";
import { Trash2 } from "lucide-solid";
import { prStore } from "../../store/prStore";
import type {
  InlineCommentDraft,
  PRComment,
  PRReviewThread,
} from "../../types/github";
import {
  prButton,
  prDate,
  prErrorText,
  prField,
  prPrimary,
} from "./prControls";

type CommentTarget =
  | Omit<
      Extract<InlineCommentDraft, { path: string }>,
      "body" | "publishImmediately"
    >
  | { threadNodeId: string };

interface PrInlineCommentThreadProps {
  thread?: PRReviewThread;
  comments?: readonly PRComment[];
  pendingIds: ReadonlySet<string>;
  target?: CommentTarget;
  canComment: boolean;
  onCancel?: () => void;
}

export const PrInlineCommentThread: Component<PrInlineCommentThreadProps> = (
  props,
) => {
  const [replying, setReplying] = createSignal(Boolean(props.target));
  const [body, setBody] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal("");
  let replyButton: HTMLButtonElement | undefined;
  const comments = () => props.thread?.comments ?? props.comments ?? [];
  const posted = () =>
    props.thread &&
    comments().some((comment) => !props.pendingIds.has(comment.nodeId));
  const target = () =>
    props.target ??
    (posted() && props.thread
      ? { threadNodeId: props.thread.nodeId }
      : undefined);

  const locationLabel = () => {
    const thread = props.thread;
    const location =
      props.target && "path" in props.target ? props.target : undefined;
    const line = location?.line ?? thread?.line ?? thread?.originalLine;
    const side = location?.side ?? thread?.diffSide;
    return line ? `${side === "LEFT" ? "Old" : "New"} line ${line}` : "";
  };

  function closeComposer() {
    setReplying(false);
    setBody("");
    setError("");
    if (props.onCancel) props.onCancel();
    else replyButton?.focus();
  }

  async function run(action: () => Promise<void>) {
    if (busy()) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (cause) {
      setError(prErrorText(cause));
    } finally {
      setBusy(false);
    }
  }

  function addComment(publishImmediately: boolean) {
    const location = target();
    if (!location || !body().trim()) return;
    void run(async () => {
      await prStore.addInlineComment({
        ...location,
        body: body().trim(),
        publishImmediately,
      });
      closeComposer();
    });
  }

  return (
    <section
      aria-label={props.target ? "New inline comment" : "Inline conversation"}
      class="border-y border-theme-border bg-theme-surface px-3 py-2 select-text"
    >
      <Show
        when={
          locationLabel() ||
          props.thread?.isResolved ||
          props.thread?.isOutdated
        }
      >
        <div class="mb-2 flex gap-2 text-meta font-medium">
          <Show when={locationLabel()}>
            <span class="text-theme-muted">{locationLabel()}</span>
          </Show>
          <Show when={props.thread?.isResolved}>
            <span class="rounded bg-theme-added-bg px-1.5 text-theme-added">
              Resolved
            </span>
          </Show>
          <Show when={props.thread?.isOutdated}>
            <span class="rounded bg-theme-elevated px-1.5 text-theme-muted">
              Outdated
            </span>
          </Show>
        </div>
      </Show>
      <For each={comments()}>
        {(comment) => {
          const pending = () => props.pendingIds.has(comment.nodeId);
          return (
            <article class="mb-2">
              <div class="flex min-h-7 flex-wrap items-center gap-x-2 text-meta">
                <strong class="font-semibold">
                  {comment.author || (pending() ? "You" : "Deleted user")}
                </strong>
                <Show when={comment.createdAt}>
                  <time class="text-theme-muted" dateTime={comment.createdAt}>
                    {prDate(comment.createdAt)}
                  </time>
                </Show>
                <Show when={pending()}>
                  <span class="rounded bg-theme-modified-bg px-1.5 font-medium text-theme-modified">
                    Pending
                  </span>
                  <button
                    type="button"
                    aria-label="Delete pending comment"
                    title="Delete pending comment"
                    disabled={busy()}
                    class="grid size-6 place-items-center rounded text-theme-deleted hover:bg-theme-hover disabled:opacity-50"
                    onClick={() =>
                      void run(() =>
                        prStore.deletePendingComment(comment.nodeId),
                      )
                    }
                  >
                    <Trash2 class="size-3.5" aria-hidden="true" />
                  </button>
                </Show>
              </div>
              <p class="whitespace-pre-wrap break-words text-row">
                {comment.body}
              </p>
            </article>
          );
        }}
      </For>
      <Show when={replying() && props.canComment && target()}>
        <form
          class="my-1 space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            addComment(false);
          }}
        >
          <label class="block text-meta font-semibold">
            {props.target ? "Inline comment" : "Reply"}
            <textarea
              ref={(element) => onMount(() => element.focus())}
              rows={3}
              value={body()}
              readOnly={busy()}
              class={`mt-1 ${prField}`}
              onInput={(event) => setBody(event.currentTarget.value)}
            />
          </label>
          <div class="flex flex-wrap gap-2">
            <button
              type="button"
              class={prButton}
              disabled={busy()}
              onClick={closeComposer}
            >
              Cancel
            </button>
            <button
              type="button"
              class={prButton}
              disabled={busy() || !body().trim()}
              onClick={() => addComment(true)}
            >
              Add single comment
            </button>
            <button
              type="submit"
              class={prPrimary}
              disabled={busy() || !body().trim()}
            >
              Add to pending review
            </button>
          </div>
        </form>
      </Show>
      <Show when={error()}>
        <p role="alert" class="mt-2 break-words text-meta text-theme-deleted">
          {error()}
        </p>
      </Show>
      <Show when={posted() && props.thread}>
        {(thread) => (
          <div class="flex flex-wrap gap-2">
            <Show when={!replying() && props.canComment}>
              <button
                type="button"
                class={prButton}
                disabled={busy()}
                ref={(element) => {
                  replyButton = element;
                }}
                onClick={() => setReplying(true)}
              >
                Reply
              </button>
            </Show>
            <button
              type="button"
              class={prButton}
              disabled={busy()}
              onClick={() =>
                void run(() => prStore.toggleThreadResolved(thread().nodeId))
              }
            >
              {thread().isResolved
                ? "Unresolve conversation"
                : "Resolve conversation"}
            </button>
          </div>
        )}
      </Show>
    </section>
  );
};
