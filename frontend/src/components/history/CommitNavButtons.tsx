import { createMemo, onCleanup, onMount, type Component } from "solid-js";
import { ArrowLeft, ArrowRight } from "../../icons";
import { historyStore } from "../../store/historyStore";
import {
  workspaceStore,
  type WorkspaceCommitDiffTab,
} from "../../store/workspaceStore";
import type { MultiRepoCommit } from "../../types/git";

interface CommitNavButtonsProps {
  repoPath: string;
  hash: string;
  /** When set (CommitDiffTabView), replaces this tab in-place and scopes Alt+Arrow to it. */
  tabId?: string;
  /** Custom navigation handler (e.g. HistoryDiffInspector selects the commit in historyStore). */
  onNavigate?: (commit: MultiRepoCommit) => void;
}

function toCommitTab(commit: MultiRepoCommit): WorkspaceCommitDiffTab {
  return {
    id: `commit:${commit.repoPath}:${commit.hash}`,
    kind: "commit-diff",
    title: `${commit.shortHash} · ${commit.repoName}`,
    repoPath: commit.repoPath,
    repoName: commit.repoName,
    hash: commit.hash,
    shortHash: commit.shortHash,
    subject: commit.subject,
  };
}

export const CommitNavButtons: Component<CommitNavButtonsProps> = (props) => {
  const adjacent = createMemo(() => {
    const source = historyStore.timelineCommits();
    const idx = source.findIndex(
      (c) => c.repoPath === props.repoPath && c.hash === props.hash,
    );
    if (idx < 0) {
      return {
        newer: null as MultiRepoCommit | null,
        older: null as MultiRepoCommit | null,
      };
    }
    return {
      newer: idx > 0 ? source[idx - 1] : null,
      older: idx + 1 < source.length ? source[idx + 1] : null,
    };
  });

  const navigateTo = (commit: MultiRepoCommit | null) => {
    if (!commit) return;
    if (props.onNavigate) {
      props.onNavigate(commit);
      return;
    }
    const prevId = props.tabId;
    const nextTab = toCommitTab(commit);
    workspaceStore.openTab(nextTab);
    if (prevId && prevId !== nextTab.id) {
      workspaceStore.closeTab(prevId);
    }
    void historyStore.selectCommit(commit.repoPath, commit.hash);
  };

  onMount(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (props.tabId && workspaceStore.activeTabId() !== props.tabId) return;
      const target = e.target as HTMLElement | null;
      if (
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT"
      ) {
        return;
      }
      if (e.key === "ArrowLeft" && adjacent().newer) {
        e.preventDefault();
        navigateTo(adjacent().newer);
      } else if (e.key === "ArrowRight" && adjacent().older) {
        e.preventDefault();
        navigateTo(adjacent().older);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    onCleanup(() => window.removeEventListener("keydown", handleKeyDown));
  });

  const newer = () => adjacent().newer;
  const older = () => adjacent().older;

  return (
    <div
      role="group"
      aria-label="Commit navigation"
      class="inline-flex items-center gap-0.5 rounded border border-theme-control-border bg-theme-canvas p-0.5 flex-shrink-0"
    >
      <button
        type="button"
        disabled={!newer()}
        onClick={() => navigateTo(newer())}
        aria-label="Newer commit"
        title={
          newer()
            ? `Newer commit: ${newer()!.shortHash} — ${newer()!.subject} (Alt+←)`
            : "At newest commit in history"
        }
        class="p-1 rounded text-theme-muted hover:bg-theme-hover hover:text-theme-text cursor-pointer disabled:opacity-35 disabled:cursor-default disabled:hover:bg-transparent"
      >
        <ArrowLeft class="size-3.5" aria-hidden="true" />
      </button>
      <button
        type="button"
        disabled={!older()}
        onClick={() => navigateTo(older())}
        aria-label="Older commit"
        title={
          older()
            ? `Older commit: ${older()!.shortHash} — ${older()!.subject} (Alt+→)`
            : "At oldest loaded commit in history"
        }
        class="p-1 rounded text-theme-muted hover:bg-theme-hover hover:text-theme-text cursor-pointer disabled:opacity-35 disabled:cursor-default disabled:hover:bg-transparent"
      >
        <ArrowRight class="size-3.5" aria-hidden="true" />
      </button>
    </div>
  );
};
