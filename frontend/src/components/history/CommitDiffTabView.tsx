import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  Show,
  type Component,
} from "solid-js";
import {
  AlignJustify,
  ChevronsDownUp,
  ChevronsUpDown,
  Columns2,
  FolderTree,
  List,
  PanelLeft,
  Search,
} from "lucide-solid";
import { WailsBridge } from "../../services/wailsBridge";
import { settingsStore } from "../../store/settingsStore";
import type { WorkspaceCommitDiffTab } from "../../store/workspaceStore";
import type { CommitDetail, CommitFileChange } from "../../types/git";
import { buildGenericTree, type GenericTreeNode } from "../../utils/fileTree";
import { FileIcon } from "../common/FileIcon";
import { GenericFileTree } from "../common/GenericFileTree";
import { SearchableSelect } from "../common/SearchableSelect";
import { DiffViewer } from "../repository/DiffViewer";
import { RepoHistoryPill } from "./RepoHistoryPill";

const COMMIT_TREE_WIDTH_KEY = "onogitree_commit_tree_width_v1";
const DEFAULT_TREE_WIDTH = 256;

function loadTreeWidth(): number {
  try {
    const val = Number(localStorage.getItem(COMMIT_TREE_WIDTH_KEY));
    return Number.isFinite(val) && val >= 160 ? val : DEFAULT_TREE_WIDTH;
  } catch {
    return DEFAULT_TREE_WIDTH;
  }
}

interface CommitDiffTabViewProps {
  tab: WorkspaceCommitDiffTab;
}

