import { createMemo, Show, type Component } from "solid-js";
import { GitBranch } from "../../icons";
import type { MultiRepoCommit } from "../../types/git";
import { RefBadgePills } from "../common/RefBadgePills";
import { RepoHistoryPill } from "./RepoHistoryPill";

interface HistoryCommitRowProps {
  commit: MultiRepoCommit;
  selected: boolean;
  showRepo?: boolean;
  onSelect: (trigger: HTMLButtonElement) => void;
  onContextMenu?: (commit: MultiRepoCommit, event: MouseEvent) => void;
}

export const HistoryCommitRow: Component<HistoryCommitRowProps> = (props) => {
  const fallbackSourceRef = createMemo(() => {
    const source = props.commit.sourceRef?.trim();
    if (!source || source === "HEAD") return "";
    const existingRefs = (props.commit.refs ?? "")
      .split(",")
      .map((r) => r.trim().replace(/^(?:HEAD -> |tag: )/, ""))
      .filter(Boolean);
    if (existingRefs.includes(source)) return "";
    return source;
  });

  const hasRefs = () => Boolean(props.commit.refs?.trim() || fallbackSourceRef());

  return (
    <button
      type="button"
      data-commit-key={`${props.commit.repoPath}::${props.commit.hash}`}
      aria-pressed={props.selected}
      onClick={(event) => props.onSelect(event.currentTarget)}
      onContextMenu={(event) => {
        if (!props.onContextMenu) return;
        event.preventDefault();
        props.onContextMenu(props.commit, event);
      }}
      class="grid w-full min-w-0 cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 border-b border-l border-theme-border px-3 py-2 text-left focus-visible:outline-offset-[-2px]"
      classList={{
        "bg-theme-accent-soft border-l-theme-accent": props.selected,
        "hover:bg-theme-hover border-l-transparent": !props.selected,
      }}
    >
      {/* Row 1: Repo pill + single-line truncated subject (never wraps subject onto an orphan line) */}
      <span class="flex min-w-0 items-center gap-2">
        <Show when={props.showRepo}>
          <span class="max-w-[40%] shrink-0">
            <RepoHistoryPill
              path={props.commit.repoPath}
              name={props.commit.repoName}
            />
          </span>
        </Show>
        <span
          class="min-w-0 flex-1 truncate text-row font-medium text-theme-text"
          title={props.commit.subject}
        >
          {props.commit.subject || "(No commit message)"}
        </span>
      </span>

      <time
        class="self-center whitespace-nowrap text-meta text-theme-muted"
        dateTime={props.commit.date}
        title={props.commit.date}
      >
        {props.commit.relativeDate || props.commit.date}
      </time>

      {/* Optional Row 2: Ref pills / branch badges */}
      <Show when={hasRefs()}>
        <span
          class="col-span-2 flex min-w-0 flex-wrap items-center gap-1.5"
          title={props.commit.refs}
        >
          <Show when={props.commit.refs?.trim()}>
            <RefBadgePills refs={props.commit.refs} />
          </Show>
          <Show when={fallbackSourceRef()}>
            {(branch) => (
              <span
                class="inline-flex max-w-44 items-center gap-1 rounded-full border border-theme-border bg-theme-surface px-2 py-0.5 font-mono text-[10px] font-medium text-theme-muted"
                title={`Branch: ${branch()}`}
              >
                <GitBranch class="h-3 w-3 shrink-0" aria-hidden="true" />
                <span class="truncate">{branch()}</span>
              </span>
            )}
          </Show>
        </span>
      </Show>

      {/* Bottom metadata row: short hash & author */}
      <span class="col-span-2 flex min-w-0 items-baseline gap-2 text-meta text-theme-muted">
        <code class="shrink-0 text-meta" title={props.commit.hash}>
          {props.commit.shortHash}
        </code>
        <span class="truncate" title={props.commit.authorEmail}>
          {props.commit.authorName}
        </span>
      </span>
    </button>
  );
};
