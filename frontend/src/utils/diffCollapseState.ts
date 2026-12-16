import { getLargeDiffGuard } from "./largeDiffGuard";

export interface DiffSectionSummary {
  id: string;
  filePath: string;
  lines: readonly unknown[];
}

export interface ComputeCollapsedArgs {
  nextSections: readonly DiffSectionSummary[];
  prevSections: readonly DiffSectionSummary[];
  prevCollapsedIds: ReadonlySet<string>;
  isSameTarget: boolean;
}

export function computeNextCollapsedFileIds({
  nextSections,
  prevSections,
  prevCollapsedIds,
  isSameTarget,
}: ComputeCollapsedArgs): Set<string> {
  const totalLines = nextSections.reduce((sum, s) => sum + s.lines.length, 0);
  const autoCollapse =
    nextSections.length > 6 || (nextSections.length > 2 && totalLines > 500);

  const defaultCollapsedIds = new Set<string>(
    autoCollapse ? nextSections.slice(2).map((s) => s.id) : [],
  );
  if (nextSections.length > 1) {
    for (const section of nextSections) {
      if (getLargeDiffGuard(section.filePath, section.lines.length).isGuarded) {
        defaultCollapsedIds.add(section.id);
      }
    }
  }

  if (!isSameTarget || prevSections.length === 0) {
    return defaultCollapsedIds;
  }

  const prevStateByPath = new Map<string, boolean>();
  for (const prev of prevSections) {
    prevStateByPath.set(prev.filePath, prevCollapsedIds.has(prev.id));
  }

  const nextCollapsed = new Set<string>();
  for (const section of nextSections) {
    const prevWasCollapsed = prevStateByPath.get(section.filePath);
    if (prevWasCollapsed !== undefined) {
      if (prevWasCollapsed) nextCollapsed.add(section.id);
      continue;
    }
    // Newly appeared file on refresh: keep collapsed by default when multi-file diff or guarded.
    if (
      defaultCollapsedIds.has(section.id) ||
      (autoCollapse && nextSections.length > 1)
    ) {
      nextCollapsed.add(section.id);
    }
  }
  return nextCollapsed;
}
