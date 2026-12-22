import {
  Columns2,
  Copy,
  ExternalLink,
  FolderOpen,
  LocateFixed,
  Rows2,
} from "../../icons";
import { BrowserOpenURL } from "../../../wailsjs/runtime/runtime";
import { explorerStore } from "../../store/explorerStore";
import { prStore } from "../../store/prStore";
import { repoStore } from "../../store/repoStore";
import type { WorkspaceTab } from "../../store/workspaceStore";
import { joinFullPath, parentDir } from "../../utils/pathHelpers";
import type { MenuItem } from "../common/ContextMenu";

export interface TabMenuOptions {
  tabId: string;
  tab?: WorkspaceTab;
  historyTabId: string;
  dynamicTabs: readonly WorkspaceTab[];
  canSplit?: boolean;
  onCloseTab: (id: string) => void;
  onCloseOtherTabs?: (id: string) => void;
  onCloseTabsToRight?: (id: string) => void;
  onCloseAllTabs?: () => void;
  onSplitPane?: (zone?: "left" | "right" | "top" | "bottom") => void;
  onSplitTabRight?: (tab: WorkspaceTab) => void;
  onSplitTabDown?: (tab: WorkspaceTab) => void;
}

function buildResourceActions(tab: WorkspaceTab): MenuItem[] {
  if (tab.kind === "file") {
    const fullPath = joinFullPath(tab.repoPath, tab.relPath);
    return [
      {
        id: "tab-reveal-explorer",
        label: "Reveal in Code Explorer",
        icon: <LocateFixed class="w-3.5 h-3.5" />,
        onClick: () => void explorerStore.revealFile(tab.repoPath, tab.relPath),
      },
      {
        id: "tab-open-folder",
        label: "Open Containing Folder",
        icon: <FolderOpen class="w-3.5 h-3.5" />,
        onClick: () => void repoStore.openPath(parentDir(fullPath)),
      },
      { id: "div-tab-copy", label: "", divider: true },
      {
        id: "tab-copy-full-path",
        label: "Copy Path",
        icon: <Copy class="w-3.5 h-3.5" />,
        onClick: () => void navigator.clipboard.writeText(fullPath),
      },
      {
        id: "tab-copy-rel-path",
        label: "Copy Relative Path",
        icon: <Copy class="w-3.5 h-3.5" />,
        onClick: () => void navigator.clipboard.writeText(tab.relPath),
      },
    ];
  }

  if (tab.kind === "diff") {
    const diff = repoStore.selectedFileDiff();
    if (diff && diff.repoPath && diff.filePath && diff.filePath !== "__ALL__") {
      const fullPath = joinFullPath(diff.repoPath, diff.filePath);
      return [
        {
          id: "tab-reveal-explorer",
          label: "Reveal in Code Explorer",
          icon: <LocateFixed class="w-3.5 h-3.5" />,
          onClick: () =>
            void explorerStore.revealFile(diff.repoPath, diff.filePath),
        },
        {
          id: "tab-copy-full-path",
          label: "Copy Path",
          icon: <Copy class="w-3.5 h-3.5" />,
          onClick: () => void navigator.clipboard.writeText(fullPath),
        },
        {
          id: "tab-copy-rel-path",
          label: "Copy Relative Path",
          icon: <Copy class="w-3.5 h-3.5" />,
          onClick: () => void navigator.clipboard.writeText(diff.filePath),
        },
      ];
    }
    return [];
  }

  if (tab.kind === "commit-diff") {
    return [
      {
        id: "tab-copy-commit-hash",
        label: "Copy Commit Hash",
        icon: <Copy class="w-3.5 h-3.5" />,
        onClick: () => void navigator.clipboard.writeText(tab.hash),
      },
      {
        id: "tab-copy-short-hash",
        label: `Copy Short Hash (${tab.shortHash || tab.hash.slice(0, 7)})`,
        onClick: () =>
          void navigator.clipboard.writeText(
            tab.shortHash || tab.hash.slice(0, 7),
          ),
      },
    ];
  }

  if (tab.kind === "pr") {
    const active = prStore.activePR();
    const matched =
      active?.repoPath === tab.repoPath && active.number === tab.number
        ? active
        : prStore
            .prs()
            .find(
              (p) => p.repoPath === tab.repoPath && p.number === tab.number,
            );
    const prItems: MenuItem[] = [
      {
        id: "tab-copy-pr-num",
        label: `Copy PR Number (#${tab.number})`,
        icon: <Copy class="w-3.5 h-3.5" />,
        onClick: () => void navigator.clipboard.writeText(`#${tab.number}`),
      },
    ];
    if (matched?.url) {
      const url = matched.url;
      prItems.unshift({
        id: "tab-copy-pr-url",
        label: "Copy PR URL",
        icon: <Copy class="w-3.5 h-3.5" />,
        onClick: () => void navigator.clipboard.writeText(url),
      });
      prItems.push({
        id: "tab-open-pr-github",
        label: "Open on GitHub",
        icon: <ExternalLink class="w-3.5 h-3.5" />,
        onClick: () => BrowserOpenURL(url),
      });
    }
    return prItems;
  }

  return [];
}

export function buildWorkspaceTabMenuItems(opts: TabMenuOptions): MenuItem[] {
  const dynamics = opts.dynamicTabs;
  const isDynamic = opts.tabId !== opts.historyTabId;
  const idx = dynamics.findIndex((t) => t.id === opts.tabId);
  const hasOthers = isDynamic ? dynamics.length > 1 : dynamics.length > 0;
  const hasRight = isDynamic
    ? idx >= 0 && idx < dynamics.length - 1
    : dynamics.length > 0;

  const items: MenuItem[] = [];
  if (isDynamic) {
    items.push({
      id: "close-tab",
      label: "Close Tab",
      shortcut: "Ctrl+W",
      onClick: () => opts.onCloseTab(opts.tabId),
    });
  }
  if (opts.onCloseOtherTabs) {
    items.push({
      id: "close-others",
      label: "Close Others",
      disabled: !hasOthers,
      onClick: () => opts.onCloseOtherTabs?.(opts.tabId),
    });
  }
  if (opts.onCloseTabsToRight) {
    items.push({
      id: "close-right",
      label: "Close Tabs to the Right",
      disabled: !hasRight,
      onClick: () => opts.onCloseTabsToRight?.(opts.tabId),
    });
  }
  if (opts.onCloseAllTabs) {
    items.push({
      id: "close-all",
      label: "Close All Tabs",
      disabled: dynamics.length === 0,
      onClick: () => opts.onCloseAllTabs?.(),
    });
  }

  if (opts.tab) {
    const resourceItems = buildResourceActions(opts.tab);
    if (resourceItems.length > 0) {
      items.push({ id: "div-resource", label: "", divider: true });
      items.push(...resourceItems);
    }
  }

  if (opts.canSplit && (opts.onSplitTabRight || opts.onSplitPane)) {
    items.push({ id: "div-split", label: "", divider: true });
    items.push({
      id: "split-right",
      label: "Split Right",
      icon: <Columns2 class="w-3.5 h-3.5" />,
      onClick: () => {
        if (opts.tab && opts.onSplitTabRight) {
          opts.onSplitTabRight(opts.tab);
        } else {
          opts.onSplitPane?.();
        }
      },
    });
    if (opts.onSplitTabDown && opts.tab) {
      const targetTab = opts.tab;
      items.push({
        id: "split-down",
        label: "Split Down",
        icon: <Rows2 class="w-3.5 h-3.5" />,
        onClick: () => opts.onSplitTabDown?.(targetTab),
      });
    }
  }
  return items;
}
