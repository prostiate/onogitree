import { ArrowDown, ArrowUp, FileWarning, X } from "../../icons";
import {
  createEffect,
  createMemo,
  createSignal,
  lazy,
  Match,
  onCleanup,
  onMount,
  Show,
  Suspense,
  Switch,
  type Component,
} from "solid-js";
import { explorerStore } from "../../store/explorerStore";
import { repoStore } from "../../store/repoStore";
import type { WorkspaceFileTab } from "../../store/workspaceStore";
import { CodeReaderLines } from "./CodeReaderLines";
import { CodeReaderToolbar } from "./CodeReaderToolbar";
import { useEditorLsp } from "./useEditorLsp";

const MarkdownPreview = lazy(() => import("./MarkdownPreview"));
const HtmlPreview = lazy(() => import("./HtmlPreview"));
const CodeEditorPane = lazy(() => import("./CodeEditorPane"));

function isMarkdownPath(path: string): boolean {
  const lower = path.toLowerCase();
  return (
    lower.endsWith(".md") ||
    lower.endsWith(".mdx") ||
    lower.endsWith(".markdown")
  );
}

function isHtmlPath(path: string): boolean {
  const lower = path.toLowerCase();
  return lower.endsWith(".html") || lower.endsWith(".htm");
}

const button =
  "inline-flex min-h-7 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded px-2 text-meta text-theme-muted hover:bg-theme-hover hover:text-theme-text disabled:cursor-default disabled:opacity-60";
