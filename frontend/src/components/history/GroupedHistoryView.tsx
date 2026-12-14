import { For, Show, type Component } from "solid-js";
import { ChevronRight } from "lucide-solid";
import type { MultiRepoCommit } from "../../types/git";
import { HistoryCommitRow } from "./HistoryCommitRow";
import { RepoHistoryPill } from "./RepoHistoryPill";
import type { HistoryListProps } from "./UnifiedTimelineView";

interface GroupedHistoryViewProps extends HistoryListProps {
  groups: Readonly<Record<string, readonly MultiRepoCommit[]>>;
}

export const GroupedHistoryView: Component<GroupedHistoryViewProps> = (
  props,
) => (
  <div
    class="min-h-0 flex-1 overflow-auto"
    aria-label="History grouped by repository"
  >
    <For each={Object.keys(props.groups)}>
      {(path) => (
        <Show when={props.groups[path]?.[0]}>
          {(first) => (
            <details open class="group border-b border-theme-border">
              <summary class="flex cursor-pointer list-none items-center gap-2 bg-theme-surface px-3 py-2 hover:bg-theme-hover focus-visible:outline-offset-[-2px] [&::-webkit-details-marker]:hidden">
                <ChevronRight
                  size={14}
                  class="shrink-0 text-theme-muted group-open:rotate-90"
                  aria-hidden="true"
                />
                <RepoHistoryPill path={path} name={first().repoName} />
                <span class="ml-auto shrink-0 tabular-nums text-meta text-theme-muted">
                  {props.groups[path].length}{" "}
                  {props.groups[path].length === 1 ? "commit" : "commits"}
                </span>
              </summary>
              <For each={props.groups[path]}>
                {(commit) => (
                  <HistoryCommitRow
                    commit={commit}
                    selected={props.isSelected(commit)}
                    onSelect={(trigger) => props.onSelect(commit, trigger)}
                  />
                )}
              </For>
            </details>
          )}
        </Show>
      )}
    </For>
  </div>
);
