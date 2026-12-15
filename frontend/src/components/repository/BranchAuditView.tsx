import {
  Component,
  createEffect,
  createMemo,
  createSignal,
  For,
  Show,
} from "solid-js";
import {
  Check,
  GitBranch,
  Globe,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
} from "../../icons";
import { RepoActionsBridge } from "../../services/repoActionsBridge";
import { confirmStore } from "../../store/confirmStore";
import { repoStore } from "../../store/repoStore";
import type { BranchAuditEntry, BranchAuditResult } from "../../types/git";
import type { WorkspaceBranchesTab } from "../../types/workspace";

interface BranchAuditViewProps {
  tab: WorkspaceBranchesTab;
}

type ScopeFilter = "local" | "all" | "remote";
type MergeFilter =
  | "all"
  | "unmerged"
  | "not-in-main"
  | "merged-main"
  | "merged-staging";

const PROTECTED_NAMES = new Set([
  "main",
  "master",
  "staging",
  "develop",
  "dev",
]);

function isProtectedBranch(
  branch: BranchAuditEntry,
  audit: BranchAuditResult | null,
): boolean {
  if (branch.isCurrent || branch.isRemote) return true;
  if (PROTECTED_NAMES.has(branch.name)) return true;
  if (audit?.mainTarget && branch.name === audit.mainTarget) return true;
  if (audit?.stagingTarget && branch.name === audit.stagingTarget) return true;
  return false;
}

