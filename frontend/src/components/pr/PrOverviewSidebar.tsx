import { createMemo, For, Show, type Component } from "solid-js";
import {
  Check,
  CircleAlert,
  Clock3,
  ExternalLink,
  GitMerge,
  MessageSquare,
  Minus,
} from "../../icons";
import { BrowserOpenURL } from "../../../wailsjs/runtime/runtime";
import type { PullRequestDetail } from "../../types/github";
import { prDate, prLabelColorHex, prRelativeDate } from "./prControls";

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

function reviewerPresentation(state: string) {
  switch (state) {
    case "APPROVED":
      return { label: "Approved", icon: Check, color: "text-theme-added" };
    case "CHANGES_REQUESTED":
      return {
        label: "Changes requested",
        icon: CircleAlert,
        color: "text-theme-deleted",
      };
    case "PENDING":
      return { label: "Pending", icon: Clock3, color: "text-theme-modified" };
    default:
      return {
        label: "Commented",
        icon: MessageSquare,
        color: "text-theme-muted",
      };
  }
}

export const PrOverviewSidebar: Component<{ pr: PullRequestDetail }> = (
  props,
) => {
  const reviewers = createMemo(() => {
    if (props.pr.reviewerStatuses?.length) return props.pr.reviewerStatuses;
    return props.pr.reviewers.map((login) => ({ login, state: "PENDING" }));
  });

  const labels = createMemo(() => {
    if (props.pr.labelItems?.length) return props.pr.labelItems;
    return props.pr.labels.map((name) => ({ name, color: "" }));
  });

  const readiness = createMemo(() => {
    const pr = props.pr;
    if (pr.state === "MERGED") {
      return {
        tone: "bg-theme-accent-soft text-theme-accent border-theme-accent/30",
        title: `Merged into ${pr.baseRefName}`,
        subtitle: pr.mergedAt ? prRelativeDate(pr.mergedAt) : "",
        tooltip: pr.mergedAt ? prDate(pr.mergedAt) : "",
      };
    }
    if (pr.state === "CLOSED") {
      return {
        tone: "bg-theme-deleted-bg text-theme-deleted border-theme-deleted/30",
        title: "Closed without merging",
        subtitle: "",
        tooltip: "",
      };
    }
    if (pr.isDraft) {
      return {
        tone: "bg-theme-elevated text-theme-muted border-theme-border",
        title: "Draft pull request",
        subtitle: "Not ready for merge",
        tooltip: "",
      };
    }
    if (pr.mergeable === "CONFLICTING") {
      return {
        tone: "bg-theme-deleted-bg text-theme-deleted border-theme-deleted/30",
        title: "Has merge conflicts",
        subtitle: `Resolve conflicts with ${pr.baseRefName}`,
        tooltip: "",
      };
    }
    const approvals = reviewers().filter((r) => r.state === "APPROVED").length;
    const totalChecks = pr.checks.length;
    const passedChecks = pr.checks.filter((c) => {
      const s = c.conclusion || c.status;
      return s === "SUCCESS" || s === "SKIPPED" || s === "NEUTRAL";
    }).length;
    const parts: string[] = [];
    if (approvals > 0)
      parts.push(`${approvals} ${approvals === 1 ? "approval" : "approvals"}`);
    if (totalChecks > 0) parts.push(`${passedChecks}/${totalChecks} checks`);
    return {
      tone:
        pr.reviewDecision === "CHANGES_REQUESTED"
          ? "bg-theme-deleted-bg text-theme-deleted border-theme-deleted/30"
          : "bg-theme-added-bg text-theme-added border-theme-added/30",
      title:
        pr.reviewDecision === "CHANGES_REQUESTED"
          ? "Changes requested"
          : pr.mergeable === "MERGEABLE"
            ? "Ready to merge"
            : "Open pull request",
      subtitle: parts.join(" · "),
      tooltip: "",
    };
  });

  return (
    <aside aria-label="Review and checks" class="min-w-0 space-y-4">
      <div
        class={`rounded-lg border px-3 py-2 text-meta ${readiness().tone}`}
        title={readiness().tooltip || undefined}
      >
        <div class="flex items-center gap-1.5 font-semibold">
          <GitMerge class="size-3.5 shrink-0" aria-hidden="true" />
          <span class="truncate">{readiness().title}</span>
        </div>
        <Show when={readiness().subtitle}>
          <p class="mt-0.5 text-[11px] opacity-85">{readiness().subtitle}</p>
        </Show>
      </div>

      <section class="border-b border-theme-border pb-3">
        <h2 class="text-section font-semibold">Reviewers</h2>
        <Show
          when={reviewers().length}
          fallback={
            <p class="mt-1 text-meta text-theme-muted">No reviewers.</p>
          }
        >
          <ul class="mt-1.5 space-y-1.5 text-row">
            <For each={reviewers()}>
              {(r) => {
                const info = reviewerPresentation(r.state);
                return (
                  <li class="flex items-center justify-between gap-2 text-meta">
                    <span class="min-w-0 truncate font-medium text-theme-text">
                      {r.login}
                    </span>
                    <span
                      class={`inline-flex shrink-0 items-center gap-1 text-[11px] ${info.color}`}
                      title={info.label}
                    >
                      <info.icon class="size-3.5" aria-hidden="true" />
                      <span>{info.label}</span>
                    </span>
                  </li>
                );
              }}
            </For>
          </ul>
        </Show>
      </section>

      <Show when={props.pr.assignees?.length}>
        <section class="border-b border-theme-border pb-3">
          <h2 class="text-section font-semibold">Assignees</h2>
          <ul class="mt-1 flex flex-wrap gap-1.5 text-meta">
            <For each={props.pr.assignees}>
              {(login) => (
                <li class="rounded-full bg-theme-elevated px-2 py-0.5 text-theme-text">
                  {login}
                </li>
              )}
            </For>
          </ul>
        </section>
      </Show>

      <section class="border-b border-theme-border pb-3">
        <h2 class="text-section font-semibold">Labels</h2>
        <Show
          when={labels().length}
          fallback={<p class="mt-1 text-meta text-theme-muted">No labels.</p>}
        >
          <ul class="mt-1.5 flex flex-wrap gap-1.5">
            <For each={labels()}>
              {(label) => {
                const hex = prLabelColorHex(label.color);
                return (
                  <li
                    class="inline-flex max-w-full items-center gap-1.5 break-words rounded-full border border-theme-border bg-theme-elevated px-2 py-0.5 text-meta text-theme-text"
                    style={
                      hex
                        ? {
                            "border-color": `${hex}66`,
                            "background-color": `${hex}20`,
                          }
                        : undefined
                    }
                  >
                    <Show when={hex}>
                      {(c) => (
                        <span
                          class="size-2 shrink-0 rounded-full"
                          style={{ "background-color": c() }}
                          aria-hidden="true"
                        />
                      )}
                    </Show>
                    <span class="truncate">{label.name}</span>
                  </li>
                );
              }}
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
                  <li class="py-1.5 text-meta">
                    <Show
                      when={check.detailsUrl}
                      fallback={
                        <div class="flex items-start gap-2">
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
                        </div>
                      }
                    >
                      {(url) => (
                        <button
                          type="button"
                          onClick={() => BrowserOpenURL(url())}
                          title={`Open ${check.name} details on GitHub`}
                          class="group flex w-full items-start gap-2 rounded px-1 py-0.5 text-left hover:bg-theme-hover cursor-pointer"
                        >
                          <state.icon
                            class={`mt-0.5 size-3.5 shrink-0 ${state.color}`}
                            aria-hidden="true"
                          />
                          <span class="min-w-0 flex-1 break-words group-hover:text-theme-accent">
                            {check.name}
                          </span>
                          <span class={`shrink-0 capitalize ${state.color}`}>
                            {state.label}
                          </span>
                          <ExternalLink
                            class="mt-0.5 size-3 shrink-0 opacity-0 text-theme-muted group-hover:opacity-100"
                            aria-hidden="true"
                          />
                        </button>
                      )}
                    </Show>
                  </li>
                );
              }}
            </For>
          </ul>
        </Show>
      </section>
    </aside>
  );
};
