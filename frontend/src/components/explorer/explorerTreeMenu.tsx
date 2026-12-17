import {
  Copy,
  ExternalLink,
  FilePlus,
  FolderPlus,
  Pencil,
  Trash2,
} from "../../icons";
import { explorerBridge } from "../../services/explorerBridge";
import type { MenuItem } from "../common/ContextMenu";
import type { ExplorerPromptState } from "./ExplorerPathModal";

export interface ExplorerMenuTarget {
  repoPath: string;
  relPath: string;
  name: string;
  isDir: boolean;
  isRepoRoot: boolean;
  x: number;
  y: number;
}

export function fullAbsPath(repoPath: string, relPath: string): string {
  const sep = repoPath.includes("\\") && !repoPath.includes("/") ? "\\" : "/";
  const rel = sep === "\\" ? relPath.replaceAll("/", "\\") : relPath;
  if (!rel) return repoPath;
  return repoPath.endsWith(sep) ? `${repoPath}${rel}` : `${repoPath}${sep}${rel}`;
}

export function buildExplorerMenuItems(
  target: ExplorerMenuTarget,
  onPrompt: (state: ExplorerPromptState) => void,
  onDelete: (target: ExplorerMenuTarget) => void,
): MenuItem[] {
  const parentDir = target.isDir
    ? target.relPath
    : target.relPath.includes("/")
      ? target.relPath.slice(0, target.relPath.lastIndexOf("/"))
      : "";

  const items: MenuItem[] = [
    {
      id: "new-file",
      label: "New File…",
      icon: <FilePlus class="size-3.5" />,
      onClick: () =>
        onPrompt({
          kind: "new-file",
          repoPath: target.repoPath,
          baseDir: parentDir,
          initialValue: "",
        }),
    },
    {
      id: "new-folder",
      label: "New Folder…",
      icon: <FolderPlus class="size-3.5" />,
      onClick: () =>
        onPrompt({
          kind: "new-folder",
          repoPath: target.repoPath,
          baseDir: parentDir,
          initialValue: "",
        }),
    },
  ];

  if (!target.isRepoRoot) {
    items.push(
      { id: "sep-1", label: "", divider: true },
      {
        id: "rename",
        label: "Rename…",
        icon: <Pencil class="size-3.5" />,
        onClick: () =>
          onPrompt({
            kind: "rename",
            repoPath: target.repoPath,
            baseDir: parentDir,
            targetPath: target.relPath,
            isDir: target.isDir,
            initialValue: target.relPath,
          }),
      },
      {
        id: "delete",
        label: "Delete…",
        icon: <Trash2 class="size-3.5" />,
        danger: true,
        onClick: () => onDelete(target),
      },
    );
  }

  items.push(
    { id: "sep-2", label: "", divider: true },
    {
      id: "copy-full",
      label: "Copy Path",
      icon: <Copy class="size-3.5" />,
      onClick: () =>
        void navigator.clipboard?.writeText(
          fullAbsPath(target.repoPath, target.relPath),
        ),
    },
  );

  if (!target.isRepoRoot) {
    items.push({
      id: "copy-rel",
      label: "Copy Relative Path",
      icon: <Copy class="size-3.5" />,
      onClick: () => void navigator.clipboard?.writeText(target.relPath),
    });
  }

  if (!target.isDir) {
    items.push({
      id: "open-ext",
      label: "Open in VS Code",
      icon: <ExternalLink class="size-3.5" />,
      onClick: () =>
        void explorerBridge.openFileInExternalEditor(
          target.repoPath,
          target.relPath,
          "code",
        ),
    });
  }

  return items;
}
