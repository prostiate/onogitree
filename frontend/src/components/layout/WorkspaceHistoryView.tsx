import { Show, type Component } from "solid-js";
import { FolderGit2, Plus } from "lucide-solid";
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
          <h2 class="text-section text-theme-text mb-1">
            No Repository Selected
          </h2>
          <p class="text-meta max-w-sm mb-4">
            Open a repository from the sidebar or click Open Repo to scan a
            folder containing multiple Git projects.
          </p>
          <button
            type="button"
            onClick={() => props.onOpenRepo()}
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
            onBranchPickerOpen={() => props.onBranchPickerOpen(repo())}
          />
        </div>
      )}
    </Show>
  </HistoryCanvas>
);
