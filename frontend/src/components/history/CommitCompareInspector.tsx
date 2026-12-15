import {
  Component,
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  onMount,
  Show,
} from "solid-js";
import { ArrowLeftRight, Loader2, X } from "../../icons";
import { RepoActionsBridge } from "../../services/repoActionsBridge";
import type { CommitFileChange, MultiRepoCommit } from "../../types/git";
import { parseUnifiedDiff } from "../../utils/unifiedDiff";

interface CommitCompareInspectorProps {
  base: MultiRepoCommit;
  target: MultiRepoCommit;
  onSwap: () => void;
  onClose: () => void;
}

export const CommitCompareInspector: Component<CommitCompareInspectorProps> = (
  props,
) => {
  const [diffText, setDiffText] = createSignal("");
  const [files, setFiles] = createSignal<CommitFileChange[]>([]);
  const [selectedFile, setSelectedFile] = createSignal<string>("__ALL__");
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);

  onMount(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) {
        return;
      }
      e.preventDefault();
      props.onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    onCleanup(() => window.removeEventListener("keydown", handleKeyDown));
  });

  createEffect(() => {
    const repoPath = props.base.repoPath;
    const baseHash = props.base.hash;
    const targetHash = props.target.hash;
    setLoading(true);
    setError(null);
    setSelectedFile("__ALL__");

    void Promise.all([
      RepoActionsBridge.compareCommitsDiff(repoPath, baseHash, targetHash),
      RepoActionsBridge.compareCommitsFiles(repoPath, baseHash, targetHash),
    ])
      .then(([diff, changedFiles]) => {
        setDiffText(diff);
        setFiles(changedFiles);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => setLoading(false));
  });

  const sections = createMemo(() => {
    const all = parseUnifiedDiff(diffText());
    const sel = selectedFile();
    if (sel === "__ALL__") return all;
    return all.filter((s) => s.filePath === sel);
  });

  return (
    <section
      aria-label="Commit Comparison Inspector"
      class="flex h-[46%] shrink-0 min-h-0 flex-col border-t-2 border-theme-accent/60 bg-theme-surface text-xs"
    >
      <div class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-theme-border bg-theme-elevated px-3 py-2">
        <div class="flex min-w-0 items-center gap-2">
          <span class="font-semibold text-theme-text">Compare Commits</span>
          <code
            class="rounded bg-theme-surface px-1.5 py-0.5 font-mono text-[11px] text-theme-modified"
            title={`${props.base.hash} — ${props.base.subject}`}
          >
            {props.base.shortHash}
          </code>
          <span class="text-theme-muted">..</span>
          <code
            class="rounded bg-theme-surface px-1.5 py-0.5 font-mono text-[11px] text-theme-added"
            title={`${props.target.hash} — ${props.target.subject}`}
          >
            {props.target.shortHash}
          </code>
          <span class="text-theme-muted">
            ({files().length} file{files().length === 1 ? "" : "s"})
          </span>
        </div>

        <div class="flex items-center gap-1.5">
          <select
            aria-label="Filter compared files"
            value={selectedFile()}
            onChange={(e) => setSelectedFile(e.currentTarget.value)}
            class="max-w-[240px] rounded border border-theme-border bg-theme-canvas px-2 py-1 font-mono text-[11px] text-theme-text focus:border-theme-accent focus:outline-none"
          >
            <option value="__ALL__">All changed files ({files().length})</option>
            <For each={files()}>
              {(f) => (
                <option value={f.path}>
                  {f.path} (+{f.additions} -{f.deletions})
                </option>
              )}
            </For>
          </select>
          <button
            type="button"
            onClick={props.onSwap}
            title="Swap base and target commits"
            class="flex cursor-pointer items-center gap-1 rounded border border-theme-border bg-theme-surface px-2 py-1 text-[11px] text-theme-text hover:bg-theme-hover"
          >
            <ArrowLeftRight size={12} />
            <span>Swap</span>
          </button>
          <button
            type="button"
            onClick={props.onClose}
            title="Close Compare Inspector (Esc)"
            aria-label="Close Compare Inspector"
            class="cursor-pointer rounded p-1 text-theme-muted hover:bg-theme-hover hover:text-theme-text"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      <div class="min-h-0 flex-1 overflow-auto bg-theme-canvas font-mono text-[11.5px]">
        <Show when={loading()}>
          <div class="flex items-center justify-center gap-2 p-8 text-theme-muted">
            <Loader2 size={15} class="animate-spin text-theme-accent" />
            <span>Comparing commits...</span>
          </div>
        </Show>
        <Show when={!loading() && error()}>
          {(err) => (
            <div class="m-4 rounded border border-theme-deleted/40 bg-theme-deleted-bg p-3 text-theme-deleted">
              {err()}
            </div>
          )}
        </Show>
        <Show when={!loading() && !error() && sections().length === 0}>
          <div class="p-6 text-center text-theme-muted">
            No file differences between {props.base.shortHash} and{" "}
            {props.target.shortHash}.
          </div>
        </Show>
        <Show when={!loading() && !error() && sections().length > 0}>
          <For each={sections()}>
            {(sec) => (
              <div class="border-b border-theme-border">
                <div class="sticky top-0 z-10 flex items-center justify-between border-b border-theme-border bg-theme-elevated px-3 py-1.5 text-[11px]">
                  <span class="font-semibold text-theme-text">
                    {sec.filePath}
                  </span>
                  <span class="flex items-center gap-2 tabular-nums">
                    <span class="text-theme-added">+{sec.additions}</span>
                    <span class="text-theme-deleted">-{sec.deletions}</span>
                  </span>
                </div>
                <div class="divide-y divide-theme-border/20">
                  <For each={sec.lines.slice(0, 600)}>
                    {(entry) => (
                      <div
                        class={`whitespace-pre-wrap break-all px-3 py-0.5 leading-5 ${
                          entry.type === "addition"
                            ? "bg-theme-added-bg/50 text-theme-added"
                            : entry.type === "deletion"
                              ? "bg-theme-deleted-bg/50 text-theme-deleted"
                              : entry.type === "hunk"
                                ? "bg-theme-accent-soft/50 text-theme-accent"
                                : "text-theme-text/85"
                        }`}
                      >
                        {entry.line}
                      </div>
                    )}
                  </For>
                </div>
              </div>
            )}
          </For>
        </Show>
      </div>
    </section>
  );
};
