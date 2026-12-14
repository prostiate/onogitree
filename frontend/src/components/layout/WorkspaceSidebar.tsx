import { Component, Match, Show, Switch, createSignal } from "solid-js";
import { FolderTree, GitPullRequest } from "lucide-solid";
import { ChangesView } from "../repository/ChangesView";
import { RepoTree } from "../repository/RepoTree";
import { MultiRepoChangesPanel } from "../repository/changes/MultiRepoChangesPanel";
import {
  workspaceStore,
  type WorkspaceActivity,
} from "../../store/workspaceStore";
import type { RepoStatus } from "../../types/git";

interface WorkspaceSidebarProps {
  activeActivity: WorkspaceActivity;
  width: number;
  changesViewHeight: number;
  isDraggingWidth: boolean;
  onStartVerticalResize: () => void;
  onResetVerticalResize: () => void;
  onOpenRepoModal: () => void;
  onFocusRepo: () => void;
  onBranchPickerOpen: (repo: RepoStatus) => void;
}

const SidebarEmptyState: Component<{
  title: string;
  description: string;
  icon: () => ReturnType<typeof GitPullRequest>;
}> = (props) => (
  <div class="flex-1 flex flex-col items-center justify-center p-6 text-center gap-2">
    {props.icon()}
    <h2 class="text-section text-theme-text">{props.title}</h2>
    <p class="text-meta text-theme-muted max-w-[240px]">{props.description}</p>
  </div>
);

export const WorkspaceSidebar: Component<WorkspaceSidebarProps> = (props) => {
  const [isReposExpanded, setIsReposExpanded] = createSignal(true);
  const [isChangesExpanded, setIsChangesExpanded] = createSignal(true);

  const toggleReposAccordion = () => {
    if (isReposExpanded() && !isChangesExpanded()) setIsChangesExpanded(true);
    setIsReposExpanded((v) => !v);
  };

  const toggleChangesAccordion = () => {
    if (isChangesExpanded() && !isReposExpanded()) setIsReposExpanded(true);
    setIsChangesExpanded((v) => !v);
  };

  return (
    <aside
      style={{ width: `${props.width}px` }}
      class={`flex flex-col bg-theme-surface flex-shrink-0 select-none overflow-hidden ${
        props.isDraggingWidth ? "" : "transition-[width] duration-150"
      }`}
    >
      <Switch>
        <Match when={props.activeActivity === "git"}>
          <div
            class={`overflow-hidden transition-all ${
              isReposExpanded()
                ? isChangesExpanded()
                  ? "flex-1 min-h-[120px]"
                  : "flex-1"
                : "flex-shrink-0"
            }`}
          >
            <RepoTree
              onOpenRepoModal={props.onOpenRepoModal}
              onFocusRepo={props.onFocusRepo}
              onBranchPickerOpen={props.onBranchPickerOpen}
              isExpanded={isReposExpanded()}
              onToggleExpand={toggleReposAccordion}
            />
          </div>

          <Show when={isReposExpanded() && isChangesExpanded()}>
            <div
              onMouseDown={() => props.onStartVerticalResize()}
              onDblClick={() => props.onResetVerticalResize()}
              class="h-1 hover:h-1.5 bg-theme-border hover:bg-theme-accent cursor-row-resize transition-all z-10 flex-shrink-0 flex items-center justify-center group"
              title="Drag to resize Source Control view (Double-click to reset)"
            >
              <div class="w-8 h-0.5 bg-theme-muted/50 group-hover:bg-theme-accent rounded-full" />
            </div>
          </Show>

          <div
            style={
              isReposExpanded() && isChangesExpanded()
                ? { height: `${props.changesViewHeight}px` }
                : undefined
            }
            class={`overflow-hidden transition-all ${
              isChangesExpanded()
                ? isReposExpanded()
                  ? "flex-shrink-0"
                  : "flex-1"
                : "flex-shrink-0"
            }`}
          >
            <Show
              when={workspaceStore.effectiveRepoPaths().length > 1}
              fallback={
                <ChangesView
                  isExpanded={isChangesExpanded()}
                  onToggleAccordion={toggleChangesAccordion}
                />
              }
            >
              <MultiRepoChangesPanel
                isExpanded={isChangesExpanded()}
                onToggleAccordion={toggleChangesAccordion}
              />
            </Show>
          </div>
        </Match>

        <Match when={props.activeActivity === "prs"}>
          <SidebarEmptyState
            title="Pull Requests"
            description="Cross-repository pull requests and review queues will appear here once GitHub integration is connected."
            icon={() => (
              <GitPullRequest class="w-8 h-8 text-theme-muted opacity-60" />
            )}
          />
        </Match>

        <Match when={props.activeActivity === "explorer"}>
          <SidebarEmptyState
            title="Code Explorer"
            description="Browse files across workspace repositories and open them in the wide canvas reader."
            icon={() => (
              <FolderTree class="w-8 h-8 text-theme-muted opacity-60" />
            )}
          />
        </Match>
      </Switch>
    </aside>
  );
};
