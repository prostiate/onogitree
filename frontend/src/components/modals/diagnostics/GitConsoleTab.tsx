import {
  Component,
  createMemo,
  createSignal,
  For,
  onCleanup,
  Show,
} from "solid-js";
import {
  Check,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  Search,
  Terminal,
  Trash2,
} from "../../../icons";
import type { GitCommandLog } from "../../../types/git";

interface GitConsoleTabProps {
  logs: GitCommandLog[];
  errorCount: number;
  onClear: () => void | Promise<void>;
}

const formatLogForCopy = (log: GitCommandLog): string =>
  `Command: ${log.command}\nRepo: ${log.repoPath}\nStatus: ${log.success ? "SUCCESS" : "FAILED"}\nDuration: ${log.durationMs}ms\n\nSTDOUT:\n${log.stdout || "(none)"}\n\nSTDERR:\n${log.stderr || "(none)"}\n${log.error ? `\nERROR:\n${log.error}` : ""}`;

export const GitConsoleTab: Component<GitConsoleTabProps> = (props) => {
  const [searchQuery, setSearchQuery] = createSignal("");
  const [filterMode, setFilterMode] = createSignal<"all" | "errors">("all");
  const [expandedIds, setExpandedIds] = createSignal<Set<string>>(new Set());
  const [copiedId, setCopiedId] = createSignal<string | null>(null);
  let copyTimer: number | undefined;
  onCleanup(() => clearTimeout(copyTimer));

  const filteredLogs = createMemo(() => {
    const query = searchQuery().toLowerCase().trim();
    const mode = filterMode();
    return props.logs.filter((l) => {
      if (mode === "errors" && l.success) return false;
      if (!query) return true;
      return (
        l.command.toLowerCase().includes(query) ||
        l.repoPath.toLowerCase().includes(query) ||
        (l.stderr ?? "").toLowerCase().includes(query) ||
        (l.stdout ?? "").toLowerCase().includes(query) ||
        (l.error ?? "").toLowerCase().includes(query)
      );
    });
  });

  const allExpanded = createMemo(
    () =>
      filteredLogs().length > 0 &&
      filteredLogs().every((l) => expandedIds().has(l.id)),
  );

  const toggleExpand = (id: string) => {
    const next = new Set(expandedIds());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setExpandedIds(next);
  };

  const toggleExpandAll = () => {
    if (allExpanded()) {
      setExpandedIds(new Set<string>());
      return;
    }
    const next = new Set(expandedIds());
    for (const l of filteredLogs()) next.add(l.id);
    setExpandedIds(next);
  };

  const handleCopyLog = (log: GitCommandLog) => {
    void navigator.clipboard.writeText(formatLogForCopy(log));
    setCopiedId(log.id);
    clearTimeout(copyTimer);
    copyTimer = window.setTimeout(() => setCopiedId(null), 2000);
  };

  const handleClear = async () => {
    await props.onClear();
    setExpandedIds(new Set<string>());
  };

  const filterButtonClass = (active: boolean, tone: "accent" | "error") =>
    `px-2.5 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer ${
      active
        ? tone === "accent"
          ? "bg-theme-accent-soft text-theme-accent font-semibold"
          : "bg-theme-deleted-bg text-theme-deleted font-semibold"
        : "text-theme-muted hover:text-theme-text"
    }`;

  return (
    <div class="flex flex-col h-full space-y-3 overflow-hidden">
      {/* Console toolbar */}
      <div class="flex items-center justify-between gap-3 flex-wrap flex-shrink-0">
        <div class="relative flex items-center flex-1 max-w-sm">
          <Search class="w-3.5 h-3.5 text-theme-muted absolute left-2.5 pointer-events-none" />
          <input
            type="search"
            placeholder="Filter Git commands or stderr traces..."
            aria-label="Filter Git console logs"
            value={searchQuery()}
            onInput={(e) => setSearchQuery(e.currentTarget.value)}
            class="w-full pl-8 pr-3 py-1 bg-theme-canvas border border-theme-control-border rounded-lg text-theme-text placeholder:text-theme-muted font-mono text-xs focus:outline-none focus:border-theme-accent transition-colors"
          />
        </div>

        <div class="flex items-center gap-2">
          <div class="flex items-center bg-theme-canvas border border-theme-control-border rounded-lg p-0.5">
            <button
              type="button"
              aria-pressed={filterMode() === "all"}
              onClick={() => setFilterMode("all")}
              class={filterButtonClass(filterMode() === "all", "accent")}
            >
              All ({props.logs.length})
            </button>
            <button
              type="button"
              aria-pressed={filterMode() === "errors"}
              onClick={() => setFilterMode("errors")}
              class={filterButtonClass(filterMode() === "errors", "error")}
            >
              Errors only ({props.errorCount})
            </button>
          </div>

          <Show when={filteredLogs().length > 0}>
            <button
              type="button"
              onClick={toggleExpandAll}
              title={allExpanded() ? "Collapse all logs" : "Expand all logs"}
              class="px-2.5 py-1 bg-theme-surface hover:bg-theme-hover border border-theme-control-border rounded-lg text-theme-muted hover:text-theme-text flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Show
                when={allExpanded()}
                fallback={<ChevronsUpDown class="w-3 h-3" aria-hidden="true" />}
              >
                <ChevronsDownUp class="w-3 h-3" aria-hidden="true" />
              </Show>
              <span>{allExpanded() ? "Collapse all" : "Expand all"}</span>
            </button>
          </Show>

          <button
            type="button"
            onClick={() => void handleClear()}
            class="px-2.5 py-1 bg-theme-surface hover:bg-theme-hover border border-theme-control-border rounded-lg text-theme-muted hover:text-theme-deleted flex items-center gap-1 cursor-pointer transition-colors"
            title="Clear log history"
          >
            <Trash2 class="w-3 h-3" aria-hidden="true" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* Command log stream */}
      <div class="flex-1 overflow-y-auto border border-theme-border rounded-xl bg-theme-canvas divide-y divide-theme-border/60 font-mono">
        <Show
          when={filteredLogs().length > 0}
          fallback={
            <div class="p-12 text-center text-theme-muted flex flex-col items-center gap-2">
              <Terminal class="w-8 h-8 opacity-40" />
              <p class="font-semibold text-theme-text">
                No Git logs match the current filter
              </p>
              <p class="text-[11px]">
                Git commands run by OnoGitTree stream here in real time.
              </p>
            </div>
          }
        >
          <For each={filteredLogs()}>
            {(log) => {
              const isExpanded = () => expandedIds().has(log.id);
              const repoName =
                log.repoPath.split(/[\\/]/).filter(Boolean).at(-1) || "global";

              return (
                <div class="hover:bg-theme-hover transition-colors">
                  {/* Row header: toggle button + sibling copy button */}
                  <div class="flex items-center gap-2 pr-3 text-[11px]">
                    <button
                      type="button"
                      aria-expanded={isExpanded()}
                      onClick={() => toggleExpand(log.id)}
                      class="flex items-center gap-2 min-w-0 flex-1 pl-3.5 py-2 text-left cursor-pointer select-none focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-theme-accent rounded"
                    >
                      <ChevronRight
                        class={`w-3.5 h-3.5 flex-shrink-0 transition-transform ${
                          isExpanded()
                            ? "rotate-90 text-theme-accent"
                            : "text-theme-muted"
                        }`}
                        aria-hidden="true"
                      />
                      <span
                        class={`px-1.5 py-0.2 rounded text-[10px] font-bold uppercase flex-shrink-0 border ${
                          log.success
                            ? "bg-theme-added-bg text-theme-added border-theme-added/30"
                            : "bg-theme-deleted-bg text-theme-deleted border-theme-deleted/40"
                        }`}
                      >
                        {log.success ? "OK" : "ERR"}
                      </span>
                      <span class="text-theme-muted text-[10px] tabular-nums flex-shrink-0">
                        {new Date(log.timestamp).toLocaleTimeString()}
                      </span>
                      <span class="px-1.5 py-0.2 bg-theme-elevated text-theme-muted rounded text-[10px] flex-shrink-0 truncate max-w-[110px]">
                        {repoName}
                      </span>
                      <span
                        class={`font-semibold truncate flex-1 ${
                          log.success ? "text-theme-text" : "text-theme-deleted"
                        }`}
                      >
                        $ {log.command}
                      </span>
                      <span class="text-[10px] text-theme-muted tabular-nums flex-shrink-0">
                        {log.durationMs}ms
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopyLog(log)}
                      class="p-1 hover:bg-theme-elevated rounded text-theme-muted hover:text-theme-text transition-colors cursor-pointer flex-shrink-0"
                      title="Copy command and output"
                      aria-label="Copy command and output"
                    >
                      <Show
                        when={copiedId() === log.id}
                        fallback={<Copy class="w-3 h-3" />}
                      >
                        <Check class="w-3 h-3 text-theme-added" />
                      </Show>
                    </button>
                  </div>

                  {/* Expanded details: stdout, stderr, and error */}
                  <Show when={isExpanded()}>
                    <div class="px-5 py-3 bg-theme-surface border-t border-theme-border space-y-2.5 text-[11px] font-mono select-text">
                      <div class="text-theme-muted">
                        <span>Working directory:</span>{" "}
                        <span class="text-theme-text">
                          {log.repoPath || "(system default)"}
                        </span>
                      </div>

                      <Show when={log.error}>
                        <div class="space-y-1">
                          <span class="text-[10px] text-theme-deleted font-bold uppercase tracking-wider block">
                            Error trace
                          </span>
                          <pre class="p-2.5 bg-theme-deleted-bg border border-theme-deleted/30 rounded-lg text-theme-deleted whitespace-pre-wrap break-all leading-relaxed">
                            {log.error}
                          </pre>
                        </div>
                      </Show>

                      <Show when={log.stderr}>
                        <div class="space-y-1">
                          <span class="text-[10px] text-theme-deleted font-bold uppercase tracking-wider block">
                            Stderr
                          </span>
                          <pre class="p-2.5 bg-theme-deleted-bg border border-theme-deleted/30 rounded-lg text-theme-deleted whitespace-pre-wrap break-all leading-relaxed max-h-48 overflow-y-auto">
                            {log.stderr}
                          </pre>
                        </div>
                      </Show>

                      <Show when={log.stdout}>
                        <div class="space-y-1">
                          <span class="text-[10px] text-theme-muted font-bold uppercase tracking-wider block">
                            Stdout
                          </span>
                          <pre class="p-2.5 bg-theme-canvas border border-theme-border rounded-lg text-theme-text whitespace-pre-wrap break-all leading-relaxed max-h-48 overflow-y-auto">
                            {log.stdout}
                          </pre>
                        </div>
                      </Show>
                    </div>
                  </Show>
                </div>
              );
            }}
          </For>
        </Show>
      </div>
    </div>
  );
};
