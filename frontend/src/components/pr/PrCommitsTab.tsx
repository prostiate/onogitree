import { createSignal, For, Show, type Component } from "solid-js";
import {
  Check,
  Copy,
  ExternalLink,
  GitCommitHorizontal,
  User,
} from "../../icons";
import { BrowserOpenURL } from "../../../wailsjs/runtime/runtime";
import { workspaceStore } from "../../store/workspaceStore";
import type { PullRequestDetail } from "../../types/github";
import { prDate, prRelativeDate } from "./prControls";

export const PrCommitsTab: Component<{ pr: PullRequestDetail }> = (props) => {
  const [copiedOid, setCopiedOid] = createSignal<string | null>(null);
  const commits = () => props.pr.commits ?? [];

  const copySha = async (oid: string) => {
    try {
      await navigator.clipboard.writeText(oid);
      setCopiedOid(oid);
      setTimeout(() => {
        if (copiedOid() === oid) setCopiedOid(null);
      }, 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const openCommitDiff = (
    oid: string,
    shortOid: string,
    subject: string,
  ) => {
    const shortHash = shortOid || oid.slice(0, 7);
    workspaceStore.openTab({
      id: `commit-diff:${props.pr.repoPath}:${oid}`,
      kind: "commit-diff",
      title: `${shortHash} · ${props.pr.repo}`,
      repoPath: props.pr.repoPath,
      repoName: props.pr.repo,
      hash: oid,
      shortHash,
      subject,
    });
  };

  return (
    <div class="mx-auto w-full max-w-5xl p-4 select-text">
      <div class="mb-3 flex items-center justify-between">
        <h2 class="text-section font-semibold text-theme-text">
          Commits ({commits().length})
        </h2>
        <span class="text-meta text-theme-muted">
          Click a commit to inspect its local diff
        </span>
      </div>
      <Show
        when={commits().length > 0}
        fallback={
          <p class="rounded-lg border border-theme-border bg-theme-surface/60 p-4 text-meta text-theme-muted">
            No commits reported for this pull request.
          </p>
        }
      >
        <ol class="divide-y divide-theme-border overflow-hidden rounded-lg border border-theme-border bg-theme-surface/60">
          <For each={commits()}>
            {(commit) => (
              <li class="group flex items-center gap-3 px-3.5 py-2.5 transition-colors hover:bg-theme-hover/60">
                <GitCommitHorizontal
                  class="size-4 shrink-0 text-theme-accent"
                  aria-hidden="true"
                />
                <button
                  type="button"
                  onClick={() =>
                    openCommitDiff(
                      commit.oid,
                      commit.shortOid,
                      commit.messageHeadline,
                    )
                  }
                  class="min-w-0 flex-1 text-left cursor-pointer"
                  title="Inspect commit diff in a new tab"
                >
                  <p class="truncate text-row font-medium text-theme-text group-hover:text-theme-accent">
                    {commit.messageHeadline || "(no commit message)"}
                  </p>
                  <div class="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-meta text-theme-muted">
                    <Show when={commit.author}>
                      <span class="inline-flex items-center gap-1">
                        <User class="size-3" aria-hidden="true" />
                        {commit.author}
                      </span>
                    </Show>
                    <Show when={commit.committedDate}>
                      <time
                        dateTime={commit.committedDate}
                        title={prDate(commit.committedDate)}
                      >
                        {prRelativeDate(commit.committedDate)}
                      </time>
                    </Show>
                  </div>
                </button>
                <div class="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void copySha(commit.oid)}
                    title={`Copy full SHA (${commit.oid})`}
                    class="inline-flex items-center gap-1 rounded border border-theme-border bg-theme-elevated px-2 py-0.5 font-mono text-[11px] text-theme-text hover:bg-theme-hover cursor-pointer"
                  >
                    <span>{commit.shortOid || commit.oid.slice(0, 7)}</span>
                    <Show
                      when={copiedOid() === commit.oid}
                      fallback={<Copy class="size-3 text-theme-muted" />}
                    >
                      <Check class="size-3 text-theme-added" />
                    </Show>
                  </button>
                  <Show when={commit.url}>
                    <button
                      type="button"
                      onClick={() => BrowserOpenURL(commit.url)}
                      title="View commit on GitHub"
                      aria-label={`View commit ${commit.shortOid} on GitHub`}
                      class="rounded p-1 text-theme-muted hover:bg-theme-hover hover:text-theme-text cursor-pointer"
                    >
                      <ExternalLink class="size-3.5" aria-hidden="true" />
                    </button>
                  </Show>
                </div>
              </li>
            )}
          </For>
        </ol>
      </Show>
    </div>
  );
};
