import {
  Component,
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  Show,
} from "solid-js";
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Maximize2,
  Minimize2,
  RefreshCw,
  Terminal,
  Trash2,
  X,
} from "../../icons";
import { WailsBridge } from "../../services/wailsBridge";
import type { GitCommandLog } from "../../types/git";
import { mergeStableById } from "../../utils/stableById";

interface OutputConsoleDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

const DEFAULT_HEIGHT = 220;
const MIN_HEIGHT = 110;

export const OutputConsoleDrawer: Component<OutputConsoleDrawerProps> = (
  props,
) => {
  const [logs, setLogs] = createSignal<GitCommandLog[]>([]);
  const [filter, setFilter] = createSignal<"all" | "errors">("all");
  const [query, setQuery] = createSignal("");
  const [expandedIds, setExpandedIds] = createSignal<Set<string>>(new Set());
  const [height, setHeight] = createSignal(DEFAULT_HEIGHT);
  const [preMaxHeight, setPreMaxHeight] = createSignal(DEFAULT_HEIGHT);
  const [isLoading, setIsLoading] = createSignal(false);
  let drag: { startY: number; startHeight: number } | undefined;

  const loadLogs = async () => {
    setIsLoading(true);
    try {
      const items = await WailsBridge.getGitCommandLogs(150);
      setLogs((prev) => mergeStableById(prev, items));
    } finally {
      setIsLoading(false);
    }
  };

  createEffect(() => {
    if (!props.isOpen) return;
    void loadLogs();
    const timer = window.setInterval(() => void loadLogs(), 2500);
    onCleanup(() => clearInterval(timer));
  });

  const handleMouseMove = (e: MouseEvent) => {
    if (!drag) return;
    const maxH = Math.max(240, window.innerHeight - 96);
    const next = drag.startHeight + (drag.startY - e.clientY);
    setHeight(Math.max(MIN_HEIGHT, Math.min(maxH, next)));
  };

  const handleMouseUp = () => {
    drag = undefined;
  };

  window.addEventListener("mousemove", handleMouseMove);
  window.addEventListener("mouseup", handleMouseUp);
  onCleanup(() => {
    window.removeEventListener("mousemove", handleMouseMove);
    window.removeEventListener("mouseup", handleMouseUp);
  });

  const filteredLogs = createMemo(() => {
    const q = query().trim().toLowerCase();
    return logs().filter((item) => {
      if (filter() === "errors" && item.success) return false;
      if (!q) return true;
      return (
        item.command.toLowerCase().includes(q) ||
        item.repoPath.toLowerCase().includes(q) ||
        (item.stderr ?? "").toLowerCase().includes(q) ||
        (item.error ?? "").toLowerCase().includes(q)
      );
    });
  });

  const allExpanded = createMemo(
    () =>
      filteredLogs().length > 0 &&
      filteredLogs().every((l) => expandedIds().has(l.id)),
  );

  const toggleExpanded = (id: string) => {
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

  const errorCount = createMemo(
    () => logs().filter((item) => !item.success).length,
  );

  const isMaximized = () => height() >= window.innerHeight - 130;
  const toggleMaximize = () => {
    if (isMaximized()) {
      setHeight(preMaxHeight());
    } else {
      setPreMaxHeight(height());
      setHeight(Math.max(240, window.innerHeight - 110));
    }
  };

  const clearAll = async () => {
    await WailsBridge.clearGitCommandLogs();
    setLogs([]);
    setExpandedIds(new Set<string>());
  };

  return (
    <Show when={props.isOpen}>
      <section
        aria-label="Output Console"
        style={{ height: `${height()}px` }}
        class="flex flex-col flex-shrink-0 border-t border-theme-control-border bg-theme-surface text-theme-text select-none"
      >
        {/* Top resize handle */}
        <div
          onMouseDown={(e) => {
            drag = { startY: e.clientY, startHeight: height() };
          }}
          onDblClick={() => setHeight(DEFAULT_HEIGHT)}
          class="h-1 hover:h-1.5 bg-transparent hover:bg-theme-accent cursor-row-resize flex-shrink-0"
          title="Drag to resize Output Console (Double-click to reset)"
        />

        {/* Header */}
        <div class="flex items-center justify-between gap-2 border-b border-theme-border px-3 py-1.5 text-meta">
          <div class="flex items-center gap-2 min-w-0">
            <Terminal class="w-3.5 h-3.5 text-theme-accent flex-shrink-0" />
            <span class="font-semibold text-theme-text">Output</span>
            <div class="flex items-center gap-0.5 rounded border border-theme-control-border p-0.5">
              <button
                type="button"
                aria-pressed={filter() === "all"}
                onClick={() => setFilter("all")}
                class="px-2 py-0.5 rounded-sm cursor-pointer hover:bg-theme-hover aria-pressed:bg-theme-accent-soft aria-pressed:font-semibold"
              >
                All ({logs().length})
              </button>
              <button
                type="button"
                aria-pressed={filter() === "errors"}
                onClick={() => setFilter("errors")}
                class="px-2 py-0.5 rounded-sm cursor-pointer hover:bg-theme-hover aria-pressed:bg-theme-deleted-bg aria-pressed:text-theme-deleted aria-pressed:font-semibold"
              >
                Errors ({errorCount()})
              </button>
            </div>
            <input
              type="search"
              value={query()}
              onInput={(e) => setQuery(e.currentTarget.value)}
              placeholder="Filter output..."
              aria-label="Filter output logs"
              class="w-40 sm:w-56 rounded border border-theme-control-border bg-theme-canvas px-2 py-0.5 text-meta text-theme-text placeholder:text-theme-muted focus:outline-none focus:border-theme-accent"
            />
          </div>

          <div class="flex items-center gap-1 flex-shrink-0">
            <Show when={filteredLogs().length > 0}>
              <button
                type="button"
                onClick={toggleExpandAll}
                title={
                  allExpanded() ? "Collapse all output" : "Expand all output"
                }
                aria-label={
                  allExpanded() ? "Collapse all output" : "Expand all output"
                }
                class="p-1 rounded text-theme-muted hover:bg-theme-hover hover:text-theme-text cursor-pointer"
              >
                <Show
                  when={allExpanded()}
                  fallback={<ChevronsUpDown class="w-3.5 h-3.5" />}
                >
                  <ChevronsDownUp class="w-3.5 h-3.5" />
                </Show>
              </button>
            </Show>
            <button
              type="button"
              onClick={() => void loadLogs()}
              disabled={isLoading()}
              title="Refresh output"
              aria-label="Refresh output"
              class="p-1 rounded text-theme-muted hover:bg-theme-hover hover:text-theme-text cursor-pointer"
            >
              <RefreshCw class="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void clearAll()}
              title="Clear output"
              aria-label="Clear output"
              class="p-1 rounded text-theme-muted hover:bg-theme-hover hover:text-theme-text cursor-pointer"
            >
              <Trash2 class="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={toggleMaximize}
              title={isMaximized() ? "Restore panel size" : "Maximize panel"}
              aria-label={
                isMaximized() ? "Restore panel size" : "Maximize panel"
              }
              class="p-1 rounded text-theme-muted hover:bg-theme-hover hover:text-theme-text cursor-pointer"
            >
              <Show
                when={isMaximized()}
                fallback={<Maximize2 class="w-3.5 h-3.5" />}
              >
                <Minimize2 class="w-3.5 h-3.5" />
              </Show>
            </button>
            <button
              type="button"
              onClick={props.onClose}
              title="Close Output Console (Ctrl+`)"
              aria-label="Close Output Console"
              class="p-1 rounded text-theme-muted hover:bg-theme-hover hover:text-theme-text cursor-pointer"
            >
              <X class="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Log entries */}
        <div class="flex-1 min-h-0 overflow-auto font-mono text-xs bg-theme-canvas select-text">
          <Show
            when={filteredLogs().length > 0}
            fallback={
              <div class="p-4 text-meta text-theme-muted">
                No command output to display.
              </div>
            }
          >
            <For each={filteredLogs()}>
              {(item) => {
                const isExpanded = () => expandedIds().has(item.id);
                const repoLabel = () =>
                  item.repoPath.split(/[\\/]/).filter(Boolean).at(-1) ??
                  item.repoPath;
                return (
                  <div class="border-b border-theme-border/60">
                    <button
                      type="button"
                      aria-expanded={isExpanded()}
                      onClick={() => toggleExpanded(item.id)}
                      class="w-full flex items-center gap-2 px-3 py-1 text-left hover:bg-theme-hover cursor-pointer"
                    >
                      <ChevronRight
                        class={`w-3 h-3 shrink-0 text-theme-muted transition-transform ${
                          isExpanded() ? "rotate-90" : ""
                        }`}
                      />
                      <Show
                        when={item.success}
                        fallback={
                          <AlertCircle class="w-3.5 h-3.5 shrink-0 text-theme-deleted" />
                        }
                      >
                        <CheckCircle2 class="w-3.5 h-3.5 shrink-0 text-theme-added" />
                      </Show>
                      <span class="text-theme-muted shrink-0 tabular-nums">
                        {item.timestamp}
                      </span>
                      <Show when={repoLabel()}>
                        <span class="px-1.5 py-0.2 rounded bg-theme-elevated text-theme-muted shrink-0">
                          {repoLabel()}
                        </span>
                      </Show>
                      <span class="truncate flex-1 text-theme-text">
                        {item.command}
                      </span>
                      <span class="text-theme-muted shrink-0 tabular-nums">
                        {item.durationMs}ms
                      </span>
                    </button>
                    <Show when={isExpanded()}>
                      <div class="px-8 py-2 bg-theme-surface border-t border-theme-border/50 space-y-1.5">
                        <Show when={item.error}>
                          <pre class="whitespace-pre-wrap break-all text-theme-deleted">
                            {item.error}
                          </pre>
                        </Show>
                        <Show when={item.stderr}>
                          <pre class="whitespace-pre-wrap break-all text-theme-deleted/90">
                            {item.stderr}
                          </pre>
                        </Show>
                        <Show when={item.stdout}>
                          <pre class="whitespace-pre-wrap break-all text-theme-muted max-h-48 overflow-auto">
                            {item.stdout}
                          </pre>
                        </Show>
                      </div>
                    </Show>
                  </div>
                );
              }}
            </For>
          </Show>
        </div>
      </section>
    </Show>
  );
};
