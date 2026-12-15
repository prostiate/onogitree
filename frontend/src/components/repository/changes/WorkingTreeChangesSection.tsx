import { For, Show, type Component } from "solid-js";
import { Minus, Plus } from "../../../icons";
import { repoStore } from "../../../store/repoStore";
import { workspaceStore } from "../../../store/workspaceStore";
import type { FileStatus } from "../../../types/git";
import type { FileTreeNode } from "../../../utils/fileTree";
import { FileIcon } from "../../common/FileIcon";
import { GenericFileTree } from "../../common/GenericFileTree";
import { StatusBadge } from "../../common/StatusBadge";

export interface WorkingTreeChangesProps {
  repoPath: string;
  files: FileStatus[];
  tree?: FileTreeNode[];
  viewMode?: "list" | "tree";
  isFolderCollapsed?: (folderId: string) => boolean;
  onToggleFolder?: (folderId: string) => void;
  onContextMenu: (event: MouseEvent, file: FileStatus) => void;
}

interface WorkingTreeChangesSectionProps extends WorkingTreeChangesProps {
  staged: boolean;
}

export const WorkingTreeChangesSection: Component<
  WorkingTreeChangesSectionProps
> = (props) => {
  const action = () => (props.staged ? "Unstage" : "Stage");
  const stage = (paths: string[]) =>
    props.staged
      ? repoStore.unstageFiles(props.repoPath, paths)
      : repoStore.stageFiles(props.repoPath, paths);
  const isSelected = (file: FileStatus) => {
    const diff = repoStore.selectedFileDiff();
    return (
      diff?.repoPath === props.repoPath &&
      diff.staged === props.staged &&
      !diff.commitHash &&
      diff.filePath === file.path
    );
  };

  const fileRow = (file: FileStatus, name: string, indent = 8) => (
    <div
      class="flex items-center gap-1 rounded border border-theme-border pr-1 hover:bg-theme-hover"
      classList={{ "bg-theme-accent-soft": isSelected(file) }}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
        props.onContextMenu(event, file);
      }}
    >
      <button
        type="button"
        class="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded py-1 text-left font-mono text-meta focus-visible:outline-offset-[-2px]"
        style={{ "padding-left": `${indent}px` }}
        title={file.path}
        aria-pressed={isSelected(file)}
        onClick={() =>
          repoStore.selectFileForDiff(
            file.path,
            props.staged,
            undefined,
            props.repoPath,
          )
        }
        onDblClick={() => {
          const label = file.path.split("/").filter(Boolean).pop() || file.path;
          workspaceStore.openTab({
            id: `diff:${props.repoPath}:${file.path}:${props.staged}:`,
            kind: "diff",
            title: label,
            repoPath: props.repoPath,
            filePath: file.path,
            staged: props.staged,
            isPreview: false,
          });
        }}
      >
        <FileIcon filePath={file.path} size={14} class="shrink-0" />
        <StatusBadge status={file.status} variant="compact" />
        <span class="truncate">{name}</span>
      </button>
      <button
        type="button"
        onClick={() => void stage([file.path])}
        class="shrink-0 cursor-pointer rounded p-0.5 text-theme-muted hover:bg-theme-elevated hover:text-theme-text"
        title={`${action()} file`}
        aria-label={`${action()} ${file.path}`}
      >
        {props.staged ? <Minus size={14} /> : <Plus size={14} />}
      </button>
    </div>
  );

  return (
    <Show when={props.files.length}>
      <div>
        <div class="mb-1 flex items-center justify-between gap-2 text-meta text-theme-muted">
          <span class="font-semibold">
            {props.staged ? "Staged changes" : "Unstaged changes"} (
            {props.files.length})
          </span>
          <button
            type="button"
            onClick={() => void stage([])}
            class="shrink-0 cursor-pointer rounded px-1 hover:bg-theme-hover hover:text-theme-text"
          >
            {action()} All
          </button>
        </div>
        <Show
          when={props.viewMode === "tree" && props.tree}
          fallback={
            <div class="space-y-0.5">
              <For each={props.files}>{(file) => fileRow(file, file.path)}</For>
            </div>
          }
        >
          {(tree) => (
            <GenericFileTree
              nodes={tree()}
              isExpanded={(id) => !props.isFolderCollapsed?.(id)}
              onToggleFolder={(id) => props.onToggleFolder?.(id)}
              renderItem={(file, node, depth) =>
                fileRow(file, node.name, depth * 12 + 18)
              }
            />
          )}
        </Show>
      </div>
    </Show>
  );
};
