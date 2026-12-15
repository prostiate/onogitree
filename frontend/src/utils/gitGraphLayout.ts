import type { MultiRepoCommit } from "../types/git";

export const GRAPH_LANE_COLORS: readonly string[] = [
  "#38bdf8", // sky
  "#34d399", // emerald
  "#f472b6", // pink
  "#fbbf24", // amber
  "#a78bfa", // violet
  "#fb923c", // orange
  "#2dd4bf", // teal
  "#f87171", // rose
];

export interface GraphCurveEdge {
  fromLane: number;
  toLane: number;
  color: string;
}

export interface GraphRowLayout {
  commit: MultiRepoCommit;
  lane: number;
  color: string;
  isMerge: boolean;
  isHead: boolean;
  hasTopLine: boolean;
  hasBottomLine: boolean;
  passThroughLanes: { lane: number; color: string }[];
  incomingCurves: GraphCurveEdge[];
  outgoingCurves: GraphCurveEdge[];
}

export interface GitGraphLayout {
  rows: GraphRowLayout[];
  maxLanes: number;
}

export function laneColor(lane: number): string {
  return GRAPH_LANE_COLORS[lane % GRAPH_LANE_COLORS.length] ?? "#38bdf8";
}

function allocateLane(lanes: (string | null)[], targetHash: string): number {
  const free = lanes.indexOf(null);
  if (free !== -1) {
    lanes[free] = targetHash;
    return free;
  }
  lanes.push(targetHash);
  return lanes.length - 1;
}

function trimTrailingEmptyLanes(lanes: (string | null)[]): void {
  while (lanes.length > 0 && lanes[lanes.length - 1] === null) {
    lanes.pop();
  }
}

export function computeGitGraphLayout(
  commits: readonly MultiRepoCommit[],
): GitGraphLayout {
  const lanes: (string | null)[] = [];
  const rows: GraphRowLayout[] = [];
  let maxLanes = 1;

  for (const commit of commits) {
    const matchingLanes: number[] = [];
    for (let i = 0; i < lanes.length; i++) {
      if (lanes[i] === commit.hash) {
        matchingLanes.push(i);
      }
    }

    let lane: number;
    let hasTopLine = false;
    const incomingCurves: GraphCurveEdge[] = [];

    if (matchingLanes.length > 0) {
      lane = matchingLanes[0]!;
      hasTopLine = true;
      for (let m = 1; m < matchingLanes.length; m++) {
        const extraLane = matchingLanes[m]!;
        incomingCurves.push({
          fromLane: extraLane,
          toLane: lane,
          color: laneColor(extraLane),
        });
        lanes[extraLane] = null;
      }
    } else {
      lane = allocateLane(lanes, commit.hash);
    }

    const color = laneColor(lane);
    const parents = commit.parents ?? [];
    const outgoingCurves: GraphCurveEdge[] = [];
    let hasBottomLine = false;

    const passThroughLanes: { lane: number; color: string }[] = [];
    for (let i = 0; i < lanes.length; i++) {
      if (i !== lane && lanes[i] !== null) {
        passThroughLanes.push({ lane: i, color: laneColor(i) });
      }
    }

    if (parents.length === 0) {
      lanes[lane] = null;
    } else {
      const firstParent = parents[0]!;
      const existingFirst = lanes.findIndex(
        (h, idx) => idx < lane && h === firstParent,
      );
      if (existingFirst !== -1) {
        outgoingCurves.push({
          fromLane: lane,
          toLane: existingFirst,
          color,
        });
        lanes[lane] = null;
      } else {
        lanes[lane] = firstParent;
        hasBottomLine = true;
      }

      for (let p = 1; p < parents.length; p++) {
        const parentHash = parents[p]!;
        const existing = lanes.indexOf(parentHash);
        if (existing !== -1) {
          outgoingCurves.push({
            fromLane: lane,
            toLane: existing,
            color: laneColor(existing),
          });
        } else {
          const newLane = allocateLane(lanes, parentHash);
          outgoingCurves.push({
            fromLane: lane,
            toLane: newLane,
            color: laneColor(newLane),
          });
        }
      }
    }

    if (lanes.length > maxLanes) {
      maxLanes = lanes.length;
    }
    trimTrailingEmptyLanes(lanes);

    const refs = commit.refs ?? "";
    rows.push({
      commit,
      lane,
      color,
      isMerge: parents.length > 1,
      isHead: refs.includes("HEAD"),
      hasTopLine,
      hasBottomLine,
      passThroughLanes,
      incomingCurves,
      outgoingCurves,
    });
  }

  return { rows, maxLanes };
}
