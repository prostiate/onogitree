import {
  Component,
  createSignal,
  createEffect,
  createMemo,
  For,
  onCleanup,
  onMount,
  Show,
} from "solid-js";
import {
  X,
  GitBranch,
  Search,
  Check,
  Plus,
  Loader2,
  Globe,
  ExternalLink,
} from "../../icons";
import { RepoActionsBridge } from "../../services/repoActionsBridge";
import { WailsBridge } from "../../services/wailsBridge";
import { repoStore } from "../../store/repoStore";
import { workspaceStore } from "../../store/workspaceStore";
import type {
  BranchAuditEntry,
  BranchAuditResult,
  RepoStatus,
} from "../../types/git";
import { WorktreesSection } from "./WorktreesSection";

interface BranchPickerProps {
  repo: RepoStatus | null;
  isOpen: boolean;
  onClose: () => void;
}

type MergeFilter = "all" | "unmerged" | "merged-main" | "merged-staging";

function buildBranchTooltip(
  branch: BranchAuditEntry,
  audit: BranchAuditResult | null,
): string {
  const lines = [branch.name];
  if (branch.createdFrom && branch.createdAt) {
    lines.push(`Created ${branch.createdAt} from ${branch.createdFrom}`);
  } else if (branch.createdFrom) {
    lines.push(`Created from ${branch.createdFrom}`);
  } else if (branch.createdAt) {
    lines.push(`Created ${branch.createdAt}`);
  }
  if (branch.lastCommitAt) {
    lines.push(
      `Last commit: ${branch.lastCommitAt}${branch.subject ? ` — ${branch.subject}` : ""}`,
    );
  }
  const merged: string[] = [];
  if (audit?.stagingTarget && branch.mergedIntoStaging) {
    merged.push(audit.stagingTarget);
  }
  if (audit?.mainTarget && branch.mergedIntoMain) {
    merged.push(audit.mainTarget);
  }
  if (merged.length > 0) {
    lines.push(`Merged into: ${merged.join(", ")}`);
  } else if (audit?.mainTarget || audit?.stagingTarget) {
    lines.push("Not merged into main or staging");
  }
  return lines.join("\n");
}