export const CodeReaderView: Component<{ tab: WorkspaceFileTab }> = (props) => {
  const [finding, setFinding] = createSignal(false);
  const [query, setQuery] = createSignal("");
  const [matchIndex, setMatchIndex] = createSignal(0);
  const isMarkdown = () => isMarkdownPath(props.tab.relPath);
  const isHtml = () => isHtmlPath(props.tab.relPath);
  const canPreview = () => isMarkdown() || isHtml();
  const [viewMode, setViewMode] = createSignal<"preview" | "source">(
    isMarkdownPath(props.tab.relPath) || isHtmlPath(props.tab.relPath)
      ? "preview"
      : "source",
  );
  const [isEditing, setIsEditing] = createSignal(false);
  const [draftContent, setDraftContent] = createSignal("");
  const [isSaving, setIsSaving] = createSignal(false);
  const [saveStatus, setSaveStatus] = createSignal("");
  const [saveError, setSaveError] = createSignal("");
  let saveStatusTimer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(saveStatusTimer));
  let findInput: HTMLInputElement | undefined;
  let findButton: HTMLButtonElement | undefined;
  const readError = () => {
    const state = explorerStore.fileState(props.tab.id);
    return state?.status === "error" ? state.message : undefined;
  };
  const file = () => {
    const state = explorerStore.fileState(props.tab.id);
    return state?.status === "ready" ? state.data : undefined;
  };
  const [highlightedLine, setHighlightedLine] = createSignal<
    number | undefined
  >();

  createEffect(() => {
    const repoPath = props.tab.repoPath;
    const relPath = props.tab.relPath;
    if (!explorerStore.fileState(props.tab.id)) {
      void explorerStore.ensureFileLoaded(repoPath, relPath);
    }
  });

  createEffect(() => {
    const target = explorerStore.targetLine();
    if (target && target.tabId === props.tab.id) {
      setHighlightedLine(Math.max(0, target.line - 1));
    }
  });
  const readable = () => {
    const result = file();
    return result && !result.isBinary && !result.isTruncated;
  };
  const isDirty = () =>
    isEditing() && draftContent() !== (file()?.content ?? "");
  const lsp = useEditorLsp({
    repoPath: () => props.tab.repoPath,
    relPath: () => props.tab.relPath,
    isEditing,
    content: draftContent,
  });
  const lspErrorCount = createMemo(
    () => lsp.diagnostics().filter((d) => d.severity === "error").length,
  );
  const lspWarningCount = createMemo(
    () => lsp.diagnostics().filter((d) => d.severity === "warning").length,
  );

  const startEditing = () => {
    const current = file();
    if (!current || current.isBinary || current.isTruncated) return;
    setDraftContent(current.content ?? "");
    setSaveError("");
    setSaveStatus("");
    setIsEditing(true);
    setFinding(false);
  };

  const cancelEditing = () => {
    setIsEditing(false);
    setSaveError("");
  };

  const saveEditing = async () => {
    if (!isEditing() || isSaving() || !isDirty()) return;
    setIsSaving(true);
    setSaveError("");
    setSaveStatus("");
    try {
      await explorerStore.saveFile(
        props.tab.repoPath,
        props.tab.relPath,
        draftContent(),
      );
      void repoStore.refreshRepo(props.tab.repoPath);
      setSaveStatus("Saved");
      clearTimeout(saveStatusTimer);
      saveStatusTimer = setTimeout(() => setSaveStatus(""), 2000);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSaving(false);
    }
  };

  createEffect(() => {
    if (readable() && explorerStore.pendingEditTabId() === props.tab.id) {
      explorerStore.clearPendingEdit(props.tab.id);
      startEditing();
    }
  });
  const lines = createMemo(() => {
    const result = file();
    if (!result?.content) return [];
    return result.content.split(/\r?\n/).slice(0, result.lineCount);
  });
  const matches = createMemo(() => {
    const needle = query().toLowerCase();
    if (!needle) return [];
    const result: number[] = [];
    lines().forEach((line, index) => {
      if (line.toLowerCase().includes(needle)) result.push(index);
    });
    return result;
  });

  function openFind() {
    setFinding(true);
    findInput?.focus();
    findInput?.select();
  }

  function closeFind() {
    setFinding(false);
    setQuery("");
    setMatchIndex(0);
    findButton?.focus();
  }

  function stepMatch(step: number) {
    const count = matches().length;
    if (count) setMatchIndex((current) => (current + step + count) % count);
  }

  onMount(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        !readable() ||
        isEditing() ||
        explorerStore.quickOpenVisible() ||
        (event.target instanceof Element &&
          event.target.closest('[role="dialog"]'))
      )
        return;
      if (
        (event.ctrlKey || event.metaKey) &&
        !event.altKey &&
        !event.shiftKey &&
        event.key.toLowerCase() === "f"
      ) {
        event.preventDefault();
        openFind();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    onCleanup(() => window.removeEventListener("keydown", onKeyDown));
  });

  return (
    <section aria-label="Code reader" class="flex min-h-0 flex-1 flex-col">
      <CodeReaderToolbar
        tab={props.tab}
        finding={finding()}
        canFind={Boolean(readable()) && !isEditing()}
        canEdit={Boolean(readable())}
        isEditing={isEditing()}
        isDirty={isDirty()}
        isSaving={isSaving()}
        saveStatus={saveStatus()}
        saveError={saveError()}
        onStartEdit={startEditing}
        onSaveEdit={() => void saveEditing()}
        onCancelEdit={cancelEditing}
        lspStatus={lsp.status()}
        lspEnabled={lsp.enabled()}
        lspBusy={lsp.busy()}
        lspError={lsp.error()}
        lspErrorCount={lspErrorCount()}
        lspWarningCount={lspWarningCount()}
        onToggleLsp={() => void lsp.toggle()}
        isMarkdown={canPreview()}
        previewLabel={isHtml() ? "HTML" : "Markdown"}
        viewMode={viewMode()}
        onViewModeChange={setViewMode}
        findButtonRef={(element) => {
          findButton = element;
        }}
        onFind={() => {
          if (isMarkdown() && viewMode() === "preview") {
            setViewMode("source");
          }
          openFind();
        }}
      />
      <Show when={finding() && readable()}>
        <div
          role="search"
          aria-label="Find in file"
          class="flex shrink-0 flex-wrap items-center gap-2 border-b border-theme-border bg-theme-surface px-3 py-1.5"
        >
          <label class="flex min-w-0 items-center gap-2 text-meta">
            Find
            <input
              ref={findInput}
              type="text"
              value={query()}
              spellcheck={false}
              class="min-h-7 w-40 min-w-0 rounded border border-theme-control-border bg-theme-canvas px-2 text-row"
              onInput={(event) => {
                setQuery(event.currentTarget.value);
                setMatchIndex(0);
              }}
              onKeyDown={(event) => {
                if (event.isComposing) return;
                if (event.key === "Escape" || event.key === "Enter")
                  event.preventDefault();
                if (event.key === "Escape") closeFind();
                if (event.key === "Enter") stepMatch(event.shiftKey ? -1 : 1);
              }}
            />
          </label>
          <span role="status" class="text-meta tabular-nums text-theme-muted">
            {matches().length
              ? `${matchIndex() + 1} of ${matches().length} matching lines`
              : query()
                ? "No matches"
                : ""}
          </span>
          <button
            type="button"
            class={button}
            aria-label="Previous match"
            disabled={!matches().length}
            onClick={() => stepMatch(-1)}
          >
            <ArrowUp class="size-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            class={button}
            aria-label="Next match"
            disabled={!matches().length}
            onClick={() => stepMatch(1)}
          >
            <ArrowDown class="size-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            class={button}
            aria-label="Close find"
            onClick={closeFind}
          >
            <X class="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </Show>
      <Switch
        fallback={
          <p role="status" class="px-4 py-3 text-row text-theme-muted">
            Loading file…
          </p>
        }
      >
        <Match when={readError()}>
          {(message) => (
            <div class="m-4 self-start rounded border border-theme-border bg-theme-surface p-3 text-row">
              <p role="alert" class="break-words text-theme-deleted">
                Could not read file. {message()}
              </p>
              <button
                type="button"
                class={`${button} mt-1 !text-theme-accent`}
                onClick={() =>
                  void explorerStore.openFile(
                    props.tab.repoPath,
                    props.tab.relPath,
                  )
                }
              >
                Retry
              </button>
            </div>
          )}
        </Match>
        <Match when={isHtml() && viewMode() === "preview" && file() && !file()?.isBinary && !isEditing()}>
          <Suspense
            fallback={
              <p role="status" class="px-4 py-3 text-row text-theme-muted">
                Loading HTML preview…
              </p>
            }
          >
            <HtmlPreview
              content={file()?.content ?? ""}
              repoPath={props.tab.repoPath}
              relPath={props.tab.relPath}
              useAssetUrl={Boolean(file()?.isTruncated)}
            />
          </Suspense>
        </Match>
        <Match when={file()?.isBinary || file()?.isTruncated}>
          <div
            role="status"
            class="m-4 flex items-start gap-3 self-start rounded border border-theme-border bg-theme-surface p-3"
          >
            <FileWarning
              class="mt-0.5 size-4 shrink-0 text-theme-modified"
              aria-hidden="true"
            />
            <div>
              <p class="text-section">
                {file()?.isTruncated
                  ? "File exceeds the 1 MiB preview limit"
                  : "Binary file"}
              </p>
              <p class="mt-0.5 text-meta text-theme-muted">
                Open it in an external editor to view its contents.
              </p>
            </div>
          </div>
        </Match>
        <Match when={readable()}>
          <Show
            when={!isEditing()}
            fallback={
              <Suspense
                fallback={
                  <p role="status" class="px-4 py-3 text-row text-theme-muted">
                    Loading editor…
                  </p>
                }
              >
                <CodeEditorPane
                  value={draftContent()}
                  filePath={props.tab.relPath}
                  onChange={setDraftContent}
                  onSave={() => void saveEditing()}
                  disabled={isSaving()}
                  diagnostics={lsp.enabled() ? lsp.diagnostics() : undefined}
                  onHover={lsp.enabled() ? lsp.onHover : undefined}
                  onComplete={lsp.enabled() ? lsp.onComplete : undefined}
                  onDefinition={lsp.enabled() ? lsp.onDefinition : undefined}
                />
              </Suspense>
            }
          >
            <Show
              when={canPreview() && viewMode() === "preview"}
              fallback={
                <CodeReaderLines
                  lines={lines()}
                  path={props.tab.relPath}
                  matches={matches()}
                  activeLine={
                    matches().length > 0
                      ? matches()[matchIndex()]
                      : highlightedLine()
                  }
                />
              }
            >
              <Show
                when={isHtml()}
                fallback={
                  <Suspense
                    fallback={
                      <p
                        role="status"
                        class="px-4 py-3 text-row text-theme-muted"
                      >
                        Rendering Markdown preview…
                      </p>
                    }
                  >
                    <MarkdownPreview
                      content={file()?.content ?? ""}
                      repoPath={props.tab.repoPath}
                      baseFilePath={props.tab.relPath}
                    />
                  </Suspense>
                }
              >
                <Suspense
                  fallback={
                    <p role="status" class="px-4 py-3 text-row text-theme-muted">
                      Loading HTML preview…
                    </p>
                  }
                >
                  <HtmlPreview
                    content={file()?.content ?? ""}
                    repoPath={props.tab.repoPath}
                    relPath={props.tab.relPath}
                  />
                </Suspense>
              </Show>
            </Show>
          </Show>
        </Match>
      </Switch>
    </section>
  );
};
