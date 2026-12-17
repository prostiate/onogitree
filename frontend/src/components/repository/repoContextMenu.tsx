import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CloudDownload,
  Copy,
  Download,
  FileDiff,
  FolderOpen,
  GitBranch,
  GitCommitHorizontal,
  GitFork,
  GitMerge,
  Layers,
  Minus,
  Pin,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Tag,
  Trash2,
  Upload,
} from "../../icons";
import type { RepoStatus } from "../../types/git";
import { RepoActionsBridge } from "../../services/repoActionsBridge";
import { confirmStore } from "../../store/confirmStore";
import { repoStore } from "../../store/repoStore";
import { historyStore } from "../../store/historyStore";
import { workspaceStore } from "../../store/workspaceStore";
import type { MenuItem } from "../common/ContextMenu";

interface BuildRepoMenuOptions {
  repo: RepoStatus;
  onBranchClick: () => void;
  onNewWorktree: () => void;
}

function runRepoGitAction(
  repoPath: string,
  title: string,
  command: string,
  fn: () => Promise<void>,
  refreshHistory = false,
): void {
  void (async () => {
    try {
      await fn();
      repoStore.invalidateDiffCache();
      if (refreshHistory) {
        void historyStore.refreshHistoryForRepo(repoPath);
      }
      await repoStore.refreshRepo(repoPath);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      repoStore.reportError({
        title,
        repoPath,
        command,
        message,
      });
    }
  })();
}

function confirmAction(
  title: string,
  message: string,
  confirmLabel: string,
  onConfirm: () => void,
): void {
  void confirmStore
    .confirm({ title, message, confirmLabel, danger: true })
    .then((ok) => {
      if (ok) onConfirm();
    });
}

