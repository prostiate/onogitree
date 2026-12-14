import { createMemo, createSignal, For, Show, type Component } from "solid-js";
import { ChevronRight } from "lucide-solid";
import { repoStore } from "../../../store/repoStore";
import { workspaceStore } from "../../../store/workspaceStore";
import type { FileStatus, RepoStatus } from "../../../types/git";
import { sortFiles } from "../../../utils/fileTree";
import { CommitComposer } from "./CommitComposer";
import { StagedSection } from "./StagedSection";
import { UnstagedSection } from "./UnstagedSection";
import {
  WorkingTreeFileMenu,
  type WorkingTreeFileTarget,
} from "./WorkingTreeFileMenu";

interface MultiRepoChangesPanelProps {
  isExpanded: boolean;
  onToggleAccordion: () => void;
}

const RepoChanges: Component<{ repo: RepoStatus }> = (props) => {
  const [hasOpened, setHasOpened] = createSignal(false);
  const [contextMenu, setContextMenu] =
    createSignal<WorkingTreeFileTarget | null>(null);
  const files = createMemo(() => sortFiles(props.repo.files ?? [], "path"));
  const staged = createMemo(() => files().filter((file) => file.staged));
  const unstaged = createMemo(() => files().filter((file) => !file.staged));
  const openContextMenu = (event: MouseEvent, file: FileStatus) =>
    setContextMenu({ x: event.clientX, y: event.clientY, file });

  return (
    <details
      class="group border-b border-theme-border"
      onToggle={(event) => {
        if (event.currentTarget.open) setHasOpened(true);
        else setContextMenu(null);
      }}
    >
      <summary class="flex cursor-pointer list-none items-center gap-2 px-3 py-1.5 hover:bg-theme-hover focus-visible:outline-offset-[-2px] [&::-webkit-details-marker]:hidden">
        <ChevronRight
          size={14}
          class="shrink-0 text-theme-muted group-open:rotate-90"
          aria-hidden="true"
        />
        <span
          class="min-w-0 flex-1 truncate text-row font-medium"
          title={props.repo.path}
        >
          {props.repo.name}
        </span>
        <span class="shrink-0 tabular-nums text-meta text-theme-muted">
          {props.repo.changedFilesCount
            ? `${props.repo.changedFilesCount} changed`
            : "Clean"}
        </span>
      </summary>
      <Show when={hasOpened()}>
        <div class="space-y-2.5 bg-theme-canvas px-3 pb-3 pt-2">
          <CommitComposer repo={props.repo} stagedCount={staged().length} />
          <Show when={props.repo.hasConflicts}>
            <p class="text-meta text-theme-deleted">
              Resolve conflicts before committing.
            </p>
          </Show>
          <StagedSection
            repoPath={props.repo.path}
            files={staged()}
            onContextMenu={openContextMenu}
          />
          <UnstagedSection
            repoPath={props.repo.path}
            files={unstaged()}
            onContextMenu={openContextMenu}
          />
          <Show when={contextMenu()}>
            {(target) => (
              <WorkingTreeFileMenu
                repoPath={props.repo.path}
                target={target()}
                onClose={() => setContextMenu(null)}
              />
            )}
          </Show>
        </div>
      </Show>
    </details>
  );
};

export const MultiRepoChangesPanel: Component<MultiRepoChangesPanelProps> = (
  props,
) => {
  const repositories = createMemo(
    () => new Map(repoStore.repositories().map((repo) => [repo.path, repo])),
  );

  return (
    <section
      aria-label="Changes"
      class="flex h-full min-h-0 flex-col bg-theme-surface"
    >
      <button
        type="button"
        class="flex shrink-0 cursor-pointer items-center gap-2 border-y border-theme-border px-3 py-2 text-left text-section hover:bg-theme-hover focus-visible:outline-offset-[-2px]"
        aria-expanded={props.isExpanded}
        onClick={props.onToggleAccordion}
      >
        <ChevronRight
          size={14}
          class="shrink-0 text-theme-muted"
          classList={{ "rotate-90": props.isExpanded }}
          aria-hidden="true"
        />
        Changes
      </button>
      <div class="min-h-0 flex-1 overflow-y-auto" hidden={!props.isExpanded}>
        <For each={workspaceStore.effectiveRepoPaths()}>
          {(path) => (
            <Show when={repositories().get(path)}>
              {(repo) => <RepoChanges repo={repo()} />}
            </Show>
          )}
        </For>
      </div>
    </section>
  );
};
