import { batch, createSignal } from "solid-js";
import { createStore, produce } from "solid-js/store";
import { explorerBridge } from "../services/explorerBridge";
import type {
  FileContentResult,
  FileEntry,
  IndexedFile,
} from "../types/explorer";
import { ancestorDirs, matchFileRank } from "../utils/pathHelpers";
import { workspaceStore } from "./workspaceStore";

type LoadState<T> =
  | { status: "loading" }
  | { status: "ready"; data: T }
  | { status: "error"; message: string };

type ExplorerBridge = Pick<
  typeof explorerBridge,
  "listRepoDirectory" | "readRepoFile" | "indexWorkspaceFiles"
> & Partial<Pick<typeof explorerBridge, "writeRepoFile" | "createRepoFile" | "createRepoDirectory" | "renameRepoPath" | "deleteRepoPath">>;
type ExplorerWorkspace = Pick<typeof workspaceStore, "openTab" | "activeTabId"> &
  Partial<Pick<typeof workspaceStore, "closeTab" | "setActiveActivity">>;

function folderKey(repoPath: string, relDir: string) {
  return `${encodeURIComponent(repoPath)}::${relDir}`;
}

export function explorerFileTabId(repoPath: string, relPath: string) {
  return `file:${JSON.stringify([repoPath, relPath])}`;
}

