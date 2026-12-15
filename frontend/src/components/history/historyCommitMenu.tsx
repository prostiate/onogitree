import {
  ArrowLeftRight,
  Columns2,
  Copy,
  ExternalLink,
  GitBranch,
  GitCommitHorizontal,
  RotateCcw,
} from "../../icons";
import {
  RepoActionsBridge,
  type ResetMode,
} from "../../services/repoActionsBridge";
import { confirmStore } from "../../store/confirmStore";
import { historyStore } from "../../store/historyStore";
import { repoStore } from "../../store/repoStore";
import {
  workspaceStore,
  type WorkspaceCommitDiffTab,
} from "../../store/workspaceStore";
import type { MultiRepoCommit } from "../../types/git";
import type { MenuItem } from "../common/ContextMenu";

interface BuildCommitMenuOptions {
  target: MultiRepoCommit;
  currentInspected: MultiRepoCommit | null;
  toCommitDiffTab: (commit: MultiRepoCommit) => WorkspaceCommitDiffTab;
  onCompare: (base: MultiRepoCommit, target: MultiRepoCommit) => void;
}

function runCommitAction(
  commit: MultiRepoCommit,
  title: string,
  command: string,
  fn: () => Promise<void>,
): void {
  void (async () => {
    try {
      await fn();
      repoStore.invalidateDiffCache();
      await repoStore.refreshRepo(commit.repoPath);
      void historyStore.refreshHistoryForRepo(commit.repoPath);
    } catch (err: unknown) {
      repoStore.reportError({
        title,
        repoPath: commit.repoPath,
        command,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  })();
}

function confirmReset(commit: MultiRepoCommit, mode: ResetMode): void {
  const desc =
    mode === "hard"
      ? "ALL uncommitted changes will be permanently lost!"
      : mode === "mixed"
        ? "Changes after this commit will be kept as unstaged."
        : "Changes after this commit will stay staged.";
  void confirmStore
    .confirm({
      title: `Reset Branch (--${mode})`,
      message: `Reset "${commit.repoName}" to ${commit.shortHash} (${commit.subject})?\n${desc}`,
      confirmLabel: `Reset --${mode}`,
      danger: mode === "hard",
    })
    .then((ok) => {
      if (!ok) return;
      runCommitAction(
        commit,
        `Git Reset (--${mode}) Failed`,
        `git reset --${mode} ${commit.shortHash}`,
        () =>
          RepoActionsBridge.resetToCommit(commit.repoPath, commit.hash, mode),
      );
    });
}

export function buildCommitContextMenuItems(
  options: BuildCommitMenuOptions,
): MenuItem[] {
  const { target, currentInspected, toCommitDiffTab, onCompare } = options;
  const canCompare =
    currentInspected &&
    currentInspected.repoPath === target.repoPath &&
    currentInspected.hash !== target.hash;

  return [
    {
      id: "open-tab",
      label: "Open Diff in New Tab",
      icon: <ExternalLink class="w-3.5 h-3.5" />,
      onClick: () => workspaceStore.openTab(toCommitDiffTab(target)),
    },
    {
      id: "open-split",
      label: "Open Diff in Split View",
      icon: <Columns2 class="w-3.5 h-3.5" />,
      onClick: () => workspaceStore.openTabInSplit(toCommitDiffTab(target)),
    },
    ...(canCompare
      ? [
          {
            id: "compare-selected",
            label: `Compare with ${currentInspected.shortHash}`,
            icon: <ArrowLeftRight class="w-3.5 h-3.5 text-theme-accent" />,
            onClick: () => onCompare(target, currentInspected),
          },
        ]
      : []),
    { id: "div-1", label: "", divider: true },
    {
      id: "checkout-commit",
      label: "Checkout Commit (Detached HEAD)",
      icon: <GitBranch class="w-3.5 h-3.5" />,
      onClick: () => {
        void confirmStore
          .confirm({
            title: "Checkout Commit",
            message: `Checkout ${target.shortHash} in "${target.repoName}" (detached HEAD)?`,
            confirmLabel: "Checkout",
          })
          .then((ok) => {
            if (!ok) return;
            runCommitAction(
              target,
              "Checkout Commit Failed",
              `git checkout ${target.shortHash}`,
              () =>
                RepoActionsBridge.checkoutCommit(target.repoPath, target.hash),
            );
          });
      },
    },
    {
      id: "cherry-pick",
      label: "Cherry-Pick Commit",
      icon: <GitCommitHorizontal class="w-3.5 h-3.5 text-theme-accent" />,
      onClick: () =>
        runCommitAction(
          target,
          "Cherry-Pick Failed",
          `git cherry-pick ${target.shortHash}`,
          () =>
            RepoActionsBridge.cherryPickCommit(target.repoPath, target.hash),
        ),
    },
    {
      id: "revert-commit",
      label: "Revert Commit",
      icon: <RotateCcw class="w-3.5 h-3.5 text-theme-modified" />,
      onClick: () => {
        void confirmStore
          .confirm({
            title: "Revert Commit",
            message: `Create a revert commit for ${target.shortHash} ("${target.subject}")?`,
            confirmLabel: "Revert",
          })
          .then((ok) => {
            if (!ok) return;
            runCommitAction(
              target,
              "Revert Commit Failed",
              `git revert --no-edit ${target.shortHash}`,
              () =>
                RepoActionsBridge.revertCommit(target.repoPath, target.hash),
            );
          });
      },
    },
    {
      id: "reset-submenu",
      label: "Reset Current Branch Here",
      icon: <RotateCcw class="w-3.5 h-3.5 text-theme-deleted" />,
      subItems: [
        {
          id: "reset-soft",
          label: "Soft (keep changes staged)",
          onClick: () => confirmReset(target, "soft"),
        },
        {
          id: "reset-mixed",
          label: "Mixed (keep changes unstaged)",
          onClick: () => confirmReset(target, "mixed"),
        },
        { id: "div-reset", label: "", divider: true },
        {
          id: "reset-hard",
          label: "Hard (discard all changes)",
          danger: true,
          onClick: () => confirmReset(target, "hard"),
        },
      ],
    },
    { id: "div-2", label: "", divider: true },
    {
      id: "copy-hash",
      label: "Copy Commit Hash",
      icon: <Copy class="w-3.5 h-3.5" />,
      onClick: () => void navigator.clipboard.writeText(target.hash),
    },
    {
      id: "copy-subject",
      label: "Copy Commit Message",
      icon: <Copy class="w-3.5 h-3.5" />,
      onClick: () => void navigator.clipboard.writeText(target.subject),
    },
  ];
}
