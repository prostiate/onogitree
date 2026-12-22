import {
  Component,
  Show,
  createEffect,
  createSignal,
  on,
  onCleanup,
  onMount,
} from "solid-js";
import { QuickOpenModal } from "./components/explorer/QuickOpenModal";
import { ActivityRail } from "./components/layout/ActivityRail";
import { LoadingScreen } from "./components/layout/LoadingScreen";
import { OutputConsoleDrawer } from "./components/layout/OutputConsoleDrawer";
import { StatusBar } from "./components/layout/StatusBar";
import { TopToolbar } from "./components/layout/TopToolbar";
import { WorkspacePaneGroup } from "./components/layout/WorkspacePaneGroup";
import { WorkspaceSidebar } from "./components/layout/WorkspaceSidebar";
import { HISTORY_TAB_ID } from "./components/layout/WorkspaceTabBar";
import { BranchPicker } from "./components/modals/BranchPicker";
import { DiagnosticsModal } from "./components/modals/DiagnosticsModal";
import { ErrorDialog } from "./components/modals/ErrorDialog";
import { ConfirmModal } from "./components/modals/ConfirmModal";
import { UpdateModal } from "./components/modals/UpdateModal";
import { updaterStore } from "./store/updaterStore";
import { OpenRepoModal } from "./components/modals/OpenRepoModal";
import { PullAllModal } from "./components/modals/PullAllModal";
import { PushReviewModal } from "./components/modals/PushReviewModal";
import { SettingsPage } from "./components/settings/SettingsPage";
import { explorerStore } from "./store/explorerStore";
import { prStore } from "./store/prStore";
import { repoStore } from "./store/repoStore";
import { historyStore } from "./store/historyStore";
import { settingsStore } from "./store/settingsStore";
import { getEffectiveCombo, matchesShortcut } from "./utils/keybindings";
import { installOverflowTooltips } from "./utils/overflowTooltip";
import { parseAutoFetchIntervalMs } from "./utils/autoFetch";
import {
  loadWorkspaceSession,
  saveWorkspaceSession,
} from "./utils/workspaceSession";
import { WailsBridge } from "./services/wailsBridge";
import { batchStore } from "./store/batchStore";
import { workspaceManagerStore } from "./store/workspaceManagerStore";
import {
  workspaceStore,
  type WorkspaceActivity,
  type WorkspaceTab,
} from "./store/workspaceStore";
import type { RepoStatus } from "./types/git";

const DIFF_TAB_ID = "diff:active";
const UI_LAYOUT_STORAGE_KEY = "onogitree_ui_layout_v1";
const DEFAULT_SIDEBAR_WIDTH = 380;
const DEFAULT_CHANGES_VIEW_HEIGHT = 280;
const MIN_SIDEBAR_WIDTH = 160;
const HISTORY_TAB: WorkspaceTab = {
  id: HISTORY_TAB_ID,
  kind: "history",
  title: "History",
};

interface PersistedUILayout {
  isSidebarCollapsed: boolean;
  sidebarWidth: number;
  changesViewHeight: number;
  isConsoleOpen: boolean;
}

