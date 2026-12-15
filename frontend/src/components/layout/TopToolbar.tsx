import { Component, Show, onMount, onCleanup } from "solid-js";
import {
  FolderPlus,
  Search,
  ArrowDownToLine,
  RefreshCw,
  ArrowUpFromLine,
  Zap,
  Loader2,
  PanelLeft,
  PanelRight,
  ArrowLeftRight,
  Sun,
  Moon,
  RotateCcw,
} from "../../icons";
import { repoStore } from "../../store/repoStore";
import { batchStore } from "../../store/batchStore";
import { settingsStore } from "../../store/settingsStore";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";

interface TopToolbarProps {
  onOpenRepoClick: () => void;
  isSidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
  isLayoutModified?: boolean;
  onResetLayout?: () => void;
}

const toolbarBtn =
  "flex items-center gap-1 px-2 py-1 bg-theme-elevated hover:bg-theme-hover disabled:opacity-40 disabled:cursor-not-allowed border border-theme-border rounded-lg text-theme-text transition-colors cursor-pointer";

const iconBtn =
  "p-1.5 rounded-lg border border-theme-border bg-theme-elevated hover:bg-theme-hover text-theme-muted hover:text-theme-text transition-colors cursor-pointer flex-shrink-0 disabled:opacity-40 disabled:cursor-default";

