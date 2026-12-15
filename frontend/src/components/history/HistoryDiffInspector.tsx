import {
  createMemo,
  createSignal,
  onCleanup,
  onMount,
  Show,
  type Component,
} from "solid-js";
import {
  AlignJustify,
  Columns2,
  ExternalLink,
  LocateFixed,
  Maximize2,
  Minimize2,
  X,
} from "../../icons";
import { historyStore } from "../../store/historyStore";
import { settingsStore } from "../../store/settingsStore";
import type { MultiRepoCommit } from "../../types/git";
import { SearchableSelect } from "../common/SearchableSelect";
import {
  DiffCollapseButton,
  DiffViewer,
  type DiffCollapseSignal,
  type DiffCollapseState,
} from "../repository/DiffViewer";
import { RepoHistoryPill } from "./RepoHistoryPill";

const DEFAULT_HEIGHT = 42;
const MIN_HEIGHT = 15;
const MAX_HEIGHT = 96;

interface HistoryDiffInspectorProps {
  commit: MultiRepoCommit;
  onClose: () => void;
  onLocateCommit?: () => void;
  onOpenInTab?: () => void;
  onOpenInSplit?: () => void;
}

export const HistoryDiffInspector: Component<HistoryDiffInspectorProps> = (
  props,
) => {
  const [height, setHeight] = createSignal(DEFAULT_HEIGHT);
  const [preMaximizeHeight, setPreMaximizeHeight] =
    createSignal(DEFAULT_HEIGHT);
  const [collapseSignal, setCollapseSignal] =
    createSignal<DiffCollapseSignal>();
  const [collapseState, setCollapseState] = createSignal<DiffCollapseState>();
  let collapseSeq = 0;
  const isMaximized = () => height() >= MAX_HEIGHT - 1;
  const toggleMaximize = () => {
    if (isMaximized()) {
      resize(preMaximizeHeight());
    } else {
      setPreMaximizeHeight(height());
      resize(MAX_HEIGHT);
    }
  };
  const [file, setFile] = createSignal<{
    commit: MultiRepoCommit;
    path: string;
  }>();
  const filePath = () => {
    const selection = file();
    return selection?.commit === props.commit ? selection.path : "__ALL__";
  };
  let pane: HTMLElement | undefined;
  let drag:
    | {
        pointerId: number;
        startY: number;
        startHeight: number;
        totalHeight: number;
      }
    | undefined;
  const detail = historyStore.commitDetail;
  const target = createMemo(() => ({
    repoPath: props.commit.repoPath,
    commitHash: props.commit.hash,
    filePath: filePath(),
    staged: false,
  }));

  const resize = (value: number) =>
    setHeight(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, Math.round(value))));

  onMount(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (
        document.querySelector(
          '[role="dialog"], [role="menu"], [role="listbox"]',
        )
      ) {
        return;
      }
      event.preventDefault();
      props.onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    onCleanup(() => window.removeEventListener("keydown", handleKeyDown));
  });

  return (
    <section
      ref={pane}
      aria-label="Commit Diff Inspector"
      class="relative flex shrink-0 min-h-0 flex-col border-t border-theme-control-border bg-theme-surface"
      style={{ height: `${height()}%` }}
    >
      <div
        role="separator"
        tabindex="0"
        aria-label="Resize Commit Diff Inspector"
        aria-orientation="horizontal"
        aria-valuemin={MIN_HEIGHT}
        aria-valuemax={MAX_HEIGHT}
        aria-valuenow={height()}
        aria-valuetext={`${height()} percent of history canvas`}
        title="Drag to resize. Double-click to reset."
        class="absolute inset-x-0 -top-1 z-10 h-2 touch-none cursor-row-resize hover:bg-theme-accent focus-visible:bg-theme-accent"
        onPointerDown={(event) => {
          const totalHeight = pane?.parentElement?.clientHeight;
          if (!totalHeight || event.button !== 0) return;
          drag = {
            pointerId: event.pointerId,
            startY: event.clientY,
            startHeight: height(),
            totalHeight,
          };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (!drag || drag.pointerId !== event.pointerId) return;
          resize(
            drag.startHeight +
              ((drag.startY - event.clientY) * 100) / drag.totalHeight,
          );
        }}
        onLostPointerCapture={() => {
          drag = undefined;
        }}
        onDblClick={() => resize(DEFAULT_HEIGHT)}
        onKeyDown={(event) => {
          const values: Record<string, number> = {
            ArrowUp: height() + 5,
            ArrowDown: height() - 5,
            Home: MIN_HEIGHT,
            End: MAX_HEIGHT,
            Enter: DEFAULT_HEIGHT,
          };
          const value = values[event.key];
          if (typeof value !== "number") return;
          event.preventDefault();
          resize(value);
        }}
      />
      <div class="flex shrink-0 items-start gap-2 border-b border-theme-border px-3 py-2">
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h2 class="text-section">Commit Diff Inspector</h2>
            <RepoHistoryPill
              path={props.commit.repoPath}
              name={props.commit.repoName}
            />
            <code class="text-meta text-theme-muted" title={props.commit.hash}>
              {props.commit.shortHash}
            </code>
          </div>
          <p class="truncate text-row" title={props.commit.subject}>
            {props.commit.subject || "(No commit message)"}
          </p>
        </div>
        <div class="flex shrink-0 items-center gap-1">
          <Show when={props.onLocateCommit}>
            <button
              type="button"
              aria-label="Scroll to commit in list"
              title="Scroll to commit in list"
              class="shrink-0 cursor-pointer rounded p-1 text-theme-muted hover:bg-theme-hover hover:text-theme-text"
              onClick={() => props.onLocateCommit?.()}
            >
              <LocateFixed size={15} aria-hidden="true" />
            </button>
          </Show>
          <Show when={props.onOpenInTab}>
            <button
              type="button"
              aria-label="Move diff to new tab"
              title="Move diff to new tab"
              class="shrink-0 cursor-pointer rounded p-1 text-theme-muted hover:bg-theme-hover hover:text-theme-text"
              onClick={() => {
                props.onOpenInTab?.();
                props.onClose();
              }}
            >
              <ExternalLink size={15} aria-hidden="true" />
            </button>
          </Show>
          <Show when={props.onOpenInSplit}>
            <button
              type="button"
              aria-label="Open diff in split view"
              title="Open diff in split view"
              class="shrink-0 cursor-pointer rounded p-1 text-theme-muted hover:bg-theme-hover hover:text-theme-text"
              onClick={() => props.onOpenInSplit?.()}
            >
              <Columns2 size={15} aria-hidden="true" />
            </button>
          </Show>
          <button
            type="button"
            aria-label={
              isMaximized() ? "Restore inspector height" : "Maximize inspector"
            }
            title={
              isMaximized() ? "Restore inspector height" : "Maximize inspector"
            }
            class="shrink-0 cursor-pointer rounded p-1 text-theme-muted hover:bg-theme-hover hover:text-theme-text"
            onClick={toggleMaximize}
          >
            <Show
              when={isMaximized()}
              fallback={<Maximize2 size={15} aria-hidden="true" />}
            >
              <Minimize2 size={15} aria-hidden="true" />
            </Show>
          </button>
          <button
            type="button"
            aria-label="Close Commit Diff Inspector"
            title="Close Commit Diff Inspector (Esc)"
            class="shrink-0 cursor-pointer rounded p-1 text-theme-muted hover:bg-theme-hover hover:text-theme-text"
            onClick={props.onClose}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div class="flex shrink-0 items-center justify-between gap-2 px-3 py-1.5 border-b border-theme-border text-meta">
        <Show
          when={detail()}
          fallback={
            <Show
              when={historyStore.commitDetailError()}
              fallback={
                <p role="status" class="text-theme-muted">
                  Loading changed files…
                </p>
              }
            >
              {(error) => (
                <p
                  role="alert"
                  title={error()}
                  class="truncate text-theme-deleted"
                >
                  {error()}
                </p>
              )}
            </Show>
          }
        >
          {(commit) => (
            <SearchableSelect
              ariaLabel="Commit files"
              class="w-full max-w-sm"
              options={[
                {
                  value: "__ALL__",
                  label: `All changed files (${commit().files?.length ?? 0})`,
                },
                ...(commit().files ?? []).map((f) => ({
                  value: f.path,
                  label: f.path,
                })),
              ]}
              value={filePath()}
              onChange={(path) => setFile({ commit: props.commit, path })}
            />
          )}
        </Show>

        <div
          role="group"
          aria-label="Diff layout"
          class="ml-auto flex shrink-0 items-center gap-0.5 rounded border border-theme-control-border bg-theme-canvas p-0.5"
        >
          <button
            type="button"
            aria-pressed={
              (settingsStore.settings().diffViewLayout || "inline") === "inline"
            }
            onClick={() =>
              settingsStore.updateSetting("diffViewLayout", "inline")
            }
            title="Inline (Unified) diff"
            aria-label="Inline diff view"
            class="p-1 rounded-sm text-theme-muted hover:bg-theme-hover hover:text-theme-text aria-pressed:bg-theme-accent-soft aria-pressed:text-theme-accent cursor-pointer"
          >
            <AlignJustify class="size-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-pressed={settingsStore.settings().diffViewLayout === "split"}
            onClick={() =>
              settingsStore.updateSetting("diffViewLayout", "split")
            }
            title="Side-by-side (Split) diff"
            aria-label="Side-by-side diff view"
            class="p-1 rounded-sm text-theme-muted hover:bg-theme-hover hover:text-theme-text aria-pressed:bg-theme-accent-soft aria-pressed:text-theme-accent cursor-pointer"
          >
            <Columns2 class="size-3.5" aria-hidden="true" />
          </button>
        </div>
        <Show when={(collapseState()?.totalFiles ?? 0) > 1}>
          <DiffCollapseButton
            allExpanded={collapseState()?.allExpanded ?? false}
            onToggle={() =>
              setCollapseSignal({
                action: collapseState()?.allExpanded ? "collapse" : "expand",
                seq: ++collapseSeq,
              })
            }
          />
        </Show>
      </div>
      <DiffViewer
        target={target()}
        embedded
        collapseSignal={collapseSignal()}
        onCollapseStateChange={setCollapseState}
      />
    </section>
  );
};
