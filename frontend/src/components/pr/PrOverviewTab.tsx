import {
  For,
  Show,
  Suspense,
  createSignal,
  lazy,
  type Component,
} from "solid-js";
import { prStore } from "../../store/prStore";
import type { PullRequestDetail } from "../../types/github";
import { PrOverviewSidebar } from "./PrOverviewSidebar";
import {
  prDate,
  prErrorText,
  prField,
  prPrimary,
  prRelativeDate,
} from "./prControls";

const MarkdownPreview = lazy(() => import("../explorer/MarkdownPreview"));

const reviewPill: Record<string, { label: string; color: string }> = {
  APPROVED: {
    label: "Approved",
    color: "bg-theme-added-bg text-theme-added",
  },
  CHANGES_REQUESTED: {
    label: "Changes requested",
    color: "bg-theme-deleted-bg text-theme-deleted",
  },
  COMMENTED: {
    label: "Reviewed",
    color: "bg-theme-elevated text-theme-muted",
  },
  DISMISSED: {
    label: "Dismissed",
    color: "bg-theme-elevated text-theme-muted",
  },
};

export const PrOverviewTab: Component<{ pr: PullRequestDetail }> = (props) => {
  const [body, setBody] = createSignal("");
  const [posting, setPosting] = createSignal(false);
  const [error, setError] = createSignal("");

  async function postComment() {
    if (posting() || !body().trim()) return;
    setPosting(true);
    setError("");
    try {
      await prStore.addGeneralComment(body().trim());
      setBody("");
    } catch (cause) {
      setError(prErrorText(cause));
    } finally {
      setPosting(false);
    }
  }

  return (
    <div class="pr-overview-container w-full">
      <div class="pr-overview-grid mx-auto w-full max-w-6xl content-start gap-x-6 gap-y-6 p-4 select-text">
        <div class="min-w-0 space-y-6">
          <section aria-label="Description">
            <h2 class="text-section font-semibold">Description</h2>
            <div class="mt-2 rounded-lg border border-theme-border bg-theme-surface/60 p-4">
              <Show
                when={props.pr.body?.trim()}
                fallback={
                  <p class="text-meta text-theme-muted">
                    No description provided.
                  </p>
                }
              >
                {(desc) => (
                  <Suspense
                    fallback={
                      <p class="whitespace-pre-wrap break-words text-row">
                        {desc()}
                      </p>
                    }
                  >
                    <MarkdownPreview content={desc()} inline />
                  </Suspense>
                )}
              </Show>
            </div>
          </section>

          <section aria-label="Conversation">
            <h2 class="text-section font-semibold">
              Conversation{" "}
              <Show when={props.pr.conversation.length > 0}>
                <span class="font-normal text-theme-muted">
                  ({props.pr.conversation.length})
                </span>
              </Show>
            </h2>
            <Show
              when={props.pr.conversation.length}
              fallback={
                <p class="mt-2 text-meta text-theme-muted">
                  No comments or submitted reviews yet.
                </p>
              }
            >
              <ol class="mt-2 space-y-3">
                <For each={props.pr.conversation}>
                  {(entry) => {
                    const pill = entry.reviewState
                      ? reviewPill[entry.reviewState]
                      : undefined;
                    return (
                      <li class="rounded-lg border border-theme-border bg-theme-surface/60 px-3.5 py-2.5">
                        <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-meta">
                          <strong class="font-semibold text-theme-text">
                            {entry.author || "Deleted user"}
                          </strong>
                          <Show
                            when={pill}
                            fallback={
                              <span class="text-theme-muted">commented</span>
                            }
                          >
                            {(badge) => (
                              <span
                                class={`rounded-full px-2 py-0.25 text-[11px] font-medium ${badge().color}`}
                              >
                                {badge().label}
                              </span>
                            )}
                          </Show>
                          <time
                            class="text-theme-muted"
                            dateTime={entry.createdAt}
                            title={prDate(entry.createdAt)}
                          >
                            {prRelativeDate(entry.createdAt)}
                          </time>
                        </div>
                        <Show when={entry.body}>
                          <div class="mt-2 border-t border-theme-border/60 pt-2">
                            <Suspense
                              fallback={
                                <p class="whitespace-pre-wrap break-words text-row">
                                  {entry.body}
                                </p>
                              }
                            >
                              <MarkdownPreview content={entry.body} inline />
                            </Suspense>
                          </div>
                        </Show>
                      </li>
                    );
                  }}
                </For>
              </ol>
            </Show>
            <form
              class="mt-4 space-y-2"
              onSubmit={(event) => {
                event.preventDefault();
                void postComment();
              }}
            >
              <label class="block text-meta font-semibold">
                General comment
                <textarea
                  class={`mt-1 ${prField}`}
                  rows={3}
                  placeholder="Leave a comment…"
                  value={body()}
                  disabled={posting()}
                  onInput={(event) => setBody(event.currentTarget.value)}
                />
              </label>
              <Show when={error()}>
                <p
                  role="alert"
                  class="break-words text-meta text-theme-deleted"
                >
                  {error()}
                </p>
              </Show>
              <button
                type="submit"
                class={prPrimary}
                disabled={posting() || !body().trim()}
              >
                {posting() ? "Posting…" : "Post comment"}
              </button>
            </form>
          </section>
        </div>

        <PrOverviewSidebar pr={props.pr} />
      </div>
    </div>
  );
};