export const TopToolbar: Component<TopToolbarProps> = (props) => {
  const isDarkMode = () => settingsStore.resolvedThemeMode() === "dark";
  const sidebarSide = () => settingsStore.settings().sidebarSide;

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) return;
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "l") {
      e.preventDefault();
      settingsStore.toggleThemeMode();
    }
  };

  onMount(() => {
    window.addEventListener("keydown", handleKeyDown);
  });

  onCleanup(() => {
    window.removeEventListener("keydown", handleKeyDown);
  });

  return (
    <header class="h-10 bg-theme-surface border-b border-theme-border px-3 flex items-center justify-between gap-2 select-none text-xs">
      {/* Left zone: Workspace, Open Repo & Global Search */}
      <div class="flex items-center gap-1.5 sm:gap-2 min-w-0">
        <WorkspaceSwitcher />

        <button
          type="button"
          onClick={props.onOpenRepoClick}
          class={`${toolbarBtn} px-2.5 font-medium flex-shrink-0`}
          title="Open or Scan Git Repositories (Ctrl+O)"
        >
          <FolderPlus class="w-3.5 h-3.5 text-theme-accent" />
          <span class="hidden sm:inline">Open Repo</span>
        </button>

        <div class="relative flex items-center min-w-0">
          <Search class="w-3.5 h-3.5 text-theme-muted absolute left-2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search repos, branches (Ctrl+K)..."
            value={repoStore.searchQuery()}
            onInput={(e) => repoStore.setSearchQuery(e.currentTarget.value)}
            class="w-32 sm:w-44 md:w-56 pl-7 pr-2 py-1 bg-theme-canvas border border-theme-border rounded-lg text-theme-text placeholder:text-theme-muted/70 focus:outline-none focus:border-theme-accent transition-all text-xs"
          />
        </div>
      </div>

      {/* Center zone: Brand & Batch Progress */}
      <div class="hidden md:flex items-center gap-2">
        <span class="font-semibold text-theme-text tracking-wide flex items-center gap-1.5">
          <span class="text-theme-added">🌳</span> OnoGitTree
        </span>
        <Show when={batchStore.isBatchRunning()}>
          <div class="flex items-center gap-1 text-theme-accent bg-theme-accent-soft px-2 py-0.5 rounded text-[11px] animate-pulse">
            <Loader2 class="w-3 h-3 animate-spin" />
            <span>Processing batch {batchStore.batchAction()}...</span>
          </div>
        </Show>
      </div>

      {/* Right zone: Git Sync Actions | Theme & Layout Controls */}
      <div class="flex items-center gap-1 sm:gap-1.5 flex-shrink-0">
        <button
          type="button"
          onClick={() => batchStore.runFetchAll()}
          disabled={
            batchStore.isBatchRunning() || repoStore.repositories().length === 0
          }
          class={toolbarBtn}
          title="Fetch all remotes and prune references"
        >
          <RefreshCw
            class={`w-3.5 h-3.5 text-theme-accent ${batchStore.isBatchRunning() && batchStore.batchAction() === "fetch" ? "animate-spin" : ""}`}
          />
          <span class="font-medium hidden sm:inline">Fetch All</span>
        </button>

        <button
          type="button"
          onClick={() => batchStore.setIsPullModalOpen(true)}
          disabled={
            batchStore.isBatchRunning() || repoStore.repositories().length === 0
          }
          class={toolbarBtn}
          title="Pull all repositories (with safeguards)"
        >
          <ArrowDownToLine class="w-3.5 h-3.5 text-theme-added" />
          <span class="font-medium hidden sm:inline">Pull All</span>
        </button>

        <button
          type="button"
          onClick={() => batchStore.setIsPushModalOpen(true)}
          disabled={
            batchStore.isBatchRunning() || repoStore.repositories().length === 0
          }
          class={toolbarBtn}
          title="Review and push repositories with unpushed commits"
        >
          <ArrowUpFromLine class="w-3.5 h-3.5 text-theme-accent" />
          <span class="font-medium hidden sm:inline">Push All</span>
        </button>

        <button
          type="button"
          onClick={() => repoStore.refreshAll()}
          disabled={repoStore.isLoading()}
          class={iconBtn}
          aria-label="Refresh working tree and branch status"
          title="Refresh working tree and branch status"
        >
          <Zap
            class={`w-3.5 h-3.5 text-theme-modified ${repoStore.isLoading() ? "animate-spin" : ""}`}
          />
        </button>

        <span
          aria-hidden="true"
          class="w-px h-4 bg-theme-border mx-0.5 flex-shrink-0"
        />

        <button
          type="button"
          onClick={() => settingsStore.toggleThemeMode()}
          class={iconBtn}
          aria-label={isDarkMode() ? "Switch to Light" : "Switch to Dark"}
          title={
            isDarkMode()
              ? "Switch to Light mode (Ctrl+Shift+L)"
              : "Switch to Dark mode (Ctrl+Shift+L)"
          }
        >
          <Show
            when={isDarkMode()}
            fallback={<Moon class="w-3.5 h-3.5 text-theme-accent" />}
          >
            <Sun class="w-3.5 h-3.5 text-theme-modified" />
          </Show>
        </button>

        <button
          type="button"
          onClick={() => settingsStore.toggleSidebarSide()}
          aria-label={
            sidebarSide() === "right"
              ? "Dock sidebar on left"
              : "Dock sidebar on right"
          }
          title={
            sidebarSide() === "right"
              ? "Dock sidebar on left"
              : "Dock sidebar on right"
          }
          class={iconBtn}
        >
          <ArrowLeftRight class="w-3.5 h-3.5" />
        </button>

        <Show when={props.onResetLayout && props.isLayoutModified}>
          <button
            type="button"
            onClick={props.onResetLayout}
            aria-label="Reset UI layout to default"
            title="Reset sidebar width & Source Control height to default"
            class={iconBtn}
          >
            <RotateCcw class="w-3.5 h-3.5" />
          </button>
        </Show>

        <Show when={props.onToggleSidebar}>
          <button
            type="button"
            onClick={props.onToggleSidebar}
            aria-label={
              props.isSidebarCollapsed
                ? "Expand Sidebar (Ctrl+B)"
                : "Collapse Sidebar (Ctrl+B)"
            }
            class={`p-1.5 rounded-lg border transition-colors cursor-pointer flex-shrink-0 ${
              props.isSidebarCollapsed
                ? "bg-theme-accent-soft text-theme-accent border-theme-accent/40 hover:bg-theme-accent-soft/80"
                : "bg-theme-elevated hover:bg-theme-hover border-theme-border text-theme-muted hover:text-theme-text"
            }`}
            title={
              props.isSidebarCollapsed
                ? "Expand Sidebar (Ctrl+B)"
                : "Collapse Sidebar (Ctrl+B)"
            }
          >
            <Show
              when={sidebarSide() === "right"}
              fallback={<PanelLeft class="w-3.5 h-3.5" />}
            >
              <PanelRight class="w-3.5 h-3.5" />
            </Show>
          </button>
        </Show>
      </div>
    </header>
  );
};
