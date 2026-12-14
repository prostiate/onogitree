import { Show, type Component } from "solid-js";
import type { MultiRepoCommit } from "../../types/git";
import { RefBadgePills } from "../common/RefBadgePills";
import { RepoHistoryPill } from "./RepoHistoryPill";

interface HistoryCommitRowProps {
  commit: MultiRepoCommit;
  selected: boolean;
  showRepo?: boolean;
  onSelect: (trigger: HTMLButtonElement) => void;
}

export const HistoryCommitRow: Component<HistoryCommitRowProps> = (props) => (
  <button
    type="button"
    aria-pressed={props.selected}
    onClick={(event) => props.onSelect(event.currentTarget)}
    class="grid w-full min-w-0 cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 border-b border-l border-theme-border px-3 py-2 text-left focus-visible:outline-offset-[-2px]"
    classList={{
      "bg-theme-accent-soft border-l-theme-accent": props.selected,
      "hover:bg-theme-hover border-l-transparent": !props.selected,
    }}
  >
    <span class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
      <Show when={props.showRepo}>
        <span class="min-w-0 max-w-[45%]">
          <RepoHistoryPill
            path={props.commit.repoPath}
            name={props.commit.repoName}
          />
        </span>
      </Show>
      <span
        class="min-w-0 max-w-full truncate text-row font-medium"
        title={props.commit.subject}
      >
        {props.commit.subject || "(No commit message)"}
      </span>
      <span
        class="min-w-0 max-w-full overflow-hidden"
        title={props.commit.refs}
      >
        <RefBadgePills refs={props.commit.refs} />
      </span>
    </span>
    <time
      class="self-center whitespace-nowrap text-meta text-theme-muted"
      dateTime={props.commit.date}
      title={props.commit.date}
    >
      {props.commit.relativeDate || props.commit.date}
    </time>
    <span class="flex min-w-0 items-baseline gap-2 text-meta text-theme-muted">
      <code class="shrink-0 text-meta" title={props.commit.hash}>
        {props.commit.shortHash}
      </code>
      <span class="truncate" title={props.commit.authorEmail}>
        {props.commit.authorName}
      </span>
    </span>
  </button>
);
