import {
  createEffect,
  For,
  onCleanup,
  onMount,
  Show,
  type Component,
} from "solid-js";
import { createVirtualizer } from "@tanstack/solid-virtual";
import type { MultiRepoCommit } from "../../types/git";
import { HistoryCommitRow } from "./HistoryCommitRow";

export interface ScrollToCommitRequest {
  repoPath: string;
  hash: string;
  seq: number;
}

export interface HistoryListProps {
  isSelected: (commit: MultiRepoCommit) => boolean;
  onSelect: (commit: MultiRepoCommit, trigger: HTMLButtonElement) => void;
  onContextMenu?: (commit: MultiRepoCommit, event: MouseEvent) => void;
  scrollRequest?: ScrollToCommitRequest | null;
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
    estimateSize: () => 74,
    getItemKey: (index) => {
      const commit = props.commits[index];
      return JSON.stringify([commit?.repoPath, commit?.hash]);
    },
    overscan: 8,
  });

  onMount(() => {
    if (!viewport || typeof ResizeObserver === "undefined") return;
    let rafId = 0;
    let lastWidth = viewport.clientWidth;
    const observer = new ResizeObserver((entries) => {
      const nextWidth = entries[0]?.contentRect.width ?? 0;
      if (Math.abs(nextWidth - lastWidth) < 1) return;
      lastWidth = nextWidth;
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => virtualizer.measure());
    });
    observer.observe(viewport);
    onCleanup(() => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    });
  });

  createEffect(() => {
    // Re-measure when the commit list changes (filter/scope/refresh).
    const len = props.commits.length;
    const firstHash = props.commits[0]?.hash;
    void len;
    void firstHash;
    queueMicrotask(() => virtualizer.measure());
  });

  createEffect(() => {
    const req = props.scrollRequest;
    if (!req) return;
    const idx = props.commits.findIndex(
      (c) => c.repoPath === req.repoPath && c.hash === req.hash,
    );
    if (idx !== -1) {
      virtualizer.scrollToIndex(idx, { align: "center" });
    }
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
          {(item) => {
            let row!: HTMLDivElement;

            const measureConnected = () => {
              if (row?.isConnected) {
                virtualizer.measureElement(row);
              }
            };

            onMount(() => {
              measureConnected();
              requestAnimationFrame(measureConnected);
            });

            createEffect(() => {
              const c = props.commits[item.index];
              // Track commit identity & ref pills so reused index slots re-measure.
              void c?.hash;
              void c?.refs;
              void c?.sourceRef;
              queueMicrotask(measureConnected);
            });

            return (
              <div
                data-index={item.index}
                ref={row}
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
                      onContextMenu={props.onContextMenu}
                    />
                  )}
                </Show>
              </div>
            );
          }}
        </For>
      </div>
    </div>
  );
};
