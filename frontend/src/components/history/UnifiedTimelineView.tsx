import { For, Show, type Component } from "solid-js";
import { createVirtualizer } from "@tanstack/solid-virtual";
import type { MultiRepoCommit } from "../../types/git";
import { HistoryCommitRow } from "./HistoryCommitRow";

export interface HistoryListProps {
  isSelected: (commit: MultiRepoCommit) => boolean;
  onSelect: (commit: MultiRepoCommit, trigger: HTMLButtonElement) => void;
}

interface UnifiedTimelineViewProps extends HistoryListProps {
  commits: readonly MultiRepoCommit[];
}

export const UnifiedTimelineView: Component<UnifiedTimelineViewProps> = (
  props,
) => {
  let viewport: HTMLDivElement | undefined;
  const virtualizer = createVirtualizer<HTMLDivElement, HTMLDivElement>({
    get count() {
      return props.commits.length;
    },
    getScrollElement: () => viewport ?? null,
    estimateSize: () => 60,
    getItemKey: (index) => {
      const commit = props.commits[index];
      return JSON.stringify([commit?.repoPath, commit?.hash]);
    },
    overscan: 8,
  });

  return (
    <div
      ref={viewport}
      class="min-h-0 flex-1 overflow-auto"
      aria-label="Unified commit timeline"
    >
      <div
        class="relative w-full"
        style={{ height: `${virtualizer.getTotalSize()}px` }}
      >
        <For each={virtualizer.getVirtualItems()}>
          {(item) => (
            <div
              data-index={item.index}
              ref={(element) => virtualizer.measureElement(element)}
              class="absolute left-0 top-0 w-full"
              style={{ transform: `translateY(${item.start}px)` }}
            >
              <Show when={props.commits[item.index]}>
                {(commit) => (
                  <HistoryCommitRow
                    commit={commit()}
                    showRepo
                    selected={props.isSelected(commit())}
                    onSelect={(trigger) => props.onSelect(commit(), trigger)}
                  />
                )}
              </Show>
            </div>
          )}
        </For>
      </div>
    </div>
  );
};
