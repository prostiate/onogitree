import { For, Show, type Component } from "solid-js";
import { FolderGit2, Layers, Plus, Upload } from "lucide-solid";
import { workspaceManagerStore } from "../../store/workspaceManagerStore";
import type { RepoStatus } from "../../types/git";
import { HistoryCanvas } from "../history/HistoryCanvas";
import { RepoDashboard } from "../repository/RepoDashboard";

interface WorkspaceHistoryViewProps {
  repo: RepoStatus | null | undefined;
  onOpenRepo: () => void;
  onBranchPickerOpen: (repo: RepoStatus) => void;
}

export const WorkspaceHistoryView: Component<WorkspaceHistoryViewProps> = (
  props,
) => (
  <HistoryCanvas>
    <Show
      when={props.repo}
      fallback={
        <div class="flex-1 flex flex-col items-center justify-center p-8 text-center text-theme-muted">
          <FolderGit2 class="w-12 h-12 text-theme-muted mb-3 opacity-40" />
          <h2 class="text-title text-theme-text mb-1">
            {workspaceManagerStore.activeWorkspace()
              ? workspaceManagerStore.activeWorkspace()!.name
              : "Welcome to OnoGitTree"}
          </h2>
          <p class="text-meta max-w-md mb-5">
            Open a saved workspace, import a{" "}
            <code class="font-mono">.onogitree-workspace</code> file, or add
            multiple Git repositories to get started.
          </p>

          <div class="flex flex-wrap items-center justify-center gap-2 mb-6">
            <button
              type="button"
              onClick={() => props.onOpenRepo()}
              class="px-4 py-2 bg-theme-accent text-theme-on-accent hover:opacity-90 font-medium rounded-lg text-meta flex items-center gap-1.5 cursor-pointer"
            >
              <Plus class="w-4 h-4" />
              <span>Add / Scan Repositories</span>
            </button>
            <button
              type="button"
              onClick={() => void workspaceManagerStore.importWorkspaceFile()}
              class="px-4 py-2 bg-theme-elevated border border-theme-control-border text-theme-text hover:bg-theme-hover font-medium rounded-lg text-meta flex items-center gap-1.5 cursor-pointer"
            >
              <Upload class="w-4 h-4" />
              <span>Open Workspace File</span>
            </button>
          </div>

          <Show when={workspaceManagerStore.workspaces().length > 0}>
            <div class="w-full max-w-md text-left">
              <p class="text-[11px] font-semibold uppercase tracking-wider text-theme-muted mb-2 px-1">
                Saved Workspaces
              </p>
              <div class="rounded-lg border border-theme-border bg-theme-surface divide-y divide-theme-border overflow-hidden">
                <For each={workspaceManagerStore.workspaces()}>
                  {(ws) => (
                    <button
                      type="button"
                      onClick={() =>
                        void workspaceManagerStore.switchWorkspace(ws.id)
                      }
                      class="w-full flex items-center justify-between gap-3 px-3 py-2 text-left hover:bg-theme-hover cursor-pointer"
                    >
                      <span class="flex items-center gap-2 min-w-0">
                        <Layers class="w-4 h-4 text-theme-accent shrink-0" />
                        <span class="truncate font-medium text-theme-text text-row">
                          {ws.name}
                        </span>
                      </span>
                      <span class="text-meta tabular-nums text-theme-muted shrink-0">
                        {ws.repos?.length ?? 0}{" "}
                        {(ws.repos?.length ?? 0) === 1 ? "repo" : "repos"}
                      </span>
                    </button>
                  )}
                </For>
              </div>
            </div>
          </Show>
        </div>
      }
    >
      {(repo) => (
        <div class="flex-1 flex flex-col overflow-hidden">
          <RepoDashboard
            repo={repo()}
            onBranchPickerOpen={() => props.onBranchPickerOpen(repo())}
          />
        </div>
      )}
    </Show>
  </HistoryCanvas>
);
