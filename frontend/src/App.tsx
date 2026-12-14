import {
  Component,
  Show,
  createEffect,
  createSignal,
  on,
  onCleanup,
  onMount,
} from "solid-js";
import { FolderGit2, Plus } from "lucide-solid";
import { ActivityRail } from "./components/layout/ActivityRail";
import { LoadingScreen } from "./components/layout/LoadingScreen";
import { StatusBar } from "./components/layout/StatusBar";
import { TopToolbar } from "./components/layout/TopToolbar";
import { WorkspaceSidebar } from "./components/layout/WorkspaceSidebar";
import {
  HISTORY_TAB_ID,
  WorkspaceTabBar,
} from "./components/layout/WorkspaceTabBar";
import { DiffViewer } from "./components/repository/DiffViewer";
import { RepoDashboard } from "./components/repository/RepoDashboard";
import { HistoryCanvas } from "./components/history/HistoryCanvas";
import { BranchPicker } from "./components/modals/BranchPicker";
import { DiagnosticsModal } from "./components/modals/DiagnosticsModal";
import { ErrorDialog } from "./components/modals/ErrorDialog";
import { OpenRepoModal } from "./components/modals/OpenRepoModal";
import { PullAllModal } from "./components/modals/PullAllModal";
import { PushReviewModal } from "./components/modals/PushReviewModal";
import { SettingsModal } from "./components/modals/SettingsModal";
import { prStore } from "./store/prStore";
import { repoStore } from "./store/repoStore";
import { historyStore } from "./store/historyStore";
import { settingsStore } from "./store/settingsStore";
import {
  workspaceStore,
  type WorkspaceActivity,
  type WorkspaceTab,
} from "./store/workspaceStore";
import type { RepoStatus } from "./types/git";

const DIFF_TAB_ID = "diff:active";
const DEFAULT_SIDEBAR_WIDTH = 380;
const DEFAULT_CHANGES_VIEW_HEIGHT = 280;
const MIN_SIDEBAR_WIDTH = 260;
const MAX_SIDEBAR_WIDTH = 650;
const HISTORY_TAB: WorkspaceTab = {
  id: HISTORY_TAB_ID,
  kind: "history",
  title: "History",
};

