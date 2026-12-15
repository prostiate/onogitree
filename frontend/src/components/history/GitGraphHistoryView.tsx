import { createVirtualizer } from "@tanstack/solid-virtual";
import { createMemo, For, Show, type Component } from "solid-js";
import type { MultiRepoCommit } from "../../types/git";
import {
  computeGitGraphLayout,
  type GraphRowLayout,
} from "../../utils/gitGraphLayout";
import { RefBadgePills } from "../common/RefBadgePills";

const ROW_HEIGHT = 34;
const LANE_WIDTH = 16;
const GRAPH_PAD_X = 12;

interface GitGraphHistoryViewProps {
  commits: readonly MultiRepoCommit[];
  repoName: string;
  isSelected: (commit: MultiRepoCommit) => boolean;
  compareBaseHash?: string | null;
  compareTargetHash?: string | null;
  onSelect: (
    commit: MultiRepoCommit,
    trigger: HTMLButtonElement,
    event: MouseEvent,
  ) => void;
  onContextMenu: (commit: MultiRepoCommit, event: MouseEvent) => void;
}

function laneX(lane: number): number {
  return GRAPH_PAD_X + lane * LANE_WIDTH;
}

const GraphCell: Component<{ row: GraphRowLayout; width: number }> = (
  props,
) => {
  const cy = ROW_HEIGHT / 2;
  const cx = () => laneX(props.row.lane);

  return (
    <svg
      width={props.width}
      height={ROW_HEIGHT}
      class="shrink-0 overflow-visible"
      aria-hidden="true"
    >
      {/* Pass-through vertical rails */}
      <For each={props.row.passThroughLanes}>
        {(pt) => (
          <line
            x1={laneX(pt.lane)}
            y1={0}
            x2={laneX(pt.lane)}
            y2={ROW_HEIGHT}
            stroke={pt.color}
            stroke-width="2"
            stroke-opacity="0.72"
          />
        )}
      </For>

      {/* Own vertical segments */}
      <Show when={props.row.hasTopLine}>
        <line
          x1={cx()}
          y1={0}
          x2={cx()}
          y2={cy}
          stroke={props.row.color}
          stroke-width="2"
        />
      </Show>
      <Show when={props.row.hasBottomLine}>
        <line
          x1={cx()}
          y1={cy}
          x2={cx()}
          y2={ROW_HEIGHT}
          stroke={props.row.color}
          stroke-width="2"
        />
      </Show>

      {/* Incoming converging curves (top -> node) */}
      <For each={props.row.incomingCurves}>
        {(edge) => {
          const x1 = laneX(edge.fromLane);
          const x2 = laneX(edge.toLane);
          const d = `M ${x1} 0 C ${x1} ${cy * 0.8}, ${x2} ${cy * 0.2}, ${x2} ${cy}`;
          return (
            <path
              d={d}
              fill="none"
              stroke={edge.color}
              stroke-width="2"
              stroke-linecap="round"
            />
          );
        }}
      </For>

      {/* Outgoing branch/merge curves (node -> bottom) */}
      <For each={props.row.outgoingCurves}>
        {(edge) => {
          const x1 = laneX(edge.fromLane);
          const x2 = laneX(edge.toLane);
          const d = `M ${x1} ${cy} C ${x1} ${cy + (ROW_HEIGHT - cy) * 0.75}, ${x2} ${cy + (ROW_HEIGHT - cy) * 0.25}, ${x2} ${ROW_HEIGHT}`;
          return (
            <path
              d={d}
              fill="none"
              stroke={edge.color}
              stroke-width="2"
              stroke-linecap="round"
            />
          );
        }}
      </For>

      {/* Commit node dot */}
      <Show when={props.row.isHead}>
        <circle
          cx={cx()}
          cy={cy}
          r={7.5}
          fill={props.row.color}
          fill-opacity="0.22"
        />
      </Show>
      <Show
        when={props.row.isMerge}
        fallback={
          <circle
            cx={cx()}
            cy={cy}
            r={props.row.isHead ? 4.8 : 4}
            fill={props.row.color}
            stroke="var(--bg-canvas, #111)"
            stroke-width="1.5"
          />
        }
      >
        <circle
          cx={cx()}
          cy={cy}
          r={5}
          fill="var(--bg-canvas, #111)"
          stroke={props.row.color}
          stroke-width="2.2"
        />
      </Show>
    </svg>
  );
};

