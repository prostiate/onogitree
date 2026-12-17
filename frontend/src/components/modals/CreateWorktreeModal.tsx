import {
  Component,
  createMemo,
  createSignal,
  onCleanup,
  onMount,
  Show,
} from "solid-js";
import { GitFork, LoaderCircle, X } from "../../icons";
import { WailsBridge } from "../../services/wailsBridge";
import { WorktreeBridge } from "../../services/worktreeBridge";
import { repoStore } from "../../store/repoStore";
import type { BranchInfo, RepoStatus } from "../../types/git";
import { suggestWorktreePath } from "../../utils/worktreePath";
import {
  SearchableSelect,
  type SearchableOption,
} from "../common/SearchableSelect";

interface CreateWorktreeModalProps {
  repo: RepoStatus | null;
  onClose: () => void;
}

type BranchMode = "new" | "existing";

const inputClass =
  "w-full rounded border border-theme-control-border bg-theme-canvas px-2.5 py-1.5 font-mono text-xs text-theme-text placeholder:text-theme-muted focus:border-theme-accent focus:outline-none";
const labelClass = "mb-1 block text-meta font-semibold text-theme-muted";

export const CreateWorktreeModal: Component<CreateWorktreeModalProps> = (
  props,
) => (
  <Show when={props.repo}>
    {(repo) => <CreateWorktreeForm repo={repo()} onClose={props.onClose} />}
  </Show>
);

