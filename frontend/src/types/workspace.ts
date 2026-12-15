export type WorkspaceActivity =
  "git" | "prs" | "explorer" | "search" | "settings";

interface WorkspaceTabBase {
  id: string;
  title: string;
  isPreview?: boolean;
}

export interface WorkspacePrTab extends WorkspaceTabBase {
  kind: "pr";
  repoPath: string;
  number: number;
}

export interface WorkspaceFileTab extends WorkspaceTabBase {
  kind: "file";
  repoPath: string;
  relPath: string;
}

export interface WorkspaceDiffTab extends WorkspaceTabBase {
  kind: "diff";
  repoPath: string;
  filePath: string;
  staged: boolean;
  commitHash?: string;
}

export interface WorkspaceCommitDiffTab extends WorkspaceTabBase {
  kind: "commit-diff";
  repoPath: string;
  repoName: string;
  hash: string;
  shortHash: string;
  subject: string;
}

export interface WorkspaceBranchesTab extends WorkspaceTabBase {
  kind: "branches";
  repoPath: string;
  repoName: string;
}

export type WorkspaceTab =
  | WorkspacePrTab
  | WorkspaceFileTab
  | WorkspaceDiffTab
  | WorkspaceCommitDiffTab
  | WorkspaceBranchesTab
  | (WorkspaceTabBase & {
      kind: "history";
    });

export interface WorkspacePane {
  id: string;
  tabs: WorkspaceTab[];
  activeTabId: string | null;
}

export type SplitDirection = "horizontal" | "vertical";
export type DropZone = "left" | "right" | "top" | "bottom" | "center";

export type WorkspaceLayoutNode =
  | { kind: "leaf"; paneId: string }
  | {
      kind: "branch";
      id: string;
      direction: SplitDirection;
      children: WorkspaceLayoutNode[];
      weights: number[];
    };

export const MAX_WORKSPACE_PANES = 4;
