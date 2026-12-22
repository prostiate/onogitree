import {
  Copy,
  ExternalLink,
  Eye,
  FileCode2,
  FolderOpen,
  LocateFixed,
  Minus,
  Plus,
  Trash2,
} from "../../../icons";
import { explorerBridge } from "../../../services/explorerBridge";
import { confirmStore } from "../../../store/confirmStore";
import { explorerStore } from "../../../store/explorerStore";
import { repoStore } from "../../../store/repoStore";
import { joinFullPath, parentDir } from "../../../utils/pathHelpers";
import type { FileDiffSection } from "../../../utils/unifiedDiff";
import type { MenuItem } from "../../common/ContextMenu";

export interface DiffFileMenuContext {
  repoPath?: string;
  section: FileDiffSection;
  isWorkingTree?: boolean;
  staged?: boolean;
  onOpenFile?: (filePath: string) => void;
}

export function buildDiffFileContextMenu(
  ctx: DiffFileMenuContext,
): MenuItem[] {
  const relPath = ctx.section.filePath;
  const fullPath = ctx.repoPath ? joinFullPath(ctx.repoPath, relPath) : relPath;
  const lower = relPath.toLowerCase();
  const isMd =
    lower.endsWith(".md") ||
    lower.endsWith(".mdx") ||
    lower.endsWith(".markdown");

  const items: MenuItem[] = [];

  if (ctx.onOpenFile) {
    items.push({
      id: "open-file-tab",
      label: isMd ? "Preview Markdown in Tab" : "Open File in Tab",
      icon: isMd ? (
        <Eye class="w-3.5 h-3.5" />
      ) : (
        <FileCode2 class="w-3.5 h-3.5" />
      ),
      onClick: () => ctx.onOpenFile?.(relPath),
    });
  }

  if (ctx.repoPath) {
    const repoPath = ctx.repoPath;
    items.push(
      {
        id: "reveal-in-explorer",
        label: "Reveal in Code Explorer",
        icon: <LocateFixed class="w-3.5 h-3.5" />,
        onClick: () => void explorerStore.revealFile(repoPath, relPath),
      },
      {
        id: "open-external-editor",
        label: "Open in External Editor",
        icon: <ExternalLink class="w-3.5 h-3.5" />,
        onClick: () =>
          void explorerBridge
            .openFileInExternalEditor(repoPath, relPath, "code")
            .catch((err) => console.error("Open in editor failed:", err)),
      },
      {
        id: "open-folder",
        label: "Open Containing Folder",
        icon: <FolderOpen class="w-3.5 h-3.5" />,
        onClick: () => void repoStore.openPath(parentDir(fullPath)),
      },
    );
  }

  items.push(
    { id: "sep-copy", label: "", divider: true },
    {
      id: "copy-rel-path",
      label: "Copy Relative Path",
      icon: <Copy class="w-3.5 h-3.5" />,
      onClick: () => void navigator.clipboard.writeText(relPath),
    },
    {
      id: "copy-full-path",
      label: "Copy Full Path",
      icon: <Copy class="w-3.5 h-3.5" />,
      onClick: () => void navigator.clipboard.writeText(fullPath),
    },
    {
      id: "copy-file-diff",
      label: "Copy File Diff",
      onClick: () => {
        const patch = ctx.section.lines.map((l) => l.line).join("\n");
        void navigator.clipboard.writeText(patch);
      },
    },
  );

  if (ctx.isWorkingTree && ctx.repoPath) {
    const repoPath = ctx.repoPath;
    items.push({ id: "sep-git", label: "", divider: true });
    if (ctx.staged) {
      items.push({
        id: "unstage-file",
        label: "Unstage File",
        icon: <Minus class="w-3.5 h-3.5" />,
        onClick: () => void repoStore.unstageFiles(repoPath, [relPath]),
      });
    } else {
      items.push(
        {
          id: "stage-file",
          label: "Stage File",
          icon: <Plus class="w-3.5 h-3.5" />,
          onClick: () => void repoStore.stageFiles(repoPath, [relPath]),
        },
        {
          id: "discard-file",
          label: "Discard Changes…",
          icon: <Trash2 class="w-3.5 h-3.5" />,
          danger: true,
          onClick: async () => {
            const ok = await confirmStore.confirm({
              title: "Discard File Changes",
              message: `Discard all uncommitted changes in "${relPath}"? This cannot be undone.`,
              confirmLabel: "Discard",
              danger: true,
            });
            if (ok) {
              await repoStore.discardFiles(repoPath, [relPath]);
            }
          },
        },
      );
    }
  }

  return items;
}
