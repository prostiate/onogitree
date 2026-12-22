import {
  ClipboardCopy,
  ExternalLink,
  Eye,
  FileCode,
  Pencil,
  Save,
  Search,
  WrapText,
  X,
} from "../../icons";
import { createSignal, Show, type Component } from "solid-js";
import { explorerBridge } from "../../services/explorerBridge";
import type { LspServerStatus } from "../../services/lspBridge";
import { repoStore } from "../../store/repoStore";
import { settingsStore } from "../../store/settingsStore";
import type { WorkspaceFileTab } from "../../store/workspaceStore";
import { RepoHistoryPill } from "../history/RepoHistoryPill";

interface CodeReaderToolbarProps {
  tab: WorkspaceFileTab;
  finding: boolean;
  canFind: boolean;
  canEdit?: boolean;
  isEditing?: boolean;
  isDirty?: boolean;
  isSaving?: boolean;
  saveStatus?: string;
  saveError?: string;
  onStartEdit?: () => void;
  onSaveEdit?: () => void;
  onCancelEdit?: () => void;
  lspStatus?: LspServerStatus | null;
  lspEnabled?: boolean;
  lspBusy?: boolean;
  lspError?: string;
  lspErrorCount?: number;
  lspWarningCount?: number;
  onToggleLsp?: () => void;
  isMarkdown?: boolean;
  previewLabel?: string;
  viewMode?: "preview" | "source";
  onViewModeChange?: (mode: "preview" | "source") => void;
  findButtonRef: (element: HTMLButtonElement) => void;
  onFind: () => void;
}

const button =
  "inline-flex min-h-7 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded px-2 text-meta text-theme-muted hover:bg-theme-hover hover:text-theme-text disabled:cursor-default disabled:opacity-60";
const editors = [
  { value: "code", label: "VS Code" },
  { value: "code-insiders", label: "VS Code Insiders" },
  { value: "cursor", label: "Cursor" },
  { value: "zed", label: "Zed" },
  { value: "nvim", label: "Neovim" },
];

