import type { Component } from "solid-js";

interface RepoHistoryPillProps {
  path: string;
  name: string;
}

export const RepoHistoryPill: Component<RepoHistoryPillProps> = (props) => {
  const color = () => {
    let hash = 2166136261;
    for (const character of props.path) {
      hash = Math.imul(hash ^ (character.codePointAt(0) ?? 0), 16777619);
    }
    return `hsl(${(hash >>> 0) % 360} 55% 50%)`;
  };

  return (
    <span
      class="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full border border-theme-border px-2 text-meta text-theme-text"
      style={{
        "background-color": `color-mix(in srgb, ${color()} 12%, var(--theme-surface))`,
      }}
      title={props.path}
    >
      <span
        class="size-1.5 shrink-0 rounded-full"
        style={{ "background-color": color() }}
        aria-hidden="true"
      />
      <span class="truncate">{props.name}</span>
    </span>
  );
};
