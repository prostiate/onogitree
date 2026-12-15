import { createEffect, For, Show, type Component } from "solid-js";
import { ChevronRight } from "../../icons";
import type { MultiRepoCommit } from "../../types/git";
import { HistoryCommitRow } from "./HistoryCommitRow";
import { RepoHistoryPill } from "./RepoHistoryPill";
import type { HistoryListProps } from "./UnifiedTimelineView";

interface GroupedHistoryViewProps extends HistoryListProps {
  groups: Readonly<Record<string, readonly MultiRepoCommit[]>>;
  collapsedRepos: ReadonlySet<string>;
  onToggleRepo: (repoPath: string) => void;
}

export const GroupedHistoryView: Component<GroupedHistoryViewProps> = (
  props,
) => {
  let containerRef: HTMLDivElement | undefined;

  createEffect(() => {
    const req = props.scrollRequest;
    if (!req) return;
    const key = `${req.repoPath}::${req.hash}`;
    requestAnimationFrame(() => {
      const target = containerRef?.querySelector<HTMLElement>(
        `[data-commit-key="${CSS.escape(key)}"]`,
      );
      target?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  });

  return (
    <div
      ref={containerRef}
      class="min-h-0 flex-1 overflow-auto"
      aria-label="History grouped by repository"
    >
      <For each={Object.keys(props.groups)}>
        {(path) => (
          <Show when={props.groups[path]?.[0]}>
            {(first) => {
              const isExpanded = () => !props.collapsedRepos.has(path);
              return (
                <div class="border-b border-theme-border">
                  <button
                    type="button"
                    aria-expanded={isExpanded()}
                    onClick={() => props.onToggleRepo(path)}
                    class="flex w-full cursor-pointer items-center gap-2 bg-theme-surface px-3 py-2 text-left hover:bg-theme-hover focus-visible:outline-offset-[-2px]"
                  >
                    <ChevronRight
                      size={14}
                      class={`shrink-0 text-theme-muted transition-transform ${
                        isExpanded() ? "rotate-90" : ""
                      }`}
                      aria-hidden="true"
                    />
                    <RepoHistoryPill path={path} name={first().repoName} />
                    <span class="ml-auto shrink-0 tabular-nums text-meta text-theme-muted">
                      {props.groups[path].length}{" "}
                      {props.groups[path].length === 1 ? "commit" : "commits"}
                    </span>
                  </button>
                  <Show when={isExpanded()}>
                    <For each={props.groups[path]}>
                      {(commit) => (
                        <HistoryCommitRow
                          commit={commit}
                          selected={props.isSelected(commit)}
                          onSelect={(trigger) =>
                            props.onSelect(commit, trigger)
                          }
                          onContextMenu={props.onContextMenu}
                        />
                      )}
                    </For>
                  </Show>
                </div>
              );
            }}
          </Show>
        )}
      </For>
    </div>
  );
};