export const CodeReaderToolbar: Component<CodeReaderToolbarProps> = (props) => {
  const [status, setStatus] = createSignal("");
  const [actionError, setActionError] = createSignal("");
  const [editor, setEditor] = createSignal("code");
  async function copyPath() {
    const root = props.tab.repoPath;
    const separator = root.includes("\\") && !root.includes("/") ? "\\" : "/";
    const relative =
      separator === "\\"
        ? props.tab.relPath.replaceAll("/", "\\")
        : props.tab.relPath;
    const fullPath = root.endsWith(separator)
      ? root + relative
      : root + separator + relative;
    setStatus("");
    setActionError("");
    try {
      await navigator.clipboard.writeText(fullPath);
      setStatus("Path copied");
    } catch {
      setActionError("Could not copy the file path.");
    }
  }

  async function openEditor() {
    setStatus("");
    setActionError("");
    try {
      await explorerBridge.openFileInExternalEditor(
        props.tab.repoPath,
        props.tab.relPath,
        editor(),
      );
      setStatus("Sent to external editor");
    } catch (error) {
      setActionError(
        `Could not open the file in the selected editor. ${String(error)}`,
      );
    }
  }

  return (
    <>
      <header class="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-theme-border bg-theme-surface px-3 py-1.5">
        <div class="flex min-w-0 flex-1 basis-48 items-center gap-2">
          <span class="max-w-[40%] min-w-0 shrink-0">
            <RepoHistoryPill
              path={props.tab.repoPath}
              name={
                repoStore
                  .repositories()
                  .find((repo) => repo.path === props.tab.repoPath)?.name ??
                props.tab.repoPath
              }
            />
          </span>
          <span class="min-w-0 truncate text-row" title={props.tab.relPath}>
            {props.tab.relPath}
          </span>
          <Show when={props.isDirty}>
            <span
              class="size-2 shrink-0 rounded-full bg-theme-modified"
              title="Unsaved changes"
              aria-label="Unsaved changes"
            />
          </Show>
        </div>
        <div class="flex flex-wrap items-center gap-1">
          <Show
            when={props.isEditing}
            fallback={
              <Show when={props.canEdit && props.onStartEdit}>
                <button
                  type="button"
                  onClick={props.onStartEdit}
                  title="Edit file inline"
                  class="mr-1 inline-flex min-h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded border border-theme-control-border bg-theme-elevated px-2 text-meta font-medium text-theme-text hover:bg-theme-hover"
                >
                  <Pencil class="size-3.5" aria-hidden="true" />
                  <span>Edit</span>
                </button>
              </Show>
            }
          >
            <button
              type="button"
              disabled={props.isSaving || !props.isDirty}
              onClick={props.onSaveEdit}
              title="Save file (Ctrl+S)"
              class="inline-flex min-h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded bg-theme-accent px-2.5 text-meta font-semibold text-theme-on-accent hover:opacity-90 disabled:cursor-default disabled:opacity-50"
            >
              <Save class="size-3.5" aria-hidden="true" />
              <span>{props.isSaving ? "Saving…" : "Save"}</span>
            </button>
            <button
              type="button"
              disabled={props.isSaving}
              onClick={props.onCancelEdit}
              title="Exit edit mode"
              class="mr-1 inline-flex min-h-7 shrink-0 cursor-pointer items-center gap-1 rounded border border-theme-control-border bg-theme-elevated px-2 text-meta text-theme-muted hover:bg-theme-hover hover:text-theme-text disabled:opacity-50"
            >
              <X class="size-3.5" aria-hidden="true" />
              <span>{props.isDirty ? "Discard" : "Done"}</span>
            </button>
            <Show when={props.lspStatus?.serverName && props.onToggleLsp}>
              <button
                type="button"
                disabled={props.lspBusy}
                onClick={props.onToggleLsp}
                title={
                  props.lspEnabled
                    ? `Stop ${props.lspStatus?.serverName} (reclaim RAM)`
                    : props.lspStatus?.available
                      ? `Start on-demand ${props.lspStatus?.serverName} (hover, completions, F12, diagnostics)`
                      : `${props.lspStatus?.serverName} not found in PATH — install with: ${props.lspStatus?.installHint}`
                }
                class={`mr-1 inline-flex min-h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded border px-2 text-meta transition-colors disabled:opacity-50 ${
                  props.lspEnabled
                    ? "border-theme-added/40 bg-theme-added/10 text-theme-added"
                    : "border-theme-control-border bg-theme-elevated text-theme-muted hover:bg-theme-hover hover:text-theme-text"
                }`}
              >
                <span
                  class={`size-1.5 rounded-full ${
                    props.lspEnabled
                      ? "bg-theme-added"
                      : props.lspStatus?.available
                        ? "bg-theme-muted"
                        : "bg-theme-modified"
                  }`}
                />
                <span>
                  {props.lspBusy
                    ? "LSP…"
                    : props.lspEnabled
                      ? `LSP: ${props.lspStatus?.serverName}`
                      : `Enable LSP (${props.lspStatus?.serverName})`}
                </span>
                <Show
                  when={
                    props.lspEnabled &&
                    ((props.lspErrorCount ?? 0) > 0 ||
                      (props.lspWarningCount ?? 0) > 0)
                  }
                >
                  <span class="font-mono text-[11px] tabular-nums">
                    {(props.lspErrorCount ?? 0) > 0
                      ? `${props.lspErrorCount}E`
                      : ""}
                    {(props.lspErrorCount ?? 0) > 0 &&
                    (props.lspWarningCount ?? 0) > 0
                      ? " "
                      : ""}
                    {(props.lspWarningCount ?? 0) > 0
                      ? `${props.lspWarningCount}W`
                      : ""}
                  </span>
                </Show>
              </button>
            </Show>
          </Show>
          <Show when={props.isMarkdown && props.onViewModeChange && !props.isEditing}>
            <div
              role="group"
              aria-label={`${props.previewLabel ?? "Document"} view mode`}
              class="mr-1 inline-flex items-center gap-0.5 rounded border border-theme-control-border bg-theme-canvas p-0.5"
            >
              <button
                type="button"
                aria-pressed={props.viewMode === "preview"}
                onClick={() => props.onViewModeChange?.("preview")}
                title={
                  props.previewLabel === "HTML"
                    ? "Sandboxed HTML preview"
                    : "Formatted Markdown preview (with Mermaid & Math)"
                }
                class="inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-meta cursor-pointer text-theme-muted hover:bg-theme-hover hover:text-theme-text aria-pressed:bg-theme-accent-soft aria-pressed:text-theme-accent"
              >
                <Eye class="size-3.5" aria-hidden="true" />
                <span>Preview</span>
              </button>
              <button
                type="button"
                aria-pressed={props.viewMode === "source"}
                onClick={() => props.onViewModeChange?.("source")}
                title="Raw Markdown source"
                class="inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-meta cursor-pointer text-theme-muted hover:bg-theme-hover hover:text-theme-text aria-pressed:bg-theme-accent-soft aria-pressed:text-theme-accent"
              >
                <FileCode class="size-3.5" aria-hidden="true" />
                <span>Source</span>
              </button>
            </div>
          </Show>
          <button
            ref={props.findButtonRef}
            type="button"
            class={button}
            aria-label="Find in file"
            aria-keyshortcuts="Control+f Meta+f"
            title="Find in file (Ctrl+F)"
            aria-expanded={props.finding}
            disabled={!props.canFind}
            onClick={props.onFind}
          >
            <Search class="size-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            class={button}
            classList={{
              "bg-theme-accent-soft !text-theme-text":
                settingsStore.settings().wordWrap,
            }}
            aria-label="Word wrap"
            aria-pressed={settingsStore.settings().wordWrap}
            title="Word wrap"
            disabled={!props.canFind}
            onClick={() =>
              settingsStore.updateSetting(
                "wordWrap",
                !settingsStore.settings().wordWrap,
              )
            }
          >
            <WrapText class="size-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            class={button}
            aria-label="Copy path"
            title="Copy absolute path"
            onClick={() => void copyPath()}
          >
            <ClipboardCopy class="size-3.5" aria-hidden="true" />
          </button>
          <label class="ml-1 flex items-center gap-1.5 text-meta text-theme-muted">
            Editor
            <select
              class="min-h-7 max-w-32 cursor-pointer rounded border border-theme-control-border bg-theme-canvas px-1.5 text-theme-text"
              value={editor()}
              onChange={(event) => setEditor(event.currentTarget.value)}
            >
              {editors.map((choice) => (
                <option value={choice.value}>{choice.label}</option>
              ))}
            </select>
          </label>
          <button
            type="button"
            class={`${button} border border-theme-control-border !text-theme-text`}
            onClick={() => void openEditor()}
          >
            <ExternalLink class="size-3.5" aria-hidden="true" /> Open in
            External Editor
          </button>
        </div>
      </header>
      <Show when={status() || props.saveStatus}>
        <p role="status" class="px-3 py-1 text-meta text-theme-muted">
          {props.saveStatus || status()}
        </p>
      </Show>
      <Show when={actionError() || props.saveError || props.lspError}>
        <p
          role="alert"
          class="break-words px-3 py-1 text-meta text-theme-deleted"
        >
          {props.saveError || props.lspError || actionError()}
        </p>
      </Show>
    </>
  );
};
