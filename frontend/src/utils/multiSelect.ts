/**
 * Updates a selection set using standard desktop multi-select semantics:
 * - Click / Ctrl+Click: toggles `targetId`.
 * - Shift+Click: applies `targetId`'s new state across the contiguous range
 *   between `anchorId` and `targetId` within `visibleIds`.
 */
export function toggleRangeSelection(
  selected: ReadonlySet<string>,
  visibleIds: readonly string[],
  targetId: string,
  anchorId: string | null,
  shiftKey: boolean,
): Set<string> {
  const next = new Set(selected);
  const shouldSelect = !selected.has(targetId);

  if (shiftKey && anchorId) {
    const anchorIdx = visibleIds.indexOf(anchorId);
    const targetIdx = visibleIds.indexOf(targetId);
    if (anchorIdx !== -1 && targetIdx !== -1) {
      const start = Math.min(anchorIdx, targetIdx);
      const end = Math.max(anchorIdx, targetIdx);
      for (let i = start; i <= end; i++) {
        if (shouldSelect) {
          next.add(visibleIds[i]);
        } else {
          next.delete(visibleIds[i]);
        }
      }
      return next;
    }
  }

  if (shouldSelect) {
    next.add(targetId);
  } else {
    next.delete(targetId);
  }
  return next;
}