export const App: Component = () => {
  const [isLoadingApp, setIsLoadingApp] = createSignal(true);
  const [loadingStatus, setLoadingStatus] = createSignal(
    "Initializing Polyrepo Engine...",
  );
  const [isOpenRepoOpen, setIsOpenRepoOpen] = createSignal(false);
  const [isSettingsOpen, setIsSettingsOpen] = createSignal(false);
  const [isDiagnosticsOpen, setIsDiagnosticsOpen] = createSignal(false);
  const [branchPickerRepo, setBranchPickerRepo] =
    createSignal<RepoStatus | null>(null);

  const [isSidebarCollapsed, setIsSidebarCollapsed] = createSignal(false);
  const [sidebarWidth, setSidebarWidth] = createSignal(DEFAULT_SIDEBAR_WIDTH);
  const [changesViewHeight, setChangesViewHeight] = createSignal(
    DEFAULT_CHANGES_VIEW_HEIGHT,
  );
  const [isDraggingSidebar, setIsDraggingSidebar] = createSignal(false);
  const [isDraggingVertical, setIsDraggingVertical] = createSignal(false);
  let dragStartX = 0;
  let dragStartWidth = DEFAULT_SIDEBAR_WIDTH;

  const sidebarSide = () => settingsStore.settings().sidebarSide;
  const selectedRepo = () => repoStore.selectedRepo();
  const activeDynamicTab = () => {
    const id = workspaceStore.activeTabId();
    if (!id || id === HISTORY_TAB_ID) return null;
    return (
      workspaceStore
        .openTabs()
        .find((tab) => tab.id === id && tab.kind !== "history") ?? null
    );
  };

  const toggleSidebar = () => setIsSidebarCollapsed((v) => !v);

  const handleSelectActivity = (activity: WorkspaceActivity) => {
    if (activity === "settings") {
      setIsSettingsOpen(true);
      return;
    }
    if (!isSidebarCollapsed() && workspaceStore.activeActivity() === activity) {
      setIsSidebarCollapsed(true);
      return;
    }
    workspaceStore.setActiveActivity(activity);
    setIsSidebarCollapsed(false);
  };

  const handleSelectHistory = () => {
    workspaceStore.openTab(HISTORY_TAB);
  };

  const handleCloseTab = (id: string) => {
    workspaceStore.closeTab(id);
    if (id === DIFF_TAB_ID) {
      repoStore.clearFileDiff();
    }
  };

  createEffect(
    on(workspaceStore.effectiveRepoPaths, (paths) => {
      void historyStore.loadHistoryForSelection(paths.length > 1 ? paths : []);
      void prStore.loadPRs(paths);
    }),
  );

  createEffect(() => {
    const paths = workspaceStore.effectiveRepoPaths();
    if (paths.length === 1 && selectedRepo()?.path !== paths[0]) {
      repoStore.selectRepo(paths[0]);
    }
  });

  createEffect(() => {
    const diff = repoStore.selectedFileDiff();
    if (diff) {
      const label = diff.filePath.split("/").pop() || diff.filePath;
      workspaceStore.openTab({
        id: DIFF_TAB_ID,
        kind: "diff",
        title: label,
      });
    } else if (
      workspaceStore.openTabs().some((tab) => tab.id === DIFF_TAB_ID)
    ) {
      workspaceStore.closeTab(DIFF_TAB_ID);
    }
  });

  onMount(() => {
    workspaceStore.openTab(HISTORY_TAB);

    void (async () => {
      try {
        setLoadingStatus("Discovering configured repositories...");
        await repoStore.loadWorkspace();
        setLoadingStatus("Ready");
      } catch (err) {
        console.error("Initialization error:", err);
      } finally {
        setTimeout(() => setIsLoadingApp(false), 650);
      }
    })();

    const handleFocus = () => void repoStore.refreshAll(true);
    const pollTimer = setInterval(() => {
      if (document.visibilityState === "visible" && !repoStore.isLoading()) {
        void repoStore.refreshAll(true);
      }
    }, 4000);

    const handleKeyDown = (e: KeyboardEvent) => {
      const isCmdOrCtrl = e.ctrlKey || e.metaKey;
      if (isCmdOrCtrl && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggleSidebar();
      } else if (isCmdOrCtrl && e.key.toLowerCase() === "o") {
        e.preventDefault();
        setIsOpenRepoOpen(true);
      }
    };

    const handleMouseUp = () => {
      setIsDraggingSidebar(false);
      setIsDraggingVertical(false);
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (isDraggingSidebar()) {
        const delta =
          sidebarSide() === "right"
            ? dragStartX - e.clientX
            : e.clientX - dragStartX;
        setSidebarWidth(
          Math.max(
            MIN_SIDEBAR_WIDTH,
            Math.min(MAX_SIDEBAR_WIDTH, dragStartWidth + delta),
          ),
        );
      }
      if (isDraggingVertical()) {
        setChangesViewHeight(
          Math.max(120, Math.min(550, window.innerHeight - e.clientY - 24)),
        );
      }
    };

    window.addEventListener("focus", handleFocus);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("mouseup", handleMouseUp);
    window.addEventListener("mousemove", handleMouseMove);

    onCleanup(() => {
      window.removeEventListener("focus", handleFocus);
      clearInterval(pollTimer);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("mouseup", handleMouseUp);
      window.removeEventListener("mousemove", handleMouseMove);
    });
  });

  return (
    <div class="flex flex-col h-screen w-screen bg-theme-canvas text-theme-text font-sans overflow-hidden select-none">
      <LoadingScreen isVisible={isLoadingApp()} statusText={loadingStatus()} />

      <TopToolbar
        onOpenRepoClick={() => setIsOpenRepoOpen(true)}
        onSettingsClick={() => setIsSettingsOpen(true)}
        isSidebarCollapsed={isSidebarCollapsed()}
        onToggleSidebar={toggleSidebar}
      />

      {/* Flexible Shell: left=[Rail|Sidebar|Resizer|Main], right=[Main|Resizer|Sidebar|Rail] */}
      <div
        class={`flex flex-1 overflow-hidden ${
          sidebarSide() === "right" ? "flex-row-reverse" : "flex-row"
        }`}
      >
        <ActivityRail
          activeActivity={workspaceStore.activeActivity()}
          sidebarSide={sidebarSide()}
          isSidebarCollapsed={isSidebarCollapsed()}
          isSettingsOpen={isSettingsOpen()}
          openPrCount={prStore.prs().length}
          onSelectActivity={handleSelectActivity}
          onSettingsClick={() => setIsSettingsOpen(true)}
        />

        <div
          class="flex flex-shrink-0 overflow-hidden"
          classList={{
            hidden: isSidebarCollapsed(),
            "flex-row-reverse": sidebarSide() === "right",
            "flex-row": sidebarSide() !== "right",
          }}
        >
          <WorkspaceSidebar
            activeActivity={workspaceStore.activeActivity()}
            width={sidebarWidth()}
            changesViewHeight={changesViewHeight()}
            isDraggingWidth={isDraggingSidebar()}
            onStartVerticalResize={() => setIsDraggingVertical(true)}
            onResetVerticalResize={() =>
              setChangesViewHeight(DEFAULT_CHANGES_VIEW_HEIGHT)
            }
            onOpenRepoModal={() => setIsOpenRepoOpen(true)}
            onFocusRepo={handleSelectHistory}
            onBranchPickerOpen={(repo) => setBranchPickerRepo(repo)}
          />

          <div
            onMouseDown={(e) => {
              dragStartX = e.clientX;
              dragStartWidth = sidebarWidth();
              setIsDraggingSidebar(true);
            }}
            onDblClick={() => setSidebarWidth(DEFAULT_SIDEBAR_WIDTH)}
            class="w-1 hover:w-1.5 bg-theme-border hover:bg-theme-accent cursor-col-resize transition-all z-10 flex-shrink-0"
            title="Drag to resize sidebar width (Double-click to reset)"
          />
        </div>

        <main class="flex-1 min-w-0 bg-theme-canvas flex flex-col overflow-hidden">
          <WorkspaceTabBar
            tabs={workspaceStore.openTabs()}
            activeTabId={workspaceStore.activeTabId()}
            onSelectHistory={handleSelectHistory}
            onSelectTab={(id) => workspaceStore.setActiveTab(id)}
            onCloseTab={handleCloseTab}
          />

          <div
            id="workspace-tabpanel"
            role="tabpanel"
            class="flex-1 flex flex-col overflow-hidden relative"
          >
            <Show
              when={!activeDynamicTab()}
              fallback={
                <Show
                  when={
                    activeDynamicTab()?.kind === "diff" &&
                    repoStore.selectedFileDiff()
                  }
                  fallback={
                    <div class="flex-1 flex flex-col items-center justify-center p-8 text-center gap-3">
                      <h2 class="text-section text-theme-text">
                        {activeDynamicTab()?.title}
                      </h2>
                      <p class="text-meta text-theme-muted max-w-sm">
                        This workspace tab will display its dedicated view once
                        the panel is connected.
                      </p>
                      <button
                        type="button"
                        onClick={handleSelectHistory}
                        class="px-3 py-1.5 rounded bg-theme-accent-soft text-theme-text hover:bg-theme-hover text-meta font-medium cursor-pointer transition-colors"
                      >
                        Return to History
                      </button>
                    </div>
                  }
                >
                  <div class="flex-1 flex flex-col overflow-hidden bg-theme-canvas">
                    <DiffViewer />
                  </div>
                </Show>
              }
            >
              <HistoryCanvas>
                <Show
                  when={selectedRepo()}
                  fallback={
                    <div class="flex-1 flex flex-col items-center justify-center p-8 text-center text-theme-muted">
                      <FolderGit2 class="w-12 h-12 text-theme-muted mb-3 opacity-40" />
                      <h2 class="text-section text-theme-text mb-1">
                        No Repository Selected
                      </h2>
                      <p class="text-meta max-w-sm mb-4">
                        Open a repository from the sidebar or click Open Repo to
                        scan a folder containing multiple Git projects.
                      </p>
                      <button
                        type="button"
                        onClick={() => setIsOpenRepoOpen(true)}
                        class="px-4 py-2 bg-theme-accent text-theme-on-accent hover:opacity-90 font-medium rounded text-meta flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus class="w-4 h-4" />
                        <span>Open or Scan Repositories</span>
                      </button>
                    </div>
                  }
                >
                  {(repo) => (
                    <div class="flex-1 flex flex-col overflow-hidden">
                      <RepoDashboard
                        repo={repo()}
                        onBranchPickerOpen={() => setBranchPickerRepo(repo())}
                      />
                    </div>
                  )}
                </Show>
              </HistoryCanvas>
            </Show>
          </div>
        </main>
      </div>

      <StatusBar
        onBranchClick={(repo) => setBranchPickerRepo(repo)}
        onDiagnosticsClick={() => setIsDiagnosticsOpen(true)}
      />

      <OpenRepoModal
        isOpen={isOpenRepoOpen()}
        onClose={() => setIsOpenRepoOpen(false)}
      />
      <BranchPicker
        repo={branchPickerRepo()}
        isOpen={branchPickerRepo() !== null}
        onClose={() => setBranchPickerRepo(null)}
      />
      <SettingsModal
        isOpen={isSettingsOpen()}
        onClose={() => setIsSettingsOpen(false)}
      />
      <DiagnosticsModal
        isOpen={isDiagnosticsOpen()}
        onClose={() => setIsDiagnosticsOpen(false)}
      />
      <ErrorDialog onOpenDiagnostics={() => setIsDiagnosticsOpen(true)} />
      <PullAllModal />
      <PushReviewModal />
    </div>
  );
};
