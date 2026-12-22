import {
  FileCode,
  FolderOpen,
  LocateFixed,
  Minus,
  Plus,
  Trash2,
  EyeOff,
  Copy,
} from "../../../icons";
import type { Component } from "solid-js";
import { explorerStore } from "../../../store/explorerStore";
import { repoStore } from "../../../store/repoStore";
import { confirmStore } from "../../../store/confirmStore";
import type { FileStatus } from "../../../types/git";
import { joinFullPath, parentDir } from "../../../utils/pathHelpers";
import { ContextMenu, type MenuItem } from "../../common/ContextMenu";

export interface WorkingTreeFileTarget {
  x: number;
  y: number;
  file: FileStatus;
}

interface WorkingTreeFileMenuProps {
  repoPath: string;
  target: WorkingTreeFileTarget;
  onClose: () => void;
}

export const WorkingTreeFileMenu: Component<WorkingTreeFileMenuProps> = (
  props,
) => {
  const items = (): MenuItem[] => {
    const { file } = props.target;
    const repoPath = props.repoPath;
    const fullPath = joinFullPath(repoPath, file.path);
    const dirPath = parentDir(fullPath);
    return [
      {
        id: "open-file-tab",
        label: "Open File in Tab",
        icon: <FileCode size={14} class="text-theme-accent" />,
        onClick: () => void explorerStore.openFile(repoPath, file.path),
      },
      {
        id: "reveal-in-explorer",
        label: "Reveal in Code Explorer",
        icon: <LocateFixed size={14} class="text-theme-accent" />,
        onClick: () => void explorerStore.revealFile(repoPath, file.path),
      },
      {
        id: "open-folder",
        label: "Open Containing Folder",
        icon: <FolderOpen size={14} class="text-theme-accent" />,
        onClick: () => repoStore.openPath(dirPath),
      },
      { id: "div-1", label: "", divider: true },
      {
        id: "stage-toggle",
        label: file.staged ? "Unstage Changes" : "Stage Changes",
        icon: file.staged ? <Minus size={14} /> : <Plus size={14} />,
        onClick: () =>
          file.staged
            ? repoStore.unstageFiles(repoPath, [file.path])
            : repoStore.stageFiles(repoPath, [file.path]),
      },
      {
        id: "discard",
        label: "Discard Changes...",
        icon: <Trash2 size={14} class="text-theme-deleted" />,
        danger: true,
        onClick: () => {
          void confirmStore
            .confirm({
              title: "Discard Changes",
              message: `Discard all uncommitted changes to "${file.path}"?\nThis cannot be undone.`,
              confirmLabel: "Discard",
              danger: true,
            })
            .then((ok) => {
              if (ok) void repoStore.discardFiles(repoPath, [file.path]);
            });
        },
      },
      {
        id: "gitignore",
        label: "Add to .gitignore",
        icon: <EyeOff size={14} />,
        onClick: () => repoStore.addToGitignore(repoPath, file.path),
      },
      { id: "div-2", label: "", divider: true },
      {
        id: "copy-rel",
        label: "Copy Relative Path",
        icon: <Copy size={14} />,
        onClick: () => navigator.clipboard.writeText(file.path),
      },
      {
        id: "copy-full",
        label: "Copy Full Path",
        icon: <Copy size={14} />,
        onClick: () => navigator.clipboard.writeText(fullPath),
      },
    ];
  };
  return (
    <ContextMenu
      x={props.target.x}
      y={props.target.y}
      isOpen
      items={items()}
      onClose={props.onClose}
    />
  );
};
