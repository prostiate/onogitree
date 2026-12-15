import {
  Component,
  createMemo,
  createSignal,
  onMount,
  Show,
} from "solid-js";
import {
  X,
  FolderPlus,
  Search,
  FolderGit2,
  CloudDownload,
  History,
  Github,
  Gitlab,
} from "lucide-solid";
import { WailsBridge } from "../../services/wailsBridge";
import { repoStore } from "../../store/repoStore";
import type { DiscoveredRepo } from "../../types/git";
import { ScanWorkspaceTab } from "./openRepo/ScanWorkspaceTab";
import { OpenLocalFolderTab } from "./openRepo/OpenLocalFolderTab";

interface OpenRepoModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const AUTO_SELECT_THRESHOLD = 10;

export const OpenRepoModal: Component<OpenRepoModalProps> = (props) => {
  const [activeTab, setActiveTab] = createSignal<
    "local" | "scan" | "clone" | "recent"
  >("scan");

  // Local multi-folder queue
  const [queuedLocalPaths, setQueuedLocalPaths] = createSignal<string[]>([]);

  // Scan input
  const [scanPath, setScanPath] = createSignal<string>("");
  const [scanDepth] = createSignal<number>(3);
  const [isScanning, setIsScanning] = createSignal<boolean>(false);
  const [discoveredRepos, setDiscoveredRepos] = createSignal<DiscoveredRepo[]>(
    [],
  );
  const [selectedPaths, setSelectedPaths] = createSignal<Set<string>>(
    new Set(),
  );

  // Clone input
  const [cloneUrl, setCloneUrl] = createSignal<string>("");
  const [targetDir, setTargetDir] = createSignal<string>("");
  const [cliAuth, setCliAuth] = createSignal<{ gh: boolean; glab: boolean }>({
    gh: false,
    glab: false,
  });

  const openRepoPaths = createMemo(
    () => new Set(repoStore.repositories().map((r) => r.path)),
  );

  onMount(async () => {
    try {
      const auth = await WailsBridge.checkCLIAuth();
      setCliAuth(auth as { gh: boolean; glab: boolean });
    } catch {
      // ignore
    }
  });

  const runScan = async (dirPath: string) => {
    const trimmed = dirPath.trim();
    if (!trimmed) return;
    setIsScanning(true);
    try {
      const repos = await WailsBridge.scanDirectory(trimmed, scanDepth());
      setDiscoveredRepos(repos);
      const open = openRepoPaths();
      const newRepos = repos.filter((r) => !open.has(r.path));
      if (newRepos.length <= AUTO_SELECT_THRESHOLD) {
        setSelectedPaths(new Set(newRepos.map((r) => r.path)));
      } else {
        setSelectedPaths(new Set<string>());
      }
    } catch (err) {
      console.error("Scan failed:", err);
    } finally {
      setIsScanning(false);
    }
  };

  const handleBrowseScan = async () => {
    const selected = await WailsBridge.selectDirectory(
      "Select Workspace Directory to Scan",
    );
    if (selected) {
      setScanPath(selected);
      await runScan(selected);
    }
  };

  const addLocalPathsToQueue = (paths: readonly string[]) => {
    setQueuedLocalPaths((prev) => {
      const existing = new Set(prev);
      const next = [...prev];
      for (const raw of paths) {
        const trimmed = raw.trim();
        if (trimmed && !existing.has(trimmed)) {
          existing.add(trimmed);
          next.push(trimmed);
        }
      }
      return next;
    });
  };

  const handleBrowseLocalMultiple = async () => {
    const selected = await WailsBridge.selectMultipleDirectories(
      "Select Repository Folders (Ctrl+Click for multiple)",
    );
    if (selected.length > 0) {
      addLocalPathsToQueue(selected);
    }
  };

  const addBatchPaths = async (paths: readonly string[]) => {
    const open = openRepoPaths();
    for (const p of paths) {
      if (open.has(p)) continue;
      try {
        await repoStore.addRepository(p);
      } catch (err) {
        console.error("Failed to add repo:", p, err);
      }
    }
  };

  const handleAddSelectedScan = async () => {
    await addBatchPaths(Array.from(selectedPaths()));
    props.onClose();
  };

  const handleAddQueuedLocal = async () => {
    const paths = queuedLocalPaths();
    if (paths.length === 0) return;
    await addBatchPaths(paths);
    setQueuedLocalPaths([]);
    props.onClose();
  };

  const newQueuedCount = createMemo(() => {
    const open = openRepoPaths();
    return queuedLocalPaths().filter((p) => !open.has(p)).length;
  });

  return (
    <Show when={props.isOpen}>
      <div class="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 select-none">
        <div class="w-full max-w-2xl bg-theme-surface border border-theme-border rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[85vh] text-xs">
          {/* Modal Header */}
          <div class="px-4 py-3 bg-theme-elevated border-b border-theme-border flex items-center justify-between">
            <div class="flex items-center gap-2">
              <FolderGit2 class="w-4 h-4 text-theme-accent" />
              <span class="font-semibold text-theme-text text-sm">
                Open or Discover Repositories
              </span>
            </div>
            <button
              type="button"
              onClick={props.onClose}
              class="p-1 hover:bg-theme-hover rounded text-theme-muted hover:text-theme-text cursor-pointer"
            >
              <X class="w-4 h-4" />
            </button>
          </div>

          {/* Tab Navigation */}
          <div class="flex border-b border-theme-border bg-theme-canvas px-3 pt-2 gap-2 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab("scan")}
              class={`flex items-center gap-1.5 px-3 py-2 border-b-2 font-medium transition-colors cursor-pointer ${
                activeTab() === "scan"
                  ? "border-theme-accent text-theme-accent"
                  : "border-transparent text-theme-muted hover:text-theme-text"
              }`}
            >
              <Search class="w-3.5 h-3.5" />
              <span>Scan Workspace</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("local")}
              class={`flex items-center gap-1.5 px-3 py-2 border-b-2 font-medium transition-colors cursor-pointer ${
                activeTab() === "local"
                  ? "border-theme-accent text-theme-accent"
                  : "border-transparent text-theme-muted hover:text-theme-text"
              }`}
            >
              <FolderPlus class="w-3.5 h-3.5" />
              <span>Open Local Folder</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("clone")}
              class={`flex items-center gap-1.5 px-3 py-2 border-b-2 font-medium transition-colors cursor-pointer ${
                activeTab() === "clone"
                  ? "border-theme-accent text-theme-accent"
                  : "border-transparent text-theme-muted hover:text-theme-text"
              }`}
            >
              <CloudDownload class="w-3.5 h-3.5" />
              <span>Clone Remote</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("recent")}
              class={`flex items-center gap-1.5 px-3 py-2 border-b-2 font-medium transition-colors cursor-pointer ${
                activeTab() === "recent"
                  ? "border-theme-accent text-theme-accent"
                  : "border-transparent text-theme-muted hover:text-theme-text"
              }`}
            >
              <History class="w-3.5 h-3.5" />
              <span>Recent Workspaces</span>
            </button>
          </div>

          {/* Tab Body */}
          <div class="p-4 flex-1 overflow-y-auto">
            <Show when={activeTab() === "scan"}>
              <ScanWorkspaceTab
                scanPath={scanPath()}
                onScanPathChange={setScanPath}
                isScanning={isScanning()}
                onBrowse={() => void handleBrowseScan()}
                onScan={() => void runScan(scanPath())}
                discoveredRepos={discoveredRepos()}
                openRepoPaths={openRepoPaths()}
                selectedPaths={selectedPaths()}
                onSelectedPathsChange={setSelectedPaths}
              />
            </Show>

            <Show when={activeTab() === "local"}>
              <OpenLocalFolderTab
                queuedPaths={queuedLocalPaths()}
                openRepoPaths={openRepoPaths()}
                onBrowseMultiple={() => void handleBrowseLocalMultiple()}
                onAddPaths={addLocalPathsToQueue}
                onRemovePath={(path) =>
                  setQueuedLocalPaths((prev) => prev.filter((p) => p !== path))
                }
                onClearQueue={() => setQueuedLocalPaths([])}
              />
            </Show>

            <Show when={activeTab() === "clone"}>
              <div class="space-y-4">
                <div class="flex items-center gap-4 bg-theme-canvas p-3 border border-theme-border rounded">
                  <span class="text-theme-muted font-medium">
                    CLI Integrations:
                  </span>
                  <div class="flex items-center gap-1 text-xs">
                    <Github class="w-3.5 h-3.5 text-theme-text" />
                    <span>GitHub CLI:</span>
                    <span
                      class={
                        cliAuth().gh
                          ? "text-theme-added font-bold"
                          : "text-theme-muted"
                      }
                    >
                      {cliAuth().gh ? "✓ Logged in" : "Not detected"}
                    </span>
                  </div>
                  <div class="flex items-center gap-1 text-xs">
                    <Gitlab class="w-3.5 h-3.5 text-theme-modified" />
                    <span>GitLab CLI:</span>
                    <span
                      class={
                        cliAuth().glab
                          ? "text-theme-added font-bold"
                          : "text-theme-muted"
                      }
                    >
                      {cliAuth().glab ? "✓ Logged in" : "Not detected"}
                    </span>
                  </div>
                </div>

                <div class="space-y-2">
                  <label class="block text-theme-text font-medium">
                    Repository Remote URL (HTTPS / SSH):
                  </label>
                  <input
                    type="text"
                    placeholder="https://gitlab.com/org/repo.git or git@github.com:org/repo.git"
                    value={cloneUrl()}
                    onInput={(e) => setCloneUrl(e.currentTarget.value)}
                    class="w-full px-3 py-1.5 bg-theme-canvas border border-theme-control-border rounded text-theme-text font-mono text-xs focus:outline-none focus:border-theme-accent"
                  />
                </div>

                <div class="space-y-2">
                  <label class="block text-theme-text font-medium">
                    Destination Directory:
                  </label>
                  <input
                    type="text"
                    placeholder="/home/user/workspaces/personal/"
                    value={targetDir()}
                    onInput={(e) => setTargetDir(e.currentTarget.value)}
                    class="w-full px-3 py-1.5 bg-theme-canvas border border-theme-control-border rounded text-theme-text font-mono text-xs focus:outline-none focus:border-theme-accent"
                  />
                </div>
              </div>
            </Show>

            <Show when={activeTab() === "recent"}>
              <div class="text-center py-6 text-theme-muted">
                <History class="w-6 h-6 mx-auto mb-2 opacity-40" />
                <p>
                  Active workspace contains {repoStore.repositories().length}{" "}
                  repositories.
                </p>
              </div>
            </Show>
          </div>

          {/* Modal Footer */}
          <div class="px-4 py-3 bg-theme-elevated border-t border-theme-border flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={props.onClose}
              class="px-3 py-1.5 bg-theme-canvas hover:bg-theme-hover border border-theme-border text-theme-text rounded font-medium cursor-pointer"
            >
              Cancel
            </button>
            <Show when={activeTab() === "scan" && discoveredRepos().length > 0}>
              <button
                type="button"
                onClick={() => void handleAddSelectedScan()}
                disabled={selectedPaths().size === 0}
                class="px-4 py-1.5 bg-theme-added hover:opacity-90 disabled:opacity-40 text-theme-on-accent font-semibold rounded cursor-pointer"
              >
                Add {selectedPaths().size}{" "}
                {selectedPaths().size === 1 ? "Repository" : "Repositories"}
              </button>
            </Show>
            <Show when={activeTab() === "local"}>
              <button
                type="button"
                onClick={() => void handleAddQueuedLocal()}
                disabled={newQueuedCount() === 0}
                class="px-4 py-1.5 bg-theme-added hover:opacity-90 disabled:opacity-40 text-theme-on-accent font-semibold rounded cursor-pointer"
              >
                Add {newQueuedCount()}{" "}
                {newQueuedCount() === 1 ? "Repository" : "Repositories"}
              </button>
            </Show>
          </div>
        </div>
      </div>
    </Show>
  );
};