export const BranchAuditView: Component<BranchAuditViewProps> = (props) => {
  const [audit, setAudit] = createSignal<BranchAuditResult | null>(null);
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [search, setSearch] = createSignal("");
  const [scope, setScope] = createSignal<ScopeFilter>("local");
  const [mergeFilter, setMergeFilter] = createSignal<MergeFilter>("all");
  const [busyBranch, setBusyBranch] = createSignal<string | null>(null);

  const loadAudit = async (repoPath: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await RepoActionsBridge.auditBranches(repoPath);
      setAudit(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    void loadAudit(props.tab.repoPath);
  });

  const filtered = createMemo(() => {
    const data = audit();
    if (!data) return [];
    const q = search().trim().toLowerCase();
    const s = scope();
    const m = mergeFilter();

    return data.branches.filter((b) => {
      if (s === "local" && b.isRemote) return false;
      if (s === "remote" && !b.isRemote) return false;
      if (
        q &&
        !b.name.toLowerCase().includes(q) &&
        !(b.createdFrom ?? "").toLowerCase().includes(q) &&
        !b.subject.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (m === "unmerged") return !b.mergedIntoMain && !b.mergedIntoStaging;
      if (m === "not-in-main") return !b.mergedIntoMain;
      if (m === "merged-main") return b.mergedIntoMain;
      if (m === "merged-staging") return b.mergedIntoStaging;
      return true;
    });
  });

  const cleanableBranches = createMemo(() => {
    const data = audit();
    if (!data) return [];
    return data.branches.filter(
      (b) => !isProtectedBranch(b, data) && b.mergedIntoMain,
    );
  });

  const handleCheckout = async (branchName: string) => {
    setBusyBranch(branchName);
    try {
      await repoStore.checkoutBranch(props.tab.repoPath, branchName);
      await loadAudit(props.tab.repoPath);
    } finally {
      setBusyBranch(null);
    }
  };

  const handleDelete = async (branch: BranchAuditEntry) => {
    const isMerged = branch.mergedIntoMain || branch.mergedIntoStaging;
    const ok = await confirmStore.confirm({
      title: isMerged ? "Delete Branch" : "Force Delete Unmerged Branch",
      message: isMerged
        ? `Delete merged local branch "${branch.name}"?`
        : `Branch "${branch.name}" is NOT merged into main or staging.\nForce delete it permanently?`,
      confirmLabel: isMerged ? "Delete" : "Force Delete",
      danger: true,
    });
    if (!ok) return;

    setBusyBranch(branch.name);
    try {
      await RepoActionsBridge.deleteBranch(
        props.tab.repoPath,
        branch.name,
        !isMerged,
      );
      await repoStore.refreshRepo(props.tab.repoPath);
      await loadAudit(props.tab.repoPath);
    } catch (err: unknown) {
      repoStore.reportError({
        title: "Delete Branch Failed",
        repoPath: props.tab.repoPath,
        command: `git branch ${isMerged ? "-d" : "-D"} ${branch.name}`,
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setBusyBranch(null);
    }
  };

  const handleCleanupMerged = async () => {
    const targets = cleanableBranches();
    if (targets.length === 0) return;
    const ok = await confirmStore.confirm({
      title: "Clean Up Merged Branches",
      message: `Delete ${targets.length} local branch(es) already merged into ${audit()?.mainTarget ?? "main"}?\n\n${targets.map((b) => `• ${b.name}`).join("\n")}`,
      confirmLabel: `Delete ${targets.length} Branch(es)`,
      danger: true,
    });
    if (!ok) return;
    setLoading(true);
    try {
      for (const b of targets) {
        await RepoActionsBridge.deleteBranch(props.tab.repoPath, b.name, false);
      }
      await repoStore.refreshRepo(props.tab.repoPath);
      await loadAudit(props.tab.repoPath);
    } catch (err: unknown) {
      repoStore.reportError({
        title: "Clean Up Merged Branches Failed",
        repoPath: props.tab.repoPath,
        command: "git branch -d ...",
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setLoading(false);
    }
  };

  const chipClass = (active: boolean) =>
    `cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
      active
        ? "bg-theme-accent-soft text-theme-accent border border-theme-accent/40"
        : "bg-theme-elevated text-theme-muted hover:bg-theme-hover hover:text-theme-text border border-theme-border"
    }`;

  return (
    <div class="flex h-full min-h-0 flex-col bg-theme-canvas text-xs text-theme-text">
      {/* Header */}
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-theme-border bg-theme-surface px-4 py-2.5">
        <div class="flex min-w-0 items-center gap-2">
          <GitBranch size={15} class="shrink-0 text-theme-accent" />
          <h2 class="truncate text-section font-semibold">
            Branch Audit{" "}
            <span class="font-mono text-theme-accent">
              ({props.tab.repoName})
            </span>
          </h2>
          <Show when={audit()?.mainTarget}>
            {(target) => (
              <span class="rounded bg-theme-added-bg px-1.5 py-0.5 font-mono text-[10px] text-theme-added">
                main: {target()}
              </span>
            )}
          </Show>
          <Show when={audit()?.stagingTarget}>
            {(target) => (
              <span class="rounded bg-theme-modified-bg px-1.5 py-0.5 font-mono text-[10px] text-theme-modified">
                staging: {target()}
              </span>
            )}
          </Show>
        </div>

        <div class="flex items-center gap-2">
          <Show when={cleanableBranches().length > 0}>
            <button
              type="button"
              onClick={() => void handleCleanupMerged()}
              class="flex cursor-pointer items-center gap-1.5 rounded border border-theme-deleted/40 bg-theme-deleted-bg px-2.5 py-1 text-[11px] font-medium text-theme-deleted hover:opacity-90"
              title="Delete local branches already merged into main"
            >
              <Trash2 size={12} />
              <span>Clean up merged ({cleanableBranches().length})</span>
            </button>
          </Show>
          <button
            type="button"
            onClick={() => void loadAudit(props.tab.repoPath)}
            disabled={loading()}
            class="flex cursor-pointer items-center gap-1 rounded border border-theme-border bg-theme-elevated px-2.5 py-1 text-[11px] text-theme-text hover:bg-theme-hover disabled:opacity-50"
          >
            <RefreshCw
              size={12}
              classList={{ "motion-safe:animate-spin": loading() }}
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div class="flex flex-wrap items-center gap-2 border-b border-theme-border bg-theme-surface/60 px-4 py-2">
        <div class="relative min-w-[200px] flex-1 max-w-xs">
          <Search
            size={13}
            class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-theme-muted"
          />
          <input
            type="text"
            placeholder="Filter branches, base, or commit..."
            value={search()}
            onInput={(e) => setSearch(e.currentTarget.value)}
            class="w-full rounded border border-theme-control-border bg-theme-canvas py-1 pl-8 pr-2.5 font-mono text-xs text-theme-text focus:border-theme-accent focus:outline-none"
          />
        </div>

        <div class="flex items-center gap-1">
          <button
            type="button"
            class={chipClass(scope() === "local")}
            onClick={() => setScope("local")}
          >
            Local
          </button>
          <button
            type="button"
            class={chipClass(scope() === "all")}
            onClick={() => setScope("all")}
          >
            All
          </button>
          <button
            type="button"
            class={chipClass(scope() === "remote")}
            onClick={() => setScope("remote")}
          >
            Remote
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-1">
          <button
            type="button"
            class={chipClass(mergeFilter() === "all")}
            onClick={() => setMergeFilter("all")}
          >
            All ({audit()?.branches.filter((b) => (scope() === "local" ? !b.isRemote : scope() === "remote" ? b.isRemote : true)).length ?? 0})
          </button>
          <button
            type="button"
            class={chipClass(mergeFilter() === "unmerged")}
            onClick={() => setMergeFilter("unmerged")}
          >
            Unmerged
          </button>
          <button
            type="button"
            class={chipClass(mergeFilter() === "not-in-main")}
            onClick={() => setMergeFilter("not-in-main")}
          >
            Not in main
          </button>
          <button
            type="button"
            class={chipClass(mergeFilter() === "merged-staging")}
            onClick={() => setMergeFilter("merged-staging")}
          >
            In staging
          </button>
          <button
            type="button"
            class={chipClass(mergeFilter() === "merged-main")}
            onClick={() => setMergeFilter("merged-main")}
          >
            In main
          </button>
        </div>
      </div>

      {/* Table */}
      <div class="min-h-0 flex-1 overflow-auto">
        <Show when={error()}>
          {(err) => (
            <div class="m-4 rounded border border-theme-deleted/40 bg-theme-deleted-bg p-3 text-theme-deleted">
              {err()}
            </div>
          )}
        </Show>

        <Show
          when={!loading() || audit()}
          fallback={
            <div class="flex items-center justify-center gap-2 p-10 text-theme-muted">
              <Loader2 size={16} class="animate-spin text-theme-accent" />
              <span>Auditing branches...</span>
            </div>
          }
        >
          <table class="w-full border-collapse text-left">
            <thead class="sticky top-0 z-10 border-b border-theme-border bg-theme-elevated text-[11px] uppercase tracking-wide text-theme-muted">
              <tr>
                <th class="px-4 py-2 font-semibold">Branch</th>
                <th class="px-3 py-2 font-semibold">Created From</th>
                <th class="px-3 py-2 font-semibold">Created</th>
                <th class="px-3 py-2 font-semibold">Last Commit</th>
                <th class="px-3 py-2 font-semibold text-center">Staging</th>
                <th class="px-3 py-2 font-semibold text-center">Main</th>
                <th class="px-4 py-2 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-theme-border/60">
              <For
                each={filtered()}
                fallback={
                  <tr>
                    <td
                      colspan="7"
                      class="px-4 py-8 text-center text-theme-muted"
                    >
                      No branches match the current filter.
                    </td>
                  </tr>
                }
              >
                {(branch) => (
                  <tr class="hover:bg-theme-hover/50 transition-colors">
                    <td class="px-4 py-2 font-mono">
                      <div class="flex items-center gap-2">
                        <Show
                          when={branch.isRemote}
                          fallback={
                            <GitBranch
                              size={13}
                              class="shrink-0 text-theme-accent"
                            />
                          }
                        >
                          <Globe size={13} class="shrink-0 text-theme-muted" />
                        </Show>
                        <span
                          title={branch.name}
                          class={
                            branch.isCurrent
                              ? "font-bold text-theme-added"
                              : "text-theme-text"
                          }
                        >
                          {branch.name}
                        </span>
                        <Show when={branch.isCurrent}>
                          <span class="rounded bg-theme-added-bg px-1.5 py-0.5 text-[10px] font-semibold text-theme-added">
                            current
                          </span>
                        </Show>
                      </div>
                    </td>
                    <td class="px-3 py-2 font-mono text-[11px] text-theme-muted">
                      <span title={branch.createdFrom || "Reflog unavailable"}>
                        {branch.createdFrom || "—"}
                      </span>
                    </td>
                    <td class="px-3 py-2 text-[11px] text-theme-muted whitespace-nowrap">
                      {branch.createdAt || "—"}
                    </td>
                    <td
                      class="px-3 py-2 text-[11px] text-theme-muted whitespace-nowrap"
                      title={`${branch.commitHash} — ${branch.subject}`}
                    >
                      {branch.lastCommitAt}
                    </td>
                    <td class="px-3 py-2 text-center">
                      <Show
                        when={audit()?.stagingTarget}
                        fallback={<span class="text-theme-muted">—</span>}
                      >
                        <Show
                          when={branch.mergedIntoStaging}
                          fallback={
                            <span class="rounded bg-theme-elevated px-1.5 py-0.5 text-[10px] text-theme-muted">
                              Pending
                            </span>
                          }
                        >
                          <span class="inline-flex items-center gap-1 rounded bg-theme-modified-bg px-1.5 py-0.5 text-[10px] font-semibold text-theme-modified">
                            <Check size={10} />
                            Merged
                          </span>
                        </Show>
                      </Show>
                    </td>
                    <td class="px-3 py-2 text-center">
                      <Show
                        when={audit()?.mainTarget}
                        fallback={<span class="text-theme-muted">—</span>}
                      >
                        <Show
                          when={branch.mergedIntoMain}
                          fallback={
                            <span class="rounded bg-theme-elevated px-1.5 py-0.5 text-[10px] text-theme-muted">
                              Pending
                            </span>
                          }
                        >
                          <span class="inline-flex items-center gap-1 rounded bg-theme-added-bg px-1.5 py-0.5 text-[10px] font-semibold text-theme-added">
                            <Check size={10} />
                            Merged
                          </span>
                        </Show>
                      </Show>
                    </td>
                    <td class="px-4 py-2 text-right whitespace-nowrap">
                      <div class="inline-flex items-center gap-1.5">
                        <Show when={!branch.isCurrent}>
                          <button
                            type="button"
                            disabled={busyBranch() === branch.name}
                            onClick={() => void handleCheckout(branch.name)}
                            class="cursor-pointer rounded border border-theme-border bg-theme-elevated px-2 py-0.5 text-[11px] text-theme-text hover:bg-theme-hover disabled:opacity-50"
                          >
                            Switch
                          </button>
                        </Show>
                        <Show when={!isProtectedBranch(branch, audit())}>
                          <button
                            type="button"
                            disabled={busyBranch() === branch.name}
                            onClick={() => void handleDelete(branch)}
                            title={`Delete ${branch.name}`}
                            class="cursor-pointer rounded p-1 text-theme-muted hover:bg-theme-deleted-bg hover:text-theme-deleted disabled:opacity-50"
                          >
                            <Trash2 size={13} />
                          </button>
                        </Show>
                      </div>
                    </td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
        </Show>
      </div>
    </div>
  );
};
