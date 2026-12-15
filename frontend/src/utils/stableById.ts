/**
 * Merges a freshly polled list into the previous one, reusing previous object
 * references for ids that are already known. Returns `prev` itself when the
 * ids and their order did not change, so signal setters skip the update and
 * keyed `<For>` lists keep their DOM nodes.
 *
 * Assumes entries are immutable per id (e.g. append-only command logs).
 */
export function mergeStableById<T extends { id: string }>(
  prev: T[],
  next: T[],
): T[] {
  const sameIds =
    prev.length === next.length &&
    next.every((item, i) => item.id === prev[i].id);
  if (sameIds) return prev;

  const known = new Map(prev.map((item) => [item.id, item]));
  return next.map((item) => known.get(item.id) ?? item);
}