export function createExplorerStore(
  bridge: ExplorerBridge,
  workspace: ExplorerWorkspace,
) {
  const [showHidden, setShowHidden] = createSignal(false);
  const [expanded, setExpanded] = createStore<Record<string, boolean>>({});
  const [directories, setDirectories] = createStore<
    Record<string, LoadState<FileEntry[]> | undefined>
  >({});
  const [files, setFiles] = createStore<
    Record<string, LoadState<FileContentResult> | undefined>
  >({});
  const [fileIndex, setFileIndex] = createSignal<IndexedFile[]>([]);
  const [indexLoading, setIndexLoading] = createSignal(false);
  const [indexError, setIndexError] = createSignal<string>();
  const [quickOpenVisible, setQuickOpenVisible] = createSignal(false);
  const [pendingEditTabId, setPendingEditTabId] = createSignal<string | null>(
    null,
  );
  const [targetLine, setTargetLine] = createSignal<{
    tabId: string;
    line: number;
    seq: number;
  } | null>(null);
  const [highlightedFile, setHighlightedFile] = createSignal<{
    repoPath: string;
    relPath: string;
    seq: number;
  } | null>(null);
  let indexRequest = 0;
  let lineSeq = 0;
  let revealSeq = 0;

  function directory(repoPath: string, relDir: string) {
    const key = folderKey(repoPath, relDir);
    const state = directories[`${showHidden()}:${key}`];
    return {
      expanded: expanded[key] ?? false,
      entries: state?.status === "ready" ? state.data : undefined,
      error: state?.status === "error" ? state.message : undefined,
    };
  }

  async function loadDirectory(
    repoPath: string,
    relDir: string,
    force = false,
  ) {
    const hidden = showHidden();
    const key = `${hidden}:${folderKey(repoPath, relDir)}`;
    const state = directories[key];
    if (!force && (state?.status === "ready" || state?.status === "loading"))
      return;

    setDirectories(key, { status: "loading" });
    try {
      const data = await bridge.listRepoDirectory(repoPath, relDir, hidden);
      setDirectories(key, { status: "ready", data });
    } catch (error) {
      setDirectories(key, { status: "error", message: String(error) });
    }
  }

  function parentRelDir(relPath: string): string {
    const idx = relPath.lastIndexOf("/");
    return idx >= 0 ? relPath.slice(0, idx) : "";
  }

  async function saveFile(
    repoPath: string,
    relPath: string,
    content: string,
  ): Promise<FileContentResult> {
    if (!bridge.writeRepoFile) throw new Error("Write not supported");
    const updated = await bridge.writeRepoFile(repoPath, relPath, content);
    const id = explorerFileTabId(repoPath, relPath);
    setFiles(id, { status: "ready", data: updated });
    return updated;
  }

  async function createFile(repoPath: string, relPath: string): Promise<void> {
    if (!bridge.createRepoFile) throw new Error("Create file not supported");
    await bridge.createRepoFile(repoPath, relPath);
    const parent = parentRelDir(relPath);
    setExpanded(folderKey(repoPath, parent), true);
    await loadDirectory(repoPath, parent, true);
    const id = explorerFileTabId(repoPath, relPath);
    setPendingEditTabId(id);
    await openFile(repoPath, relPath);
  }

  async function createDirectory(
    repoPath: string,
    relPath: string,
  ): Promise<void> {
    if (!bridge.createRepoDirectory)
      throw new Error("Create folder not supported");
    await bridge.createRepoDirectory(repoPath, relPath);
    const parent = parentRelDir(relPath);
    setExpanded(folderKey(repoPath, parent), true);
    await loadDirectory(repoPath, parent, true);
    setExpanded(folderKey(repoPath, relPath), true);
    await loadDirectory(repoPath, relPath, true);
  }

  async function renamePath(
    repoPath: string,
    oldRelPath: string,
    newRelPath: string,
    isDir: boolean,
  ): Promise<void> {
    if (!bridge.renameRepoPath) throw new Error("Rename not supported");
    await bridge.renameRepoPath(repoPath, oldRelPath, newRelPath);
    const oldParent = parentRelDir(oldRelPath);
    const newParent = parentRelDir(newRelPath);
    await loadDirectory(repoPath, oldParent, true);
    if (newParent !== oldParent) {
      await loadDirectory(repoPath, newParent, true);
    }
    if (!isDir) {
      const oldId = explorerFileTabId(repoPath, oldRelPath);
      if (files[oldId]) {
        workspace.closeTab?.(oldId);
        await openFile(repoPath, newRelPath);
      }
    }
  }

  async function deletePath(
    repoPath: string,
    relPath: string,
    isDir: boolean,
  ): Promise<void> {
    if (!bridge.deleteRepoPath) throw new Error("Delete not supported");
    await bridge.deleteRepoPath(repoPath, relPath);
    await loadDirectory(repoPath, parentRelDir(relPath), true);
    if (!isDir) {
      const id = explorerFileTabId(repoPath, relPath);
      workspace.closeTab?.(id);
      setFiles(
        produce((state) => {
          delete state[id];
        }),
      );
    }
  }

  async function toggleFolder(repoPath: string, relDir: string) {
    const key = folderKey(repoPath, relDir);
    const opening = !expanded[key];
    setExpanded(key, opening);
    if (opening) await loadDirectory(repoPath, relDir);
  }

  async function expandOneLevel(repoPath: string, relDir = "") {
    const rootKey = folderKey(repoPath, relDir);
    if (!expanded[rootKey]) {
      setExpanded(rootKey, true);
      await loadDirectory(repoPath, relDir);
      return;
    }
    await loadDirectory(repoPath, relDir);
    const entries = directory(repoPath, relDir).entries ?? [];
    const subDirs = entries.filter((e) => e.isDir);
    await Promise.all(
      subDirs.map(async (dir) => {
        setExpanded(folderKey(repoPath, dir.relPath), true);
        await loadDirectory(repoPath, dir.relPath);
      }),
    );
  }

  async function expandDeep(
    repoPath: string,
    relDir = "",
    maxDepth = 5,
    maxDirs = 80,
  ) {
    const queue: { dir: string; depth: number }[] = [{ dir: relDir, depth: 0 }];
    let visited = 0;
    while (queue.length > 0 && visited < maxDirs) {
      const current = queue.shift();
      if (!current) break;
      visited++;
      setExpanded(folderKey(repoPath, current.dir), true);
      await loadDirectory(repoPath, current.dir);
      if (current.depth >= maxDepth) continue;
      const entries = directory(repoPath, current.dir).entries ?? [];
      for (const entry of entries) {
        if (entry.isDir) {
          queue.push({ dir: entry.relPath, depth: current.depth + 1 });
        }
      }
    }
  }

  function collapseFolderTree(repoPath: string, relDir = "") {
    const prefix = `${encodeURIComponent(repoPath)}::`;
    setExpanded(
      produce((state) => {
        for (const key of Object.keys(state)) {
          if (!key.startsWith(prefix)) continue;
          const sub = key.slice(prefix.length);
          if (relDir === "" || sub === relDir || sub.startsWith(`${relDir}/`)) {
            state[key] = false;
          }
        }
      }),
    );
  }

  function collapseAllRepos() {
    setExpanded(
      produce((state) => {
        for (const key of Object.keys(state)) {
          state[key] = false;
        }
      }),
    );
  }

  async function expandAllOneLevel(repoPaths: readonly string[]) {
    await Promise.all(repoPaths.map((p) => expandOneLevel(p, "")));
  }

  async function openFileAtLine(
    repoPath: string,
    relPath: string,
    line: number,
  ) {
    const id = explorerFileTabId(repoPath, relPath);
    await openFile(repoPath, relPath);
    setTargetLine({ tabId: id, line, seq: ++lineSeq });
  }

  async function loadFileContent(repoPath: string, relPath: string, skipIfReady = false) {
    const id = explorerFileTabId(repoPath, relPath);
    const cur = files[id]?.status;
    if (cur === "loading" || (skipIfReady && cur === "ready")) return;
    setFiles(id, { status: "loading" });
    const pending = files[id];
    try {
      const data = await bridge.readRepoFile(repoPath, relPath);
      if (files[id] === pending) setFiles(id, { status: "ready", data });
    } catch (error) {
      if (files[id] === pending) setFiles(id, { status: "error", message: String(error) });
    }
  }

  async function ensureFileLoaded(repoPath: string, relPath: string) {
    await loadFileContent(repoPath, relPath, true);
  }

  async function openFile(repoPath: string, relPath: string) {
    const id = explorerFileTabId(repoPath, relPath);
    const title = relPath.slice(relPath.lastIndexOf("/") + 1);
    workspace.openTab({ id, kind: "file", title, repoPath, relPath });
    await loadFileContent(repoPath, relPath, false);
  }

  async function refreshFileIndex(repoPaths: readonly string[]) {
    const request = ++indexRequest;
    batch(() => {
      setFileIndex([]);
      setIndexError(undefined);
      setIndexLoading(repoPaths.length > 0);
    });
    if (!repoPaths.length) return;
    try {
      const result = await bridge.indexWorkspaceFiles([...repoPaths]);
      if (request === indexRequest) setFileIndex(result);
    } catch (error) {
      if (request === indexRequest) setIndexError(String(error));
    } finally {
      if (request === indexRequest) setIndexLoading(false);
    }
  }

  function searchFiles(query: string) {
    const term = query.trim().toLowerCase();
    if (!term) return fileIndex();
    const matches = fileIndex().flatMap((file) => {
      const rank = matchFileRank(file.relPath.toLowerCase(), term);
      return rank < 0 ? [] : [{ file, rank }];
    });
    matches.sort(
      (a, b) =>
        a.rank - b.rank ||
        a.file.relPath.length - b.file.relPath.length ||
        a.file.relPath.localeCompare(b.file.relPath) ||
        a.file.repoPath.localeCompare(b.file.repoPath),
    );
    return matches.map(({ file }) => file);
  }

  async function revealFile(repoPath: string, relPath: string) {
    const cleanRel = relPath.replaceAll("\\", "/").replace(/^\/+/, "");
    workspace.setActiveActivity?.("explorer");
    const dirs = ancestorDirs(cleanRel);
    for (const dir of dirs) setExpanded(folderKey(repoPath, dir), true);
    await Promise.all(dirs.map((dir) => loadDirectory(repoPath, dir)));
    setHighlightedFile({ repoPath, relPath: cleanRel, seq: ++revealSeq });
  }

  return {
    showHidden,
    setShowHidden,
    directory,
    loadDirectory,
    toggleFolder,
    expandOneLevel,
    expandDeep,
    collapseFolderTree,
    collapseAllRepos,
    expandAllOneLevel,
    openFile,
    ensureFileLoaded,
    openFileAtLine,
    revealFile,
    highlightedFile,
    clearHighlightedFile: () => setHighlightedFile(null),
    saveFile,
    createFile,
    createDirectory,
    renamePath,
    deletePath,
    pendingEditTabId,
    clearPendingEdit(tabId: string) {
      if (pendingEditTabId() === tabId) setPendingEditTabId(null);
    },
    targetLine,
    openFileResult() {
      const state = files[workspace.activeTabId() ?? ""];
      return state?.status === "ready" ? state.data : undefined;
    },
    fileState: (id: string) => files[id],
    releaseFile(id: string) {
      setFiles(
        produce((state) => {
          delete state[id];
        }),
      );
    },
    fileIndex,
    indexLoading,
    indexError,
    refreshFileIndex,
    searchFiles,
    quickOpenVisible,
    setQuickOpenVisible,
  };
}

export const explorerStore = createExplorerStore(
  explorerBridge,
  workspaceStore,
);