export const GitGraphHistoryView: Component<GitGraphHistoryViewProps> = (
  props,
) => {
  let scrollRef: HTMLDivElement | undefined;
  const layout = createMemo(() => computeGitGraphLayout(props.commits));
  const graphWidth = createMemo(
    () => Math.max(2, Math.min(layout().maxLanes, 14)) * LANE_WIDTH + GRAPH_PAD_X * 2,
  );

  const virtualizer = createVirtualizer({
    get count() {
      return layout().rows.length;
    },
    getScrollElement: () => scrollRef ?? null,
    estimateSize: () => ROW_HEIGHT,
    overscan: 16,
  });

  return (
    <div class="flex min-h-0 flex-1 flex-col overflow-hidden bg-theme-canvas">
      <div class="flex shrink-0 items-center justify-between gap-2 border-b border-theme-border bg-theme-surface/70 px-3 py-1 text-[11px] text-theme-muted">
        <span>
          Graph for{" "}
          <strong class="font-mono text-theme-text">{props.repoName}</strong> (
          {layout().rows.length} commits)
        </span>
        <span>
          Click to inspect ·{" "}
          <kbd class="rounded border border-theme-border bg-theme-elevated px-1 py-0.5 font-mono text-[10px]">
            Ctrl/Cmd + Click
          </kbd>{" "}
          a 2nd commit to compare · Right-click for Git actions
        </span>
      </div>

      <div ref={scrollRef} class="min-h-0 flex-1 overflow-auto">
        <div
          style={{
            height: `${virtualizer.getTotalSize()}px`,
            position: "relative",
            width: "100%",
          }}
        >
          <For each={virtualizer.getVirtualItems()}>
            {(vRow) => {
              const row = () => layout().rows[vRow.index];
              return (
                <Show when={row()}>
                  {(r) => {
                    const commit = () => r().commit;
                    const isBase = () =>
                      props.compareBaseHash === commit().hash;
                    const isTarget = () =>
                      props.compareTargetHash === commit().hash;
                    const active = () => props.isSelected(commit());
                    return (
                      <button
                        type="button"
                        onClick={(e) =>
                          props.onSelect(commit(), e.currentTarget, e)
                        }
                        onContextMenu={(e) => {
                          e.preventDefault();
                          props.onContextMenu(commit(), e);
                        }}
                        style={{
                          position: "absolute",
                          top: 0,
                          left: 0,
                          width: "100%",
                          height: `${ROW_HEIGHT}px`,
                          transform: `translateY(${vRow.start}px)`,
                        }}
                        class={`flex cursor-pointer items-center gap-2 border-b border-theme-border/30 pr-3 text-left text-xs transition-colors ${
                          isBase() || isTarget()
                            ? "bg-theme-modified-bg/40"
                            : active()
                              ? "bg-theme-accent-soft"
                              : "hover:bg-theme-hover/50"
                        }`}
                      >
                        <GraphCell row={r()} width={graphWidth()} />

                        <div class="flex min-w-0 flex-1 items-center gap-1.5">
                          <Show when={isBase()}>
                            <span class="shrink-0 rounded bg-theme-modified-bg px-1 py-0.5 font-mono text-[9.5px] font-bold text-theme-modified">
                              BASE
                            </span>
                          </Show>
                          <Show when={isTarget()}>
                            <span class="shrink-0 rounded bg-theme-added-bg px-1 py-0.5 font-mono text-[9.5px] font-bold text-theme-added">
                              TARGET
                            </span>
                          </Show>
                          <Show when={commit().refs}>
                            <div class="flex shrink-0 items-center gap-1">
                              <RefBadgePills refs={commit().refs} />
                            </div>
                          </Show>
                          <span
                            class="truncate font-medium text-theme-text"
                            title={commit().subject}
                          >
                            {commit().subject || "(No commit message)"}
                          </span>
                        </div>

                        <div class="flex shrink-0 items-center gap-3 text-[11px] text-theme-muted">
                          <span class="max-w-[130px] truncate">
                            {commit().authorName}
                          </span>
                          <span class="w-[82px] text-right tabular-nums">
                            {commit().relativeDate}
                          </span>
                          <code
                            class="w-[58px] text-right font-mono text-[10.5px] text-theme-accent"
                            title={commit().hash}
                          >
                            {commit().shortHash}
                          </code>
                        </div>
                      </button>
                    );
                  }}
                </Show>
              );
            }}
          </For>
        </div>
      </div>
    </div>
  );
};