const CreateWorktreeForm: Component<{
  repo: RepoStatus;
  onClose: () => void;
}> = (props) => {
  const [mode, setMode] = createSignal<BranchMode>("new");
  const [branch, setBranch] = createSignal("");
  const [baseRef, setBaseRef] = createSignal(props.repo.currentBranch);
  const [customPath, setCustomPath] = createSignal<string | null>(null);
  const [addToWorkspace, setAddToWorkspace] = createSignal(true);
  const [branches, setBranches] = createSignal<BranchInfo[]>([]);
  const [submitting, setSubmitting] = createSignal(false);
  const [error, setError] = createSignal("");

  const targetPath = () =>
    customPath() ?? suggestWorktreePath(props.repo.path, branch());

  // Branches checked out in another worktree cannot be checked out again.
  const busyBranches = createMemo(
    () =>
      new Set([
        props.repo.currentBranch,
        ...(props.repo.worktrees ?? []).map((w) => w.branch),
      ]),
  );
  const branchOptions = createMemo<SearchableOption[]>(() =>
    branches()
      .filter((b) => !b.isRemote && !busyBranches().has(b.name))
      .map((b) => ({ value: b.name, label: b.name })),
  );

  const canSubmit = () =>
    !submitting() && branch().trim() !== "" && targetPath().trim() !== "";

  onMount(() => {
    void WailsBridge.listBranches(props.repo.path).then(setBranches);
    // Capture phase so Escape closes only this modal, not a parent dialog
    // (e.g. the Branch Picker) that also listens on window.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      if (!submitting()) props.onClose();
    };
    window.addEventListener("keydown", onKey, true);
    onCleanup(() => window.removeEventListener("keydown", onKey, true));
  });

  const switchMode = (next: BranchMode) => {
    setMode(next);
    setBranch("");
    setError("");
  };

  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    if (!canSubmit()) return;
    const target = targetPath().trim();
    const isNew = mode() === "new";
    setSubmitting(true);
    setError("");
    try {
      await WorktreeBridge.createWorktree(
        props.repo.path,
        target,
        branch().trim(),
        isNew ? baseRef().trim() : "",
        isNew,
      );
      if (addToWorkspace()) await repoStore.addRepository(target);
      await repoStore.refreshRepo(props.repo.path);
      props.onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  const modeButton = (value: BranchMode, label: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={mode() === value}
      onClick={() => switchMode(value)}
      class="flex-1 cursor-pointer rounded px-2 py-1 font-medium transition-colors"
      classList={{
        "bg-theme-surface text-theme-text shadow-sm": mode() === value,
        "text-theme-muted hover:text-theme-text": mode() !== value,
      }}
    >
      {label}
    </button>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-worktree-title"
      class="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting()) props.onClose();
      }}
    >
      <form
        onSubmit={(e) => void submit(e)}
        class="w-full max-w-lg overflow-hidden rounded-lg border border-theme-border bg-theme-surface text-xs text-theme-text shadow-2xl"
      >
        <div class="flex items-center justify-between gap-2 border-b border-theme-border bg-theme-elevated px-4 py-3">
          <div class="flex min-w-0 items-center gap-2">
            <GitFork
              size={16}
              class="shrink-0 text-theme-accent"
              aria-hidden="true"
            />
            <h2
              id="create-worktree-title"
              class="truncate text-sm font-semibold"
            >
              New Worktree
              <span class="ml-1.5 font-normal text-theme-muted">
                {props.repo.name}
              </span>
            </h2>
          </div>
          <button
            type="button"
            title="Close (Esc)"
            aria-label="Close"
            onClick={() => props.onClose()}
            class="cursor-pointer rounded p-1 text-theme-muted hover:bg-theme-hover hover:text-theme-text"
          >
            <X size={15} />
          </button>
        </div>

        <div class="space-y-3 px-4 py-3.5">
          <div
            role="radiogroup"
            aria-label="Branch mode"
            class="flex gap-1 rounded-md border border-theme-border bg-theme-canvas p-0.5"
          >
            {modeButton("new", "New Branch")}
            {modeButton("existing", "Existing Branch")}
          </div>

          <div>
            <Show
              when={mode() === "new"}
              fallback={
                <>
                  <span class={labelClass}>Branch</span>
                  <SearchableSelect
                    options={branchOptions()}
                    value={branch()}
                    onChange={setBranch}
                    ariaLabel="Existing branch"
                    placeholder={
                      branchOptions().length
                        ? "Select a local branch..."
                        : "No free local branches"
                    }
                    class="w-full"
                  />
                </>
              }
            >
              <label for="wt-branch" class={labelClass}>
                Branch name
              </label>
              <input
                id="wt-branch"
                type="text"
                ref={(el) => queueMicrotask(() => el.focus())}
                spellcheck={false}
                placeholder="feat/my-change"
                value={branch()}
                onInput={(e) => setBranch(e.currentTarget.value)}
                class={inputClass}
              />
            </Show>
          </div>

          <Show when={mode() === "new"}>
            <div>
              <label for="wt-base" class={labelClass}>
                Base ref
              </label>
              <input
                id="wt-base"
                type="text"
                spellcheck={false}
                placeholder={props.repo.currentBranch}
                value={baseRef()}
                onInput={(e) => setBaseRef(e.currentTarget.value)}
                class={inputClass}
              />
            </div>
          </Show>

          <div>
            <label for="wt-path" class={labelClass}>
              Folder
            </label>
            <input
              id="wt-path"
              type="text"
              spellcheck={false}
              placeholder="Pick a branch to suggest a folder"
              value={targetPath()}
              onInput={(e) => setCustomPath(e.currentTarget.value)}
              class={inputClass}
            />
            <Show when={customPath() !== null}>
              <button
                type="button"
                onClick={() => setCustomPath(null)}
                class="mt-1 cursor-pointer text-meta text-theme-accent hover:underline"
              >
                Use suggested folder
              </button>
            </Show>
          </div>

          <label class="flex cursor-pointer items-center gap-2 text-theme-text">
            <input
              type="checkbox"
              checked={addToWorkspace()}
              onChange={(e) => setAddToWorkspace(e.currentTarget.checked)}
              class="size-3.5 cursor-pointer accent-theme-accent"
            />
            Add worktree to active workspace
          </label>

          <Show when={error()}>
            <p
              role="alert"
              class="whitespace-pre-wrap break-words rounded border border-theme-deleted/40 bg-theme-deleted-bg px-2.5 py-1.5 font-mono text-meta text-theme-deleted"
            >
              {error()}
            </p>
          </Show>
        </div>

        <div class="flex items-center justify-end gap-2 border-t border-theme-border bg-theme-elevated/60 px-4 py-2.5">
          <button
            type="button"
            onClick={() => props.onClose()}
            disabled={submitting()}
            class="cursor-pointer rounded border border-theme-border bg-theme-surface px-3 py-1.5 font-medium text-theme-text hover:bg-theme-hover disabled:cursor-default disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canSubmit()}
            class="flex cursor-pointer items-center gap-1.5 rounded bg-theme-accent px-3 py-1.5 font-semibold text-theme-on-accent transition-opacity hover:opacity-90 disabled:cursor-default disabled:opacity-50"
          >
            <Show when={submitting()}>
              <LoaderCircle
                size={13}
                class="motion-safe:animate-spin"
                aria-hidden="true"
              />
            </Show>
            Create Worktree
          </button>
        </div>
      </form>
    </div>
  );
};