export function buildRepoContextMenuItems(
  options: BuildRepoMenuOptions,
): MenuItem[] {
  const { repo, onBranchClick, onNewWorktree } = options;
  const repoPath = repo.path;
  const pinLabel = repo.isPinned ? "Unpin repository" : "Pin repository to top";
  const autoFetchLabel = repo.autoFetchEnabled
    ? "Disable auto-fetch"
    : "Enable auto-fetch";

  const runPull = () =>
    runRepoGitAction(repoPath, "Git Pull Failed", "git pull", () => RepoActionsBridge.pull(repoPath), true);
  const runPullRebase = () =>
    runRepoGitAction(repoPath, "Git Pull (Rebase) Failed", "git pull --rebase", () => RepoActionsBridge.pullRebase(repoPath), true);
  const runPush = () => {
    void repoStore.pushRepo(repoPath);
  };
  const runPushForce = () =>
    confirmAction(
      "Force Push Branch",
      `Force push "${repo.currentBranch}" in ${repo.name} (--force-with-lease)?`,
      "Force Push",
      () =>
        runRepoGitAction(repoPath, "Git Force Push Failed", "git push --force-with-lease", () => RepoActionsBridge.pushForce(repoPath), true),
    );
  const runFetch = () =>
    runRepoGitAction(repoPath, "Git Fetch Failed", "git fetch", () => RepoActionsBridge.fetch(repoPath));
  const runSync = () =>
    runRepoGitAction(repoPath, "Git Sync Failed", "git pull && git push", () => RepoActionsBridge.sync(repoPath), true);
  const runSyncRebase = () =>
    runRepoGitAction(repoPath, "Git Sync (Rebase) Failed", "git pull --rebase && git push", () => RepoActionsBridge.syncRebase(repoPath), true);

  return [
    // VS Code scm/title 1_header
    {
      id: "pull",
      label: "Pull",
      icon: <ArrowDown size={14} class="text-theme-accent" />,
      onClick: runPull,
    },
    {
      id: "push",
      label: "Push",
      icon: <ArrowUp size={14} class="text-theme-accent" />,
      onClick: runPush,
    },
    {
      id: "checkout",
      label: "Checkout to...",
      icon: <GitBranch size={14} class="text-theme-accent" />,
      onClick: onBranchClick,
    },
    {
      id: "fetch",
      label: "Fetch",
      icon: <CloudDownload size={14} class="text-theme-accent" />,
      onClick: runFetch,
    },
    { id: "div-vscode-main", label: "", divider: true },

    // VS Code scm/title 2_main submenus
    {
      id: "submenu-commit",
      label: "Commit",
      icon: <GitCommitHorizontal size={14} />,
      subItems: [
        {
          id: "undo-commit",
          label: "Undo Last Commit",
          icon: <RotateCcw size={13} />,
          onClick: () =>
            confirmAction(
              "Undo Last Commit",
              `Soft-reset HEAD~1 in "${repo.name}"? Your commit changes will stay staged.`,
              "Undo Commit",
              () =>
                runRepoGitAction(
                  repoPath,
                  "Undo Last Commit Failed",
                  "git reset --soft HEAD~1",
                  () => RepoActionsBridge.undoLastCommit(repoPath),
                  true,
                ),
            ),
        },
        {
          id: "abort-rebase",
          label: "Abort Rebase",
          icon: <RotateCcw size={13} class="text-theme-modified" />,
          onClick: () =>
            confirmAction(
              "Abort Rebase",
              `Abort the in-progress rebase in "${repo.name}"?`,
              "Abort Rebase",
              () =>
                runRepoGitAction(
                  repoPath,
                  "Abort Rebase Failed",
                  "git rebase --abort",
                  () => RepoActionsBridge.abortRebase(repoPath),
                  true,
                ),
            ),
        },
      ],
    },
    {
      id: "submenu-changes",
      label: "Changes",
      icon: <FileDiff size={14} />,
      subItems: [
        {
          id: "stage-all",
          label: "Stage All Changes",
          icon: <Plus size={13} class="text-theme-added" />,
          disabled: !repo.isDirty,
          onClick: () => void repoStore.stageFiles(repoPath, []),
        },
        {
          id: "unstage-all",
          label: "Unstage All Changes",
          icon: <Minus size={13} class="text-theme-modified" />,
          disabled: !repo.isDirty,
          onClick: () => void repoStore.unstageFiles(repoPath, []),
        },
        { id: "div-changes-discard", label: "", divider: true },
        {
          id: "discard-all",
          label: "Discard All Changes",
          icon: <Trash2 size={13} class="text-theme-deleted" />,
          danger: true,
          disabled: !repo.isDirty,
          onClick: () =>
            confirmAction(
              "Discard All Changes",
              `Discard ALL uncommitted and untracked changes in "${repo.name}"?\nThis cannot be undone.`,
              "Discard All",
              () =>
                runRepoGitAction(
                  repoPath,
                  "Discard All Changes Failed",
                  "git restore --staged --worktree . && git clean -fd",
                  () => RepoActionsBridge.discardAllChanges(repoPath),
                ),
            ),
        },
      ],
    },
    {
      id: "submenu-pullpush",
      label: "Pull, Push",
      icon: <ArrowUpDown size={14} />,
      subItems: [
        {
          id: "sync",
          label: "Sync",
          icon: <RefreshCw size={13} class="text-theme-accent" />,
          onClick: runSync,
        },
        {
          id: "sync-rebase",
          label: "Sync (Rebase)",
          icon: <RefreshCw size={13} />,
          onClick: runSyncRebase,
        },
        { id: "div-pp-1", label: "", divider: true },
        {
          id: "pp-pull",
          label: "Pull",
          icon: <Download size={13} />,
          onClick: runPull,
        },
        {
          id: "pp-pull-rebase",
          label: "Pull (Rebase)",
          icon: <Download size={13} />,
          onClick: runPullRebase,
        },
        { id: "div-pp-2", label: "", divider: true },
        {
          id: "pp-push",
          label: "Push",
          icon: <Upload size={13} />,
          onClick: runPush,
        },
        {
          id: "pp-push-force",
          label: "Push (Force)",
          icon: <Upload size={13} class="text-theme-deleted" />,
          danger: true,
          onClick: runPushForce,
        },
        { id: "div-pp-3", label: "", divider: true },
        {
          id: "pp-fetch",
          label: "Fetch",
          icon: <CloudDownload size={13} />,
          onClick: runFetch,
        },
        {
          id: "pp-fetch-prune",
          label: "Fetch (Prune)",
          icon: <CloudDownload size={13} />,
          onClick: () =>
            runRepoGitAction(
              repoPath,
              "Git Fetch (Prune) Failed",
              "git fetch --prune",
              () => RepoActionsBridge.fetchPrune(repoPath),
            ),
        },
        {
          id: "pp-fetch-all",
          label: "Fetch From All Remotes",
          icon: <CloudDownload size={13} />,
          onClick: () =>
            runRepoGitAction(
              repoPath,
              "Git Fetch All Failed",
              "git fetch --all --prune",
              () => RepoActionsBridge.fetchAll(repoPath),
            ),
        },
      ],
    },
    {
      id: "submenu-branch",
      label: "Branch",
      icon: <GitBranch size={14} />,
      subItems: [
        {
          id: "branch-checkout",
          label: "Checkout to...",
          icon: <GitBranch size={13} />,
          onClick: onBranchClick,
        },
        {
          id: "branch-create",
          label: "Create Branch...",
          icon: <Plus size={13} />,
          onClick: onBranchClick,
        },
        {
          id: "branch-audit",
          label: "Branch Audit (Merged / Origin)...",
          icon: <GitMerge size={13} class="text-theme-accent" />,
          onClick: () =>
            workspaceStore.openTab({
              id: `branches:${repoPath}`,
              kind: "branches",
              title: `Branches: ${repo.name}`,
              repoPath,
              repoName: repo.name,
            }),
        },
        {
          id: "open-git-graph",
          label: "Open Git Graph",
          icon: <GitCommitHorizontal size={13} class="text-theme-accent" />,
          onClick: () => {
            workspaceStore.focusSingleRepo(repoPath);
            historyStore.setRepoFilter(repoPath);
            historyStore.setHistoryMode("graph");
          },
        },
        {
          id: "worktree-new",
          label: "New Worktree...",
          icon: <GitFork size={13} class="text-theme-accent" />,
          onClick: onNewWorktree,
        },
        { id: "div-branch-pub", label: "", divider: true },
        {
          id: "branch-publish",
          label: "Publish Branch",
          icon: <Upload size={13} class="text-theme-accent" />,
          onClick: () =>
            runRepoGitAction(
              repoPath,
              "Publish Branch Failed",
              "git push -u origin HEAD",
              () => RepoActionsBridge.publishBranch(repoPath),
              true,
            ),
        },
      ],
    },
    {
      id: "submenu-stash",
      label: "Stash",
      icon: <Layers size={14} />,
      subItems: [
        {
          id: "stash-push",
          label: "Stash",
          disabled: !repo.isDirty,
          onClick: () => runRepoGitAction(repoPath, "Git Stash Failed", "git stash push", () => RepoActionsBridge.stash(repoPath)),
        },
        {
          id: "stash-untracked",
          label: "Stash (Include Untracked)",
          disabled: !repo.isDirty,
          onClick: () => runRepoGitAction(repoPath, "Git Stash (Include Untracked) Failed", "git stash push --include-untracked", () => RepoActionsBridge.stashIncludeUntracked(repoPath)),
        },
        {
          id: "stash-staged",
          label: "Stash Staged",
          disabled: !repo.isDirty,
          onClick: () => runRepoGitAction(repoPath, "Git Stash Staged Failed", "git stash push --staged", () => RepoActionsBridge.stashStaged(repoPath)),
        },
        { id: "div-stash-apply", label: "", divider: true },
        {
          id: "stash-apply-latest",
          label: "Apply Latest Stash",
          onClick: () => runRepoGitAction(repoPath, "Apply Latest Stash Failed", "git stash apply", () => RepoActionsBridge.stashApplyLatest(repoPath)),
        },
        {
          id: "stash-pop-latest",
          label: "Pop Latest Stash",
          onClick: () => runRepoGitAction(repoPath, "Pop Latest Stash Failed", "git stash pop", () => RepoActionsBridge.stashPopLatest(repoPath)),
        },
        { id: "div-stash-drop", label: "", divider: true },
        {
          id: "stash-drop-all",
          label: "Drop All Stashes...",
          danger: true,
          onClick: () =>
            confirmAction(
              "Drop All Stashes",
              `Drop ALL stashes in "${repo.name}"?\nThis cannot be undone.`,
              "Drop All Stashes",
              () =>
                runRepoGitAction(
                  repoPath,
                  "Drop All Stashes Failed",
                  "git stash clear",
                  () => RepoActionsBridge.stashDropAll(repoPath),
                ),
            ),
        },
      ],
    },
    {
      id: "submenu-tags",
      label: "Tags",
      icon: <Tag size={14} />,
      subItems: [
        {
          id: "push-tags",
          label: "Push Tags",
          icon: <Upload size={13} />,
          onClick: () =>
            runRepoGitAction(
              repoPath,
              "Push Tags Failed",
              "git push --tags",
              () => RepoActionsBridge.pushTags(repoPath),
            ),
        },
      ],
    },
    { id: "div-workspace", label: "", divider: true },

    // Workspace & Utility actions
    {
      id: "refresh",
      label: "Refresh Status",
      icon: <RefreshCw size={14} class="text-theme-accent" />,
      onClick: () => void repoStore.refreshRepo(repoPath),
    },
    {
      id: "open-folder",
      label: "Open in File Manager",
      icon: <FolderOpen size={14} class="text-theme-accent" />,
      onClick: () => void repoStore.openPath(repoPath),
    },
    {
      id: "copy-path",
      label: "Copy Path",
      icon: <Copy size={14} />,
      onClick: () => void navigator.clipboard.writeText(repoPath),
    },
    {
      id: "pin",
      label: pinLabel,
      icon: <Pin size={14} class="text-theme-accent" />,
      onClick: () => void repoStore.togglePin(repo.id),
    },
    {
      id: "autofetch",
      label: autoFetchLabel,
      icon: <Radio size={14} class="text-theme-accent" />,
      onClick: () => void repoStore.toggleAutoFetch(repo.id),
    },
    { id: "div-remove", label: "", divider: true },
    {
      id: "remove",
      label: "Remove from Workspace",
      icon: <Trash2 size={14} class="text-theme-deleted" />,
      danger: true,
      onClick: () => void repoStore.removeRepository(repo.id),
    },
  ];
}
