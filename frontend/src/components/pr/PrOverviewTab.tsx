import {
  For,
  Show,
  Suspense,
  createSignal,
  lazy,
  type Component,
} from "solid-js";
import { Check, CircleAlert, Clock3, Minus } from "../../icons";
import { prStore } from "../../store/prStore";
import type { PullRequestDetail } from "../../types/github";
import { prDate, prErrorText, prField, prPrimary } from "./prControls";

const MarkdownPreview = lazy(() => import("../explorer/MarkdownPreview"));

const reviewLabels: Record<string, string> = {
  APPROVED: "approved",
  CHANGES_REQUESTED: "requested changes",
  COMMENTED: "reviewed",
  DISMISSED: "had a review dismissed",
  REVIEW_REQUIRED: "Review required",
};

function checkPresentation(status: string) {
  switch (status) {
    case "SUCCESS":
      return { label: "Passed", icon: Check, color: "text-theme-added" };
    case "SKIPPED":
    case "NEUTRAL":
      return {
        label: status === "SKIPPED" ? "Skipped" : "Neutral",
        icon: Minus,
        color: "text-theme-muted",
      };
    case "EXPECTED":
    case "PENDING":
    case "QUEUED":
    case "IN_PROGRESS":
    case "REQUESTED":
    case "WAITING":
      return { label: "Pending", icon: Clock3, color: "text-theme-modified" };
    default:
      return {
        label: status ? status.toLowerCase().replaceAll("_", " ") : "Pending",
        icon: CircleAlert,
        color: status ? "text-theme-deleted" : "text-theme-muted",
      };
  }
}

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
          <h2 class="text-section font-semibold">Conversation</h2>
          <Show
            when={props.pr.conversation.length}
            fallback={
              <p class="mt-2 text-meta text-theme-muted">
                No comments or submitted reviews yet.
              </p>
            }
          >
            <ol class="mt-2 divide-y divide-theme-border border-y border-theme-border">
              <For each={props.pr.conversation}>
                {(entry) => (
                  <li class="py-2">
                    <div class="flex flex-wrap items-baseline gap-x-2 text-meta">
                      <strong class="font-semibold">
                        {entry.author || "Deleted user"}
                      </strong>
                      <span class="text-theme-muted">
                        {entry.reviewState
                          ? (reviewLabels[entry.reviewState] ?? "reviewed")
                          : "commented"}
                      </span>
                      <time class="text-theme-muted" dateTime={entry.createdAt}>
                        {prDate(entry.createdAt)}
                      </time>
                    </div>
                    <Show when={entry.body}>
                      <div class="mt-1.5">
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
                )}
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
                value={body()}
                disabled={posting()}
                onInput={(event) => setBody(event.currentTarget.value)}
              />
            </label>
            <Show when={error()}>
              <p role="alert" class="break-words text-meta text-theme-deleted">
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
      <aside aria-label="Review and checks" class="min-w-0 space-y-4">
        <section class="border-b border-theme-border pb-3">
          <h2 class="text-section font-semibold">Labels</h2>
          <Show
            when={props.pr.labels.length}
            fallback={<p class="mt-1 text-meta text-theme-muted">No labels.</p>}
          >
            <ul class="mt-1 flex flex-wrap gap-1.5">
              <For each={props.pr.labels}>
                {(label) => (
                  <li class="max-w-full break-words rounded-full bg-theme-elevated px-2 py-0.5 text-meta">
                    {label}
                  </li>
                )}
              </For>
            </ul>
          </Show>
        </section>
        <section class="border-b border-theme-border pb-3">
          <h2 class="text-section font-semibold">Reviewers</h2>
          <Show when={props.pr.reviewDecision}>
            <p class="mt-1 text-meta text-theme-muted">
              {reviewLabels[props.pr.reviewDecision] ??
                props.pr.reviewDecision.replaceAll("_", " ").toLowerCase()}
            </p>
          </Show>
          <Show
            when={props.pr.reviewers.length}
            fallback={
              <p class="mt-1 text-meta text-theme-muted">No reviewers.</p>
            }
          >
            <ul class="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-row">
              <For each={props.pr.reviewers}>
                {(name) => <li class="max-w-full break-words">{name}</li>}
              </For>
            </ul>
          </Show>
        </section>
        <section>
          <h2 class="text-section font-semibold">Checks</h2>
          <Show
            when={props.pr.checks.length}
            fallback={
              <p class="mt-1 text-meta text-theme-muted">No checks reported.</p>
            }
          >
            <ul class="mt-1 divide-y divide-theme-border">
              <For each={props.pr.checks}>
                {(check) => {
                  const state = checkPresentation(
                    check.conclusion || check.status,
                  );
                  return (
                    <li class="flex items-start gap-2 py-1.5 text-meta">
                      <state.icon
                        class={`mt-0.5 size-3.5 shrink-0 ${state.color}`}
                        aria-hidden="true"
                      />
                      <span class="min-w-0 flex-1 break-words">
                        {check.name}
                      </span>
                      <span class={`shrink-0 capitalize ${state.color}`}>
                        {state.label}
                      </span>
                    </li>
                  );
                }}
              </For>
            </ul>
          </Show>
        </section>
      </aside>
      </div>
    </div>
  );
};