export const BranchPicker: Component<BranchPickerProps> = (props) => {
  const [audit, setAudit] = createSignal<BranchAuditResult | null>(null);
  const [search, setSearch] = createSignal<string>("");
  const [mergeFilter, setMergeFilter] = createSignal<MergeFilter>("all");
  const [newBranchName, setNewBranchName] = createSignal<string>("");
  const [isCreating, setIsCreating] = createSignal<boolean>(false);
  const [isLoading, setIsLoading] = createSignal<boolean>(false);

  onMount(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && props.isOpen) {
        e.preventDefault();
        props.onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    onCleanup(() => window.removeEventListener("keydown", handleKeyDown));
  });

  createEffect(() => {
    const r = props.repo;
    if (props.isOpen && r) {
      setIsLoading(true);
      setMergeFilter("all");
      void RepoActionsBridge.auditBranches(r.path)
        .then((res) => setAudit(res))
        .catch((err) => console.error("Failed to audit branches:", err))
        .finally(() => setIsLoading(false));
    }
  });

  const filteredBranches = createMemo(() => {
    const list = audit()?.branches ?? [];
    const q = search().toLowerCase().trim();
    const f = mergeFilter();
    return list.filter((b) => {
      if (q && !b.name.toLowerCase().includes(q)) return false;
      if (f === "unmerged") return !b.mergedIntoMain && !b.mergedIntoStaging;
      if (f === "merged-main") return b.mergedIntoMain;
      if (f === "merged-staging") return b.mergedIntoStaging;
      return true;
    });
  });

  const handleCheckout = async (branchName: string) => {
    if (!props.repo) return;
    try {
      await repoStore.checkoutBranch(props.repo.path, branchName);
      props.onClose();
    } catch (err) {
      console.error("Checkout failed:", err);
    }
  };

  const handleCreateBranch = async () => {
    const name = newBranchName().trim();
    if (!props.repo || !name) return;
    try {
      await WailsBridge.createBranch(props.repo.path, name, "", true);
      await repoStore.refreshRepo(props.repo.path);
      props.onClose();
    } catch (err) {
      console.error("Create branch failed:", err);
    }
  };

  const handleOpenBranchAudit = () => {
    const r = props.repo;
    if (!r) return;
    workspaceStore.openTab({
      id: `branches:${r.path}`,
      kind: "branches",
      title: `Branches: ${r.name}`,
      repoPath: r.path,
      repoName: r.name,
    });
    props.onClose();
  };

  const chipClass = (active: boolean) =>
    `cursor-pointer rounded px-2 py-0.5 text-[10.5px] font-medium transition-colors ${
      active
        ? "bg-theme-accent-soft text-theme-accent border border-theme-accent/40"
        : "bg-theme-elevated text-theme-muted hover:bg-theme-hover hover:text-theme-text border border-theme-border"
    }`;

  return (
    <Show when={props.isOpen && props.repo}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Switch Branch"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm select-none"
        onClick={(e) => {
          if (e.target === e.currentTarget) props.onClose();
        }}
      >
        <div class="flex max-h-[82vh] w-full max-w-lg flex-col overflow-hidden rounded-lg border border-theme-border bg-theme-surface text-xs text-theme-text shadow-2xl">
          {/* Header */}
          <div class="flex items-center justify-between gap-2 border-b border-theme-border bg-theme-elevated px-4 py-3">
            <div class="flex min-w-0 items-center gap-2">
              <GitBranch class="h-4 w-4 shrink-0 text-theme-accent" />
              <span class="truncate text-sm font-semibold">
                Switch Branch{" "}
                <span class="font-mono text-theme-accent">
                  ({props.repo?.name})
                </span>
              </span>
            </div>
            <div class="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={handleOpenBranchAudit}
                title="Open full Branch Audit table (created at, origin base, merged into main/staging)"
                class="flex cursor-pointer items-center gap-1 rounded border border-theme-border bg-theme-surface px-2 py-1 text-[11px] font-medium text-theme-accent hover:bg-theme-hover"
              >
                <span>Branch Audit</span>
                <ExternalLink size={11} />
              </button>
              <button
                type="button"
                onClick={props.onClose}
                title="Close (Esc)"
                class="cursor-pointer rounded p-1 text-theme-muted hover:bg-theme-hover hover:text-theme-text"
              >
                <X class="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Search & Merge Filter Chips */}
          <div class="space-y-2 border-b border-theme-border bg-theme-canvas p-3">
            <div class="relative flex items-center">
              <Search class="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-theme-muted" />
              <input
                type="text"
                placeholder="Search or filter branches..."
                value={search()}
                onInput={(e) => setSearch(e.currentTarget.value)}
                class="w-full rounded border border-theme-control-border bg-theme-elevated py-1.5 pl-8 pr-3 font-mono text-xs text-theme-text focus:border-theme-accent focus:outline-none"
              />
            </div>
            <div class="flex flex-wrap items-center gap-1">
              <button
                type="button"
                class={chipClass(mergeFilter() === "all")}
                onClick={() => setMergeFilter("all")}
              >
                All
              </button>
              <button
                type="button"
                class={chipClass(mergeFilter() === "unmerged")}
                onClick={() => setMergeFilter("unmerged")}
              >
                Unmerged
              </button>
              <Show when={audit()?.stagingTarget}>
                <button
                  type="button"
                  class={chipClass(mergeFilter() === "merged-staging")}
                  onClick={() => setMergeFilter("merged-staging")}
                >
                  Merged staging
                </button>
              </Show>
              <Show when={audit()?.mainTarget}>
                <button
                  type="button"
                  class={chipClass(mergeFilter() === "merged-main")}
                  onClick={() => setMergeFilter("merged-main")}
                >
                  Merged main
                </button>
              </Show>
            </div>
          </div>

          {/* Linked Worktrees (shown when repo has multiple worktrees) */}
          <WorktreesSection
            repoPath={props.repo!.path}
            isOpen={props.isOpen}
            onClose={props.onClose}
          />

          {/* Create Branch Accordion */}
          <div class="border-b border-theme-border bg-theme-surface px-3 py-2">
            <Show
              when={isCreating()}
              fallback={
                <button
                  type="button"
                  onClick={() => setIsCreating(true)}
                  class="flex cursor-pointer items-center gap-1.5 py-1 font-medium text-theme-accent hover:opacity-85"
                >
                  <Plus class="h-3.5 w-3.5" />
                  <span>Create new branch from HEAD...</span>
                </button>
              }
            >
              <div class="flex gap-2 py-1">
                <input
                  type="text"
                  placeholder="branch-name"
                  value={newBranchName()}
                  onInput={(e) => setNewBranchName(e.currentTarget.value)}
                  class="flex-1 rounded border border-theme-control-border bg-theme-canvas px-2.5 py-1 font-mono text-xs text-theme-text focus:border-theme-accent focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleCreateBranch()}
                  disabled={!newBranchName().trim()}
                  class="cursor-pointer rounded bg-theme-added px-3 py-1 font-semibold text-gray-950 hover:opacity-90 disabled:opacity-40"
                >
                  Create
                </button>
                <button
                  type="button"
                  onClick={() => setIsCreating(false)}
                  class="cursor-pointer rounded p-1 text-theme-muted hover:bg-theme-hover"
                >
                  <X class="h-3.5 w-3.5" />
                </button>
              </div>
            </Show>
          </div>

          {/* Branch List */}
          <div class="flex-1 divide-y divide-theme-border/40 overflow-y-auto bg-theme-canvas p-1">
            <Show
              when={!isLoading()}
              fallback={
                <div class="flex items-center justify-center gap-2 p-6 text-theme-muted">
                  <Loader2 class="h-4 w-4 animate-spin text-theme-accent" />
                  <span>Loading branches...</span>
                </div>
              }
            >
              <For each={filteredBranches()}>
                {(branch) => (
                  <div
                    onClick={() => void handleCheckout(branch.name)}
                    title={buildBranchTooltip(branch, audit())}
                    class="group flex cursor-pointer items-center justify-between gap-2 rounded px-3 py-2 transition-colors hover:bg-theme-hover"
                  >
                    <div class="flex min-w-0 flex-1 items-center gap-2">
                      <Show
                        when={branch.isRemote}
                        fallback={
                          <GitBranch class="h-3.5 w-3.5 shrink-0 text-theme-accent" />
                        }
                      >
                        <Globe class="h-3.5 w-3.5 shrink-0 text-theme-muted" />
                      </Show>

                      <span
                        title={buildBranchTooltip(branch, audit())}
                        class={`truncate font-mono ${
                          branch.isCurrent
                            ? "font-bold text-theme-added"
                            : "text-theme-text"
                        }`}
                      >
                        {branch.name}
                      </span>
                    </div>

                    <div class="flex shrink-0 items-center gap-1.5">
                      <Show when={audit()?.stagingTarget && branch.mergedIntoStaging}>
                        <span
                          title={`Merged into ${audit()?.stagingTarget}`}
                          class="rounded bg-theme-modified-bg px-1.5 py-0.5 text-[10px] font-semibold text-theme-modified"
                        >
                          ✓ staging
                        </span>
                      </Show>
                      <Show when={audit()?.mainTarget && branch.mergedIntoMain}>
                        <span
                          title={`Merged into ${audit()?.mainTarget}`}
                          class="rounded bg-theme-added-bg px-1.5 py-0.5 text-[10px] font-semibold text-theme-added"
                        >
                          ✓ main
                        </span>
                      </Show>
                      <Show when={branch.isCurrent}>
                        <span class="flex items-center gap-0.5 text-[10px] font-bold text-theme-added">
                          <Check class="h-3 w-3 stroke-[3]" />
                          <span>current</span>
                        </span>
                      </Show>
                    </div>
                  </div>
                )}
              </For>
            </Show>
          </div>
        </div>
      </div>
    </Show>
  );
};