function loadUILayout(): PersistedUILayout {
  const defaults: PersistedUILayout = {
    isSidebarCollapsed: false,
    sidebarWidth: DEFAULT_SIDEBAR_WIDTH,
    changesViewHeight: DEFAULT_CHANGES_VIEW_HEIGHT,
    isConsoleOpen: false,
  };
  try {
    const raw = localStorage.getItem(UI_LAYOUT_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedUILayout>;
    return {
      isSidebarCollapsed: Boolean(parsed.isSidebarCollapsed),
      sidebarWidth:
        typeof parsed.sidebarWidth === "number" &&
        Number.isFinite(parsed.sidebarWidth)
          ? Math.max(MIN_SIDEBAR_WIDTH, parsed.sidebarWidth)
          : DEFAULT_SIDEBAR_WIDTH,
      changesViewHeight:
        typeof parsed.changesViewHeight === "number" &&
        Number.isFinite(parsed.changesViewHeight)
          ? Math.max(120, parsed.changesViewHeight)
          : DEFAULT_CHANGES_VIEW_HEIGHT,
      isConsoleOpen: Boolean(parsed.isConsoleOpen),
    };
  } catch {
    return defaults;
  }
}

export const App: Component = () => {
  const initialLayout = loadUILayout();
  const [isLoadingApp, setIsLoadingApp] = createSignal(true);
  const [sessionHydrated, setSessionHydrated] = createSignal(false);
  const [loadingStatus, setLoadingStatus] = createSignal(
    "Initializing Polyrepo Engine...",
  );
  const [isOpenRepoOpen, setIsOpenRepoOpen] = createSignal(false);
  const [isSettingsOpen, setIsSettingsOpen] = createSignal(false);
  const [isDiagnosticsOpen, setIsDiagnosticsOpen] = createSignal(false);
  const [isConsoleOpen, setIsConsoleOpen] = createSignal(
    initialLayout.isConsoleOpen,
  );
  const [branchPickerRepo, setBranchPickerRepo] =
    createSignal<RepoStatus | null>(null);

  const [isSidebarCollapsed, setIsSidebarCollapsed] = createSignal(
    initialLayout.isSidebarCollapsed,
  );
  const [sidebarWidth, setSidebarWidth] = createSignal(
    initialLayout.sidebarWidth,
  );
  const [changesViewHeight, setChangesViewHeight] = createSignal(
    initialLayout.changesViewHeight,
  );
  const [isDraggingSidebar, setIsDraggingSidebar] = createSignal(false);
  const [isDraggingVertical, setIsDraggingVertical] = createSignal(false);
  let dragStartX = 0;
  let dragStartWidth = DEFAULT_SIDEBAR_WIDTH;

  createEffect(() => {
    const layout: PersistedUILayout = {
      isSidebarCollapsed: isSidebarCollapsed(),
      sidebarWidth: sidebarWidth(),
      changesViewHeight: changesViewHeight(),
      isConsoleOpen: isConsoleOpen(),
    };
    try {
      localStorage.setItem(UI_LAYOUT_STORAGE_KEY, JSON.stringify(layout));
    } catch {
      // Ignore storage errors.
    }
  });

  const sidebarSide = () => settingsStore.settings().sidebarSide;
  const selectedRepo = () => repoStore.selectedRepo();

  const toggleSidebar = () => setIsSidebarCollapsed((v) => !v);
  const isLayoutModified = () =>
    isSidebarCollapsed() ||
    sidebarWidth() !== DEFAULT_SIDEBAR_WIDTH ||
    changesViewHeight() !== DEFAULT_CHANGES_VIEW_HEIGHT;
  const resetLayout = () => {
    setIsSidebarCollapsed(false);
    setSidebarWidth(DEFAULT_SIDEBAR_WIDTH);
    setChangesViewHeight(DEFAULT_CHANGES_VIEW_HEIGHT);
  };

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

  createEffect(
    on(
      () => explorerStore.highlightedFile()?.seq,
      (seq) => {
        if (seq !== undefined) setIsSidebarCollapsed(false);
      },
      { defer: true },
    ),
  );

  createEffect(() => {
    if (!sessionHydrated() || !settingsStore.settings().restoreSessionOnStartup) {
      return;
    }
    const wsId = workspaceManagerStore.activeWorkspace()?.id ?? "default";
    const snapshot = workspaceStore.exportSessionSnapshot();
    const timer = window.setTimeout(() => {
      saveWorkspaceSession(wsId, snapshot);
    }, 250);
    onCleanup(() => clearTimeout(timer));
  });

  createEffect(() => {
    const intervalMs = parseAutoFetchIntervalMs(
      settingsStore.settings().autoFetchInterval,
    );
    if (intervalMs === null) return;

    let fetchInFlight = false;
    const triggerAutoFetch = () => {
      if (fetchInFlight || batchStore.isBatchRunning()) return;
      const hasEnabled = repoStore
        .repositories()
        .some((r) => r.autoFetchEnabled);
      if (!hasEnabled) return;
      fetchInFlight = true;
      void WailsBridge.runAutoFetch().finally(() => {
        fetchInFlight = false;
      });
    };

    const initialTimer = window.setTimeout(triggerAutoFetch, 12_000);
    const intervalTimer = window.setInterval(triggerAutoFetch, intervalMs);
    onCleanup(() => {
      clearTimeout(initialTimer);
      clearInterval(intervalTimer);
    });
  });

  createEffect(
    on(workspaceStore.effectiveRepoPaths, (paths) => {
      void historyStore.loadHistoryForSelection(paths);
      void prStore.loadPRs(paths);
    }),
  );

  createEffect(() => {
    const paths = workspaceStore.effectiveRepoPaths();
    if (paths.length === 1 && selectedRepo()?.path !== paths[0]) {
      repoStore.selectRepo(paths[0]);
    }
  });

  createEffect(
    on(repoStore.selectedFileDiff, (diff) => {
      if (diff) {
        const label =
          diff.filePath === "__ALL__"
            ? "All Changes"
            : diff.filePath.split("/").filter(Boolean).pop() || diff.filePath;
        workspaceStore.openTab({
          id: `diff:${diff.repoPath}:${diff.filePath}:${diff.staged}:${diff.commitHash ?? ""}`,
          kind: "diff",
          title: label,
          repoPath: diff.repoPath,
          filePath: diff.filePath,
          staged: diff.staged,
          commitHash: diff.commitHash,
          isPreview: true,
        });
      }
    }),
  );

  onMount(() => {
    workspaceStore.openTab(HISTORY_TAB);

    void (async () => {
      try {
        setLoadingStatus("Discovering configured repositories...");
        await Promise.all([
          repoStore.loadWorkspace(),
          workspaceManagerStore.refreshList(),
        ]);
        if (settingsStore.settings().restoreSessionOnStartup) {
          const wsId = workspaceManagerStore.activeWorkspace()?.id ?? "default";
          const known = new Set(repoStore.repositories().map((r) => r.path));
          const saved = loadWorkspaceSession(wsId, known);
          if (saved) workspaceStore.restoreSessionSnapshot(saved);
        }
        setLoadingStatus("Ready");
      } catch (err) {
        console.error("Initialization error:", err);
      } finally {
        setSessionHydrated(true);
        setTimeout(() => setIsLoadingApp(false), 650);
      }
    })();

    // Skip a poll while the previous one is still running (slow repos or many repos).
    let pollInFlight = false;
    const pollRepos = () => {
      if (pollInFlight || repoStore.isLoading()) return;
      pollInFlight = true;
      void repoStore.refreshAll(true).finally(() => (pollInFlight = false));
    };
    const handleFocus = pollRepos;
    const pollTimer = setInterval(() => {
      if (document.visibilityState === "visible") pollRepos();
    }, 4000);

    void updaterStore.loadVersion();
    const updateCheckTimer = window.setTimeout(() => {
      void updaterStore.checkForUpdate(true);
    }, 4000);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const overrides = settingsStore.settings().keybindings;
      const hit = (id: Parameters<typeof getEffectiveCombo>[0]) =>
        matchesShortcut(e, getEffectiveCombo(id, overrides));

      if (hit("openSettings")) {
        e.preventDefault();
        setIsSettingsOpen((v) => !v);
        return;
      }

      if (
        isSettingsOpen() ||
        (e.target instanceof Element &&
          e.target.closest('[role="dialog"], [role="alertdialog"]'))
      ) {
        return;
      }

      if (hit("toggleSidebar")) {
        e.preventDefault();
        toggleSidebar();
      } else if (hit("focusGit")) {
        e.preventDefault();
        workspaceStore.setActiveActivity("git");
        setIsSidebarCollapsed(false);
      } else if (hit("focusExplorer")) {
        e.preventDefault();
        workspaceStore.setActiveActivity("explorer");
        setIsSidebarCollapsed(false);
      } else if (hit("searchWorkspace")) {
        e.preventDefault();
        workspaceStore.setActiveActivity("search");
        setIsSidebarCollapsed(false);
      } else if (hit("focusPRs")) {
        e.preventDefault();
        workspaceStore.setActiveActivity("prs");
        setIsSidebarCollapsed(false);
      } else if (hit("openRepo")) {
        e.preventDefault();
        setIsOpenRepoOpen(true);
      } else if (hit("toggleTheme")) {
        e.preventDefault();
        settingsStore.toggleThemeMode();
      } else if (hit("quickOpen")) {
        e.preventDefault();
        if (!isLoadingApp()) explorerStore.setQuickOpenVisible(true);
      } else if (hit("toggleConsole") || hit("togglePanel")) {
        e.preventDefault();
        setIsConsoleOpen((v) => !v);
      } else if (hit("openHistory")) {
        e.preventDefault();
        handleSelectHistory();
      } else if (hit("viewTimeline")) {
        e.preventDefault();
        handleSelectHistory();
        historyStore.setHistoryMode("timeline");
      } else if (hit("viewGrouped")) {
        e.preventDefault();
        handleSelectHistory();
        historyStore.setHistoryMode("grouped");
      } else if (hit("viewGraph")) {
        e.preventDefault();
        handleSelectHistory();
        historyStore.setHistoryMode("graph");
      } else if (hit("openBranchAudit")) {
        const repo = selectedRepo();
        if (repo) {
          e.preventDefault();
          workspaceStore.openTab({
            id: `branches:${repo.path}`,
            kind: "branches",
            title: `Branches: ${repo.name}`,
            repoPath: repo.path,
            repoName: repo.name,
          });
        }
      } else if (hit("switchBranch")) {
        const repo = selectedRepo();
        if (repo) {
          e.preventDefault();
          setBranchPickerRepo(repo);
        }
      } else if (hit("refreshAll")) {
        e.preventDefault();
        void repoStore.refreshAll();
      } else if (hit("fetchAll")) {
        e.preventDefault();
        void batchStore.runFetchAll();
      } else if (hit("pullAll")) {
        e.preventDefault();
        void batchStore.runPullAll(settingsStore.settings().skipDirtyByDefault);
      } else if (hit("pushAll")) {
        if (!batchStore.isBatchRunning() && repoStore.repositories().length > 0) {
          e.preventDefault();
          batchStore.setIsPushModalOpen(true);
        }
      } else if (hit("splitPaneRight")) {
        e.preventDefault();
        workspaceStore.splitPane(workspaceStore.activePaneId(), undefined, "right");
      } else if (hit("closeAllTabs")) {
        e.preventDefault();
        workspaceStore.closeAllTabsInPane(workspaceStore.activePaneId());
      } else if (hit("closeTab")) {
        const activeId = workspaceStore.activeTabId();
        if (activeId && activeId !== HISTORY_TAB_ID) {
          e.preventDefault();
          workspaceStore.closeTab(activeId);
        }
      } else if (
        hit("nextTab") ||
        hit("prevTab") ||
        (e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && (e.key === "PageDown" || e.key === "PageUp"))
      ) {
        e.preventDefault();
        e.stopPropagation();
        const tabs = workspaceStore.openTabs();
        if (tabs.length > 1) {
          const currentIdx = Math.max(
            0,
            tabs.findIndex((t) => t.id === workspaceStore.activeTabId()),
          );
          const isPrev = hit("prevTab") || e.key === "PageUp";
          const step = isPrev ? -1 : 1;
          const next = tabs[(currentIdx + step + tabs.length) % tabs.length];
          if (next) workspaceStore.setActiveTab(next.id);
        }
      } else if (
        !e.shiftKey &&
        /^[1-9]$/.test(e.key) &&
        (((e.ctrlKey || e.metaKey) && !e.altKey) ||
          (e.altKey && !e.ctrlKey && !e.metaKey))
      ) {
        const tabs = workspaceStore.openTabs();
        if (tabs.length > 0) {
          e.preventDefault();
          const num = Number(e.key);
          const target = num === 9 ? tabs[tabs.length - 1] : tabs[num - 1];
          if (target) workspaceStore.setActiveTab(target.id);
        }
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
        const maxSidebarWidth = Math.max(
          MIN_SIDEBAR_WIDTH,
          window.innerWidth - 64,
        );
        setSidebarWidth(
          Math.max(
            MIN_SIDEBAR_WIDTH,
            Math.min(maxSidebarWidth, dragStartWidth + delta),
          ),
        );
      }
      if (isDraggingVertical()) {
        const maxChangesHeight = Math.max(120, window.innerHeight - 104);
        setChangesViewHeight(
          Math.max(
            120,
            Math.min(maxChangesHeight, window.innerHeight - e.clientY - 24),
          ),
        );
      }
    };

    const handleBeforeUnload = () => {
      if (sessionHydrated() && settingsStore.settings().restoreSessionOnStartup) {
        const wsId = workspaceManagerStore.activeWorkspace()?.id ?? "default";
        saveWorkspaceSession(wsId, workspaceStore.exportSessionSnapshot());
      }
    };

    const removeOverflowTooltips = installOverflowTooltips();
    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("focus", handleFocus);
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("mouseup", handleMouseUp);
    window.addEventListener("mousemove", handleMouseMove);

    onCleanup(() => {
      removeOverflowTooltips();
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("focus", handleFocus);
      clearInterval(pollTimer);
      clearTimeout(updateCheckTimer);
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("mouseup", handleMouseUp);
      window.removeEventListener("mousemove", handleMouseMove);
    });
  });

  return (
    <div class="flex flex-col h-screen w-screen bg-theme-canvas text-theme-text font-sans overflow-hidden select-none">
      <LoadingScreen isVisible={isLoadingApp()} statusText={loadingStatus()} />

      <TopToolbar
        onOpenRepoClick={() => setIsOpenRepoOpen(true)}
        isSidebarCollapsed={isSidebarCollapsed()}
        onToggleSidebar={toggleSidebar}
        isLayoutModified={isLayoutModified()}
        onResetLayout={resetLayout}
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
          onSelectActivity={(activity) => {
            if (isSettingsOpen()) setIsSettingsOpen(false);
            handleSelectActivity(activity);
          }}
          onSettingsClick={() => setIsSettingsOpen((open) => !open)}
        />

        <Show
          when={!isSettingsOpen()}
          fallback={<SettingsPage onClose={() => setIsSettingsOpen(false)} />}
        >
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

          <WorkspacePaneGroup
            selectedRepo={selectedRepo()}
            diffTabId={DIFF_TAB_ID}
            onOpenRepo={() => setIsOpenRepoOpen(true)}
            onBranchPickerOpen={setBranchPickerRepo}
          />
        </Show>
      </div>

      <OutputConsoleDrawer
        isOpen={isConsoleOpen()}
        onClose={() => setIsConsoleOpen(false)}
      />

      <StatusBar
        onBranchClick={(repo) => setBranchPickerRepo(repo)}
        onDiagnosticsClick={() => setIsDiagnosticsOpen(true)}
        isConsoleOpen={isConsoleOpen()}
        onToggleConsole={() => setIsConsoleOpen((v) => !v)}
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
      <DiagnosticsModal
        isOpen={isDiagnosticsOpen()}
        onClose={() => setIsDiagnosticsOpen(false)}
      />
      <ErrorDialog onOpenDiagnostics={() => setIsDiagnosticsOpen(true)} />
      <ConfirmModal />
      <UpdateModal />
      <QuickOpenModal />
      <PullAllModal />
      <PushReviewModal />
    </div>
  );
};