export const CommitDiffTabView: Component<CommitDiffTabViewProps> = (props) => {
  const [detail, setDetail] = createSignal<CommitDetail | null>(null);
  const [error, setError] = createSignal<string | null>(null);
  const [filePath, setFilePath] = createSignal<string>("__ALL__");
  const [searchQuery, setSearchQuery] = createSignal("");
  const [allCollapsed, setAllCollapsed] = createSignal(false);
  const [collapseSignal, setCollapseSignal] = createSignal<{
    collapsed: boolean;
    seq: number;
  } | null>(null);
  const [showFileTree, setShowFileTree] = createSignal(false);
  const [treeWidth, setTreeWidth] = createSignal(loadTreeWidth());
  const [treeViewMode, setTreeViewMode] = createSignal<"tree" | "list">("tree");
  const [collapsedFolders, setCollapsedFolders] = createSignal<Set<string>>(
    new Set(),
  );
  let collapseSeq = 0;
  let treeDrag: { startX: number; startWidth: number } | undefined;

  const handleTreeMouseMove = (e: MouseEvent) => {
    if (!treeDrag) return;
    const next = Math.max(
      160,
      Math.min(640, treeDrag.startWidth + (e.clientX - treeDrag.startX)),
    );
    setTreeWidth(next);
    try {
      localStorage.setItem(COMMIT_TREE_WIDTH_KEY, String(Math.round(next)));
    } catch {
      // ignore
    }
  };
  const handleTreeMouseUp = () => {
    treeDrag = undefined;
  };
  window.addEventListener("mousemove", handleTreeMouseMove);
  window.addEventListener("mouseup", handleTreeMouseUp);
  onCleanup(() => {
    window.removeEventListener("mousemove", handleTreeMouseMove);
    window.removeEventListener("mouseup", handleTreeMouseUp);
  });

  createEffect(() => {
    const { repoPath, hash } = props.tab;
    let cancelled = false;
    setDetail(null);
    setError(null);
    setFilePath("__ALL__");
    setSearchQuery("");
    setAllCollapsed(false);
    setCollapsedFolders(new Set<string>());

    void WailsBridge.getCommitDetails(repoPath, hash)
      .then((result) => {
        if (cancelled) return;
        if (result) {
          setDetail(result);
        } else {
          setError("Commit details are unavailable.");
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? err.message
            : typeof err === "string"
              ? err
              : "Failed to load commit details.",
        );
      });

    return () => {
      cancelled = true;
    };
  });

  const files = createMemo(() => detail()?.files ?? []);
  const fileTree = createMemo(() => buildGenericTree(files()));
  const allTreeFolderIds = createMemo(() => {
    const ids: string[] = [];
    const walk = (nodes: GenericTreeNode<CommitFileChange>[]) => {
      for (const n of nodes) {
        if (n.isFolder) {
          ids.push(n.id);
          walk(n.children);
        }
      }
    };
    walk(fileTree());
    return ids;
  });
  const isAllFoldersCollapsed = createMemo(() => {
    const ids = allTreeFolderIds();
    return ids.length > 0 && ids.every((id) => collapsedFolders().has(id));
  });
  const toggleAllTreeFolders = () => {
    if (isAllFoldersCollapsed()) {
      setCollapsedFolders(new Set<string>());
    } else {
      setCollapsedFolders(new Set(allTreeFolderIds()));
    }
  };

  const fileOptions = createMemo(() => [
    { value: "__ALL__", label: `All changed files (${files().length})` },
    ...files().map((file) => ({ value: file.path, label: file.path })),
  ]);

  const toggleCollapseAll = () => {
    const next = !allCollapsed();
    setAllCollapsed(next);
    setCollapseSignal({ collapsed: next, seq: ++collapseSeq });
  };

  const toggleFolder = (folderId: string) => {
    setCollapsedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) next.delete(folderId);
      else next.add(folderId);
      return next;
    });
  };

  const target = createMemo(() => ({
    repoPath: props.tab.repoPath,
    commitHash: props.tab.hash,
    filePath: filePath(),
    staged: false,
  }));

  return (
    <div class="flex min-h-0 flex-1 flex-col overflow-hidden bg-theme-canvas">
      {/* Header */}
      <div class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-theme-border bg-theme-surface px-3 py-2">
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
            <RepoHistoryPill
              path={props.tab.repoPath}
              name={props.tab.repoName}
            />
            <code class="text-meta text-theme-muted" title={props.tab.hash}>
              {props.tab.shortHash}
            </code>
            <Show when={detail()?.authorName}>
              {(author) => (
                <span class="text-meta text-theme-muted">
                  · {author()} · {detail()?.relativeDate || detail()?.date}
                </span>
              )}
            </Show>
          </div>
          <p class="truncate text-row font-medium" title={props.tab.subject}>
            {props.tab.subject || "(No commit message)"}
          </p>
        </div>

        {/* Controls: File Tree toggle, Search in diff, Searchable File dropdown, Expand/Collapse All */}
        <div class="flex flex-wrap items-center gap-1.5 text-meta">
          <button
            type="button"
            aria-pressed={showFileTree()}
            onClick={() => setShowFileTree((v) => !v)}
            title="Toggle changed files sidebar"
            aria-label="Toggle changed files sidebar"
            class="p-1.5 rounded border border-theme-control-border bg-theme-canvas text-theme-muted hover:bg-theme-hover hover:text-theme-text aria-pressed:bg-theme-accent-soft aria-pressed:text-theme-accent cursor-pointer"
          >
            <PanelLeft class="size-3.5" aria-hidden="true" />
          </button>

          <label class="flex w-40 sm:w-48 items-center gap-1.5 rounded border border-theme-control-border bg-theme-canvas px-2 py-1 focus-within:border-theme-accent">
            <Search
              class="size-3.5 shrink-0 text-theme-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery()}
              onInput={(e) => setSearchQuery(e.currentTarget.value)}
              placeholder="Search diff…"
              aria-label="Search inside commit diff"
              class="min-w-0 flex-1 bg-transparent text-meta text-theme-text placeholder:text-theme-muted focus:outline-none"
            />
          </label>

          <Show
            when={detail()}
            fallback={
              <Show
                when={error()}
                fallback={
                  <span role="status" class="text-theme-muted">
                    Loading files…
                  </span>
                }
              >
                {(err) => (
                  <span role="alert" class="text-theme-deleted" title={err()}>
                    {err()}
                  </span>
                )}
              </Show>
            }
          >
            <SearchableSelect
              ariaLabel="Commit files"
              class="w-52"
              options={fileOptions()}
              value={filePath()}
              onChange={(val) => setFilePath(val)}
            />
          </Show>

          <div
            role="group"
            aria-label="Diff layout"
            class="flex items-center gap-0.5 rounded border border-theme-control-border bg-theme-canvas p-0.5"
          >
            <button
              type="button"
              aria-pressed={
                (settingsStore.settings().diffViewLayout || "inline") ===
                "inline"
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

          <button
            type="button"
            onClick={toggleCollapseAll}
            title={
              allCollapsed() ? "Expand all files" : "Collapse all files"
            }
            aria-label={
              allCollapsed() ? "Expand all files" : "Collapse all files"
            }
            class="p-1.5 rounded border border-theme-control-border bg-theme-canvas text-theme-muted hover:bg-theme-hover hover:text-theme-text cursor-pointer"
          >
            <Show
              when={allCollapsed()}
              fallback={<ChevronsDownUp class="size-3.5" aria-hidden="true" />}
            >
              <ChevronsUpDown class="size-3.5" aria-hidden="true" />
            </Show>
          </button>
        </div>
      </div>

      {/* Body: Optional GitHub-style Changed Files Tree/List Sidebar + DiffViewer */}
      <div class="flex min-h-0 flex-1 overflow-hidden">
        <Show when={showFileTree() && detail()}>
          <aside
            aria-label="Commit changed files"
            style={{ width: `${treeWidth()}px` }}
            class="shrink-0 border-r border-theme-border bg-theme-surface flex flex-col overflow-hidden select-none"
          >
            <div class="flex items-center justify-between gap-1 border-b border-theme-border px-2.5 py-1.5 text-meta">
              <button
                type="button"
                onClick={() => setFilePath("__ALL__")}
                title="Show all changed files"
                class={`truncate font-semibold cursor-pointer hover:text-theme-accent ${
                  filePath() === "__ALL__"
                    ? "text-theme-accent"
                    : "text-theme-text"
                }`}
              >
                All files ({files().length})
              </button>
              <Show when={filePath() !== "__ALL__"}>
                <button
                  type="button"
                  onClick={() => setFilePath("__ALL__")}
                  title="Clear file filter and show all diffs"
                  class="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium bg-theme-accent-soft text-theme-accent hover:opacity-90 cursor-pointer"
                >
                  Show all
                </button>
              </Show>
              <div class="flex items-center gap-0.5 shrink-0">
                <Show when={treeViewMode() === "tree" && allTreeFolderIds().length > 0}>
                  <button
                    type="button"
                    onClick={toggleAllTreeFolders}
                    title={
                      isAllFoldersCollapsed()
                        ? "Expand all folders"
                        : "Collapse all folders"
                    }
                    aria-label={
                      isAllFoldersCollapsed()
                        ? "Expand all folders"
                        : "Collapse all folders"
                    }
                    class="p-1 rounded text-theme-muted hover:bg-theme-hover hover:text-theme-text cursor-pointer"
                  >
                    <Show
                      when={isAllFoldersCollapsed()}
                      fallback={<ChevronsDownUp class="size-3.5" />}
                    >
                      <ChevronsUpDown class="size-3.5" />
                    </Show>
                  </button>
                </Show>
                <button
                  type="button"
                  onClick={() =>
                    setTreeViewMode((m) => (m === "tree" ? "list" : "tree"))
                  }
                  title={
                    treeViewMode() === "tree"
                      ? "Switch to flat list"
                      : "Switch to folder tree"
                  }
                  aria-label="Toggle file tree or list view"
                  class="p-1 rounded text-theme-muted hover:bg-theme-hover hover:text-theme-text cursor-pointer"
                >
                  <Show
                    when={treeViewMode() === "tree"}
                    fallback={<FolderTree class="size-3.5" />}
                  >
                    <List class="size-3.5" />
                  </Show>
                </button>
              </div>
            </div>

            <div class="min-h-0 flex-1 overflow-auto p-1">
              <Show
                when={treeViewMode() === "tree"}
                fallback={
                  <For each={files()}>
                    {(file) => (
                      <button
                        type="button"
                        onClick={() =>
                          setFilePath(
                            filePath() === file.path ? "__ALL__" : file.path,
                          )
                        }
                        title={
                          filePath() === file.path
                            ? `${file.path} (Click again to show all diffs)`
                            : file.path
                        }
                        class={`flex w-full items-center gap-1.5 rounded px-2 py-1 text-left font-mono text-[11px] hover:bg-theme-hover cursor-pointer ${
                          filePath() === file.path
                            ? "bg-theme-accent-soft text-theme-text font-semibold"
                            : "text-theme-text"
                        }`}
                      >
                        <FileIcon filePath={file.path} size={13} class="shrink-0" />
                        <span class="truncate flex-1">{file.path}</span>
                        <span class="shrink-0 tabular-nums text-[10px] text-theme-added">
                          +{file.additions}
                        </span>
                        <span class="shrink-0 tabular-nums text-[10px] text-theme-deleted">
                          -{file.deletions}
                        </span>
                      </button>
                    )}
                  </For>
                }
              >
                <GenericFileTree<CommitFileChange>
                  nodes={fileTree()}
                  isExpanded={(id) => !collapsedFolders().has(id)}
                  onToggleFolder={toggleFolder}
                  renderItem={(file, node, depth) => (
                    <button
                      type="button"
                      onClick={() =>
                        setFilePath(
                          filePath() === file.path ? "__ALL__" : file.path,
                        )
                      }
                      title={
                        filePath() === file.path
                          ? `${file.path} (Click again to show all diffs)`
                          : file.path
                      }
                      style={{ "padding-left": `${8 + depth * 12}px` }}
                      class={`flex w-full items-center gap-1.5 rounded py-1 pr-2 text-left font-mono text-[11px] hover:bg-theme-hover cursor-pointer ${
                        filePath() === file.path
                          ? "bg-theme-accent-soft text-theme-text font-semibold"
                          : "text-theme-text"
                      }`}
                    >
                      <FileIcon filePath={file.path} size={13} class="shrink-0" />
                      <span class="truncate flex-1">{node.name}</span>
                      <span class="shrink-0 tabular-nums text-[10px] text-theme-added">
                        +{file.additions}
                      </span>
                      <span class="shrink-0 tabular-nums text-[10px] text-theme-deleted">
                        -{file.deletions}
                      </span>
                    </button>
                  )}
                />
              </Show>
            </div>
          </aside>
          <div
            onMouseDown={(e) => {
              treeDrag = { startX: e.clientX, startWidth: treeWidth() };
            }}
            onDblClick={() => {
              setTreeWidth(DEFAULT_TREE_WIDTH);
              try {
                localStorage.setItem(
                  COMMIT_TREE_WIDTH_KEY,
                  String(DEFAULT_TREE_WIDTH),
                );
              } catch {
                // ignore
              }
            }}
            class="w-1 hover:w-1.5 bg-transparent hover:bg-theme-accent cursor-col-resize z-10 flex-shrink-0"
            title="Drag to resize file explorer (Double-click to reset)"
          />
        </Show>

        <DiffViewer
          target={target()}
          embedded
          searchQuery={searchQuery()}
          collapseSignal={collapseSignal()}
        />
      </div>
    </div>
  );
};
