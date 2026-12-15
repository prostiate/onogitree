import { Component, createMemo, createSignal, For, Show } from "solid-js";
import {
  CaseSensitive,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  LoaderCircle,
  MoreHorizontal,
  Regex,
  Replace,
  ReplaceAll,
  WholeWord,
} from "../../icons";
import { explorerBridge } from "../../services/explorerBridge";
import { explorerStore } from "../../store/explorerStore";
import { workspaceStore } from "../../store/workspaceStore";
import type { SearchMatch } from "../../types/explorer";
import { FileIcon } from "../common/FileIcon";

interface FileGroup {
  key: string;
  repoPath: string;
  repoName: string;
  relPath: string;
  matches: SearchMatch[];
}

const toggleBtn =
  "p-1 rounded border border-transparent text-theme-muted hover:bg-theme-hover hover:text-theme-text aria-pressed:bg-theme-accent-soft aria-pressed:border-theme-accent/40 aria-pressed:text-theme-accent cursor-pointer";

export const SearchPanel: Component = () => {
  const [query, setQuery] = createSignal("");
  const [replacement, setReplacement] = createSignal("");
  const [showReplace, setShowReplace] = createSignal(false);
  const [showGlobs, setShowGlobs] = createSignal(false);
  const [caseSensitive, setCaseSensitive] = createSignal(false);
  const [wholeWord, setWholeWord] = createSignal(false);
  const [useRegex, setUseRegex] = createSignal(false);
  const [includeGlob, setIncludeGlob] = createSignal("");
  const [excludeGlob, setExcludeGlob] = createSignal("");
  const [matches, setMatches] = createSignal<SearchMatch[]>([]);
  const [truncated, setTruncated] = createSignal(false);
  const [isSearching, setIsSearching] = createSignal(false);
  const [statusMessage, setStatusMessage] = createSignal("");
  const [errorMessage, setErrorMessage] = createSignal("");
  const [collapsedFiles, setCollapsedFiles] = createSignal<Set<string>>(
    new Set(),
  );

  let searchSeq = 0;

  const groupedFiles = createMemo<FileGroup[]>(() => {
    const map = new Map<string, FileGroup>();
    for (const match of matches()) {
      const key = `${match.repoPath}::${match.relPath}`;
      let group = map.get(key);
      if (!group) {
        group = {
          key,
          repoPath: match.repoPath,
          repoName: match.repoName,
          relPath: match.relPath,
          matches: [],
        };
        map.set(key, group);
      }
      group.matches.push(match);
    }
    return [...map.values()];
  });

  const allCollapsed = createMemo(() => {
    const list = groupedFiles();
    return list.length > 0 && list.every((g) => collapsedFiles().has(g.key));
  });

  const toggleAllCollapsed = () => {
    if (allCollapsed()) {
      setCollapsedFiles(new Set<string>());
    } else {
      setCollapsedFiles(new Set(groupedFiles().map((g) => g.key)));
    }
  };

  const toggleFile = (key: string) => {
    setCollapsedFiles((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const runSearch = async () => {
    const q = query();
    setStatusMessage("");
    setErrorMessage("");
    if (!q) {
      setMatches([]);
      setTruncated(false);
      return;
    }
    const repoPaths = workspaceStore.effectiveRepoPaths();
    if (repoPaths.length === 0) {
      setMatches([]);
      return;
    }
    const seq = ++searchSeq;
    setIsSearching(true);
    try {
      const result = await explorerBridge.searchWorkspaceFiles({
        repoPaths,
        query: q,
        caseSensitive: caseSensitive(),
        wholeWord: wholeWord(),
        useRegex: useRegex(),
        includeGlob: includeGlob(),
        excludeGlob: excludeGlob(),
        maxMatches: 500,
      });
      if (seq !== searchSeq) return;
      setMatches(result.matches);
      setTruncated(result.truncated);
      setCollapsedFiles(new Set<string>());
    } catch (err: unknown) {
      if (seq !== searchSeq) return;
      setErrorMessage(
        err instanceof Error ? err.message : String(err ?? "Search failed"),
      );
    } finally {
      if (seq === searchSeq) setIsSearching(false);
    }
  };

  const runReplace = async (singleFile?: FileGroup) => {
    const q = query();
    if (!q) return;
    setErrorMessage("");
    setStatusMessage("");
    const repoPaths = singleFile
      ? [singleFile.repoPath]
      : workspaceStore.effectiveRepoPaths();
    try {
      const res = await explorerBridge.replaceInWorkspaceFiles({
        repoPaths,
        relPath: singleFile?.relPath,
        query: q,
        replacement: replacement(),
        caseSensitive: caseSensitive(),
        wholeWord: wholeWord(),
        useRegex: useRegex(),
        includeGlob: includeGlob(),
        excludeGlob: excludeGlob(),
      });
      setStatusMessage(
        `Replaced ${res.replacementsCount} occurrence${res.replacementsCount === 1 ? "" : "s"} in ${res.filesModified} file${res.filesModified === 1 ? "" : "s"}.`,
      );
      await runSearch();
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : String(err ?? "Replace failed"),
      );
    }
  };

  return (
    <section
      aria-labelledby="workspace-search-title"
      class="flex min-h-0 flex-1 flex-col select-none"
    >
      <header class="flex min-h-9 shrink-0 items-center justify-between gap-2 border-b border-theme-border px-3 py-1">
        <h2 id="workspace-search-title" class="text-section">
          Search
        </h2>
        <div class="flex items-center gap-0.5">
          <Show when={groupedFiles().length > 0}>
            <button
              type="button"
              onClick={toggleAllCollapsed}
              title={
                allCollapsed() ? "Expand all results" : "Collapse all results"
              }
              aria-label={
                allCollapsed() ? "Expand all results" : "Collapse all results"
              }
              class="p-1 rounded text-theme-muted hover:bg-theme-hover hover:text-theme-text cursor-pointer"
            >
              <Show
                when={allCollapsed()}
                fallback={<ChevronsDownUp class="size-3.5" />}
              >
                <ChevronsUpDown class="size-3.5" />
              </Show>
            </button>
          </Show>
          <button
            type="button"
            onClick={() => setShowGlobs((v) => !v)}
            aria-pressed={showGlobs()}
            title="Toggle files to include/exclude"
            aria-label="Toggle files to include/exclude"
            class={toggleBtn}
          >
            <MoreHorizontal class="size-3.5" />
          </button>
        </div>
      </header>

      {/* Search & Replace Inputs */}
      <div class="shrink-0 space-y-1.5 border-b border-theme-border p-2">
        <div class="flex items-start gap-1">
          <button
            type="button"
            onClick={() => setShowReplace((v) => !v)}
            aria-expanded={showReplace()}
            title="Toggle Replace"
            aria-label="Toggle Replace"
            class="mt-1 p-0.5 rounded text-theme-muted hover:bg-theme-hover hover:text-theme-text cursor-pointer shrink-0"
          >
            <Show
              when={showReplace()}
              fallback={<ChevronRight class="size-3.5" />}
            >
              <ChevronDown class="size-3.5" />
            </Show>
          </button>

          <div class="flex-1 min-w-0 space-y-1.5">
            <div class="flex items-center rounded border border-theme-control-border bg-theme-canvas pr-1 focus-within:border-theme-accent">
              <input
                type="text"
                value={query()}
                onInput={(e) => setQuery(e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void runSearch();
                }}
                placeholder="Search (Enter)"
                aria-label="Search across repositories"
                class="min-w-0 flex-1 bg-transparent px-2 py-1 text-meta text-theme-text placeholder:text-theme-muted focus:outline-none"
              />
              <button
                type="button"
                aria-pressed={caseSensitive()}
                onClick={() => {
                  setCaseSensitive((v) => !v);
                  if (query()) void runSearch();
                }}
                title="Match Case"
                aria-label="Match Case"
                class={toggleBtn}
              >
                <CaseSensitive class="size-3.5" />
              </button>
              <button
                type="button"
                aria-pressed={wholeWord()}
                onClick={() => {
                  setWholeWord((v) => !v);
                  if (query()) void runSearch();
                }}
                title="Match Whole Word"
                aria-label="Match Whole Word"
                class={toggleBtn}
              >
                <WholeWord class="size-3.5" />
              </button>
              <button
                type="button"
                aria-pressed={useRegex()}
                onClick={() => {
                  setUseRegex((v) => !v);
                  if (query()) void runSearch();
                }}
                title="Use Regular Expression"
                aria-label="Use Regular Expression"
                class={toggleBtn}
              >
                <Regex class="size-3.5" />
              </button>
            </div>

            <Show when={showReplace()}>
              <div class="flex items-center gap-1">
                <input
                  type="text"
                  value={replacement()}
                  onInput={(e) => setReplacement(e.currentTarget.value)}
                  placeholder="Replace"
                  aria-label="Replacement text"
                  class="min-w-0 flex-1 rounded border border-theme-control-border bg-theme-canvas px-2 py-1 text-meta text-theme-text placeholder:text-theme-muted focus:outline-none focus:border-theme-accent"
                />
                <button
                  type="button"
                  disabled={!query() || matches().length === 0}
                  onClick={() => void runReplace()}
                  title="Replace All"
                  aria-label="Replace All"
                  class="p-1.5 rounded border border-theme-control-border bg-theme-elevated text-theme-text hover:bg-theme-hover disabled:opacity-40 cursor-pointer disabled:cursor-default shrink-0"
                >
                  <ReplaceAll class="size-3.5" />
                </button>
              </div>
            </Show>

            <Show when={showGlobs()}>
              <div class="space-y-1 pt-0.5">
                <input
                  type="text"
                  value={includeGlob()}
                  onInput={(e) => setIncludeGlob(e.currentTarget.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void runSearch();
                  }}
                  placeholder="files to include (e.g. *.ts, src/*)"
                  aria-label="Files to include"
                  class="w-full rounded border border-theme-control-border bg-theme-canvas px-2 py-1 text-meta text-theme-text placeholder:text-theme-muted focus:outline-none focus:border-theme-accent"
                />
                <input
                  type="text"
                  value={excludeGlob()}
                  onInput={(e) => setExcludeGlob(e.currentTarget.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void runSearch();
                  }}
                  placeholder="files to exclude (e.g. *.test.ts)"
                  aria-label="Files to exclude"
                  class="w-full rounded border border-theme-control-border bg-theme-canvas px-2 py-1 text-meta text-theme-text placeholder:text-theme-muted focus:outline-none focus:border-theme-accent"
                />
              </div>
            </Show>
          </div>
        </div>

        <Show when={errorMessage()}>
          <p role="alert" class="text-meta text-theme-deleted px-1 break-words">
            {errorMessage()}
          </p>
        </Show>
        <Show when={statusMessage()}>
          <p role="status" class="text-meta text-theme-added px-1">
            {statusMessage()}
          </p>
        </Show>
      </div>

      {/* Result summary */}
      <div class="flex items-center justify-between px-3 py-1 text-[11px] text-theme-muted border-b border-theme-border/60 shrink-0">
        <Show
          when={!isSearching()}
          fallback={
            <span class="inline-flex items-center gap-1.5">
              <LoaderCircle class="size-3 animate-spin" /> Searching…
            </span>
          }
        >
          <span>
            {matches().length} result{matches().length === 1 ? "" : "s"} in{" "}
            {groupedFiles().length} file{groupedFiles().length === 1 ? "" : "s"}
            {truncated() ? " (capped at 500)" : ""}
          </span>
        </Show>
      </div>

      {/* Grouped Results */}
      <div class="min-h-0 flex-1 overflow-auto px-1 py-1">
        <For each={groupedFiles()}>
          {(group) => {
            const isExpanded = () => !collapsedFiles().has(group.key);
            return (
              <div class="mb-1">
                <div class="group/file flex items-center min-w-0 rounded hover:bg-theme-hover">
                  <button
                    type="button"
                    aria-expanded={isExpanded()}
                    onClick={() => toggleFile(group.key)}
                    class="flex flex-1 min-w-0 items-center gap-1.5 px-1.5 py-1 text-left text-meta cursor-pointer"
                  >
                    <ChevronRight
                      class={`size-3 shrink-0 text-theme-muted transition-transform ${
                        isExpanded() ? "rotate-90" : ""
                      }`}
                    />
                    <FileIcon filePath={group.relPath} class="shrink-0" />
                    <span class="truncate font-medium text-theme-text">
                      {group.relPath}
                    </span>
                    <span class="text-[10px] text-theme-muted truncate">
                      {group.repoName}
                    </span>
                  </button>
                  <Show when={showReplace()}>
                    <button
                      type="button"
                      onClick={() => void runReplace(group)}
                      title={`Replace in ${group.relPath}`}
                      aria-label={`Replace in ${group.relPath}`}
                      class="opacity-0 group-hover/file:opacity-100 p-1 rounded text-theme-muted hover:text-theme-text hover:bg-theme-elevated cursor-pointer shrink-0"
                    >
                      <Replace class="size-3" />
                    </button>
                  </Show>
                  <span class="px-1.5 text-[10px] tabular-nums text-theme-muted shrink-0">
                    {group.matches.length}
                  </span>
                </div>

                <Show when={isExpanded()}>
                  <div class="pl-5 space-y-0.5">
                    <For each={group.matches}>
                      {(m) => (
                        <button
                          type="button"
                          onClick={() =>
                            void explorerStore.openFileAtLine(
                              m.repoPath,
                              m.relPath,
                              m.line,
                            )
                          }
                          title={`${m.relPath}:${m.line}`}
                          class="flex w-full items-baseline gap-2 rounded px-1.5 py-0.5 text-left font-mono text-[11px] hover:bg-theme-hover cursor-pointer"
                        >
                          <span class="shrink-0 tabular-nums text-theme-muted">
                            {m.line}
                          </span>
                          <span class="truncate text-theme-text">
                            {m.lineText.trim()}
                          </span>
                        </button>
                      )}
                    </For>
                  </div>
                </Show>
              </div>
            );
          }}
        </For>
      </div>
    </section>
  );
};
