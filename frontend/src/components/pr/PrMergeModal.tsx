import { Dialog } from "@kobalte/core/dialog";
import { GitMerge } from "lucide-solid";
import { For, Show, createSignal, type Component } from "solid-js";
import { prStore } from "../../store/prStore";
import type { MergeMethod, PullRequestDetail } from "../../types/github";
import { prButton, prCheckbox, prErrorText, prPrimary } from "./prControls";

const methods: readonly { value: MergeMethod; label: string }[] = [
  { value: "merge", label: "Merge commit" },
  { value: "squash", label: "Squash and merge" },
  { value: "rebase", label: "Rebase and merge" },
];

export const PrMergeModal: Component<{ pr: PullRequestDetail }> = (props) => {
  const [open, setOpen] = createSignal(false);
  const [method, setMethod] = createSignal<MergeMethod>("merge");
  const [deleteBranch, setDeleteBranch] = createSignal(false);
  const [merging, setMerging] = createSignal(false);
  const [error, setError] = createSignal("");
  const mergeBlock = () => {
    if (props.pr.state !== "OPEN") return "This pull request is closed.";
    if (props.pr.isDraft)
      return "Mark this pull request ready for review before merging.";
    if (props.pr.mergeable === "CONFLICTING")
      return "Resolve merge conflicts before merging.";
    return "";
  };

  async function merge() {
    if (merging() || mergeBlock()) return;
    setMerging(true);
    setError("");
    try {
      await prStore.mergeActivePR(method(), deleteBranch());
      setOpen(false);
    } catch (cause) {
      setError(prErrorText(cause));
    } finally {
      setMerging(false);
    }
  }

  return (
    <Dialog
      open={open()}
      onOpenChange={(next) => {
        if (!merging()) setOpen(next);
      }}
    >
      <Dialog.Trigger
        class={prButton}
        disabled={Boolean(mergeBlock())}
        title={mergeBlock() || undefined}
      >
        <GitMerge class="size-3.5" aria-hidden="true" /> Merge
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay class="fixed inset-0 z-50 bg-theme-canvas/75" />
        <div class="pointer-events-none fixed inset-0 z-50 grid place-items-center p-3">
          <Dialog.Content class="pointer-events-auto max-h-full w-full max-w-md overflow-auto rounded-lg bg-theme-elevated p-4 text-theme-text shadow-xl">
            <Dialog.Title class="text-title font-semibold">
              Merge pull request #{props.pr.number}?
            </Dialog.Title>
            <Dialog.Description class="mt-1 break-words text-row text-theme-muted">
              Merge{" "}
              <span class="font-mono text-theme-text">
                {props.pr.headRefName}
              </span>{" "}
              into{" "}
              <span class="font-mono text-theme-text">
                {props.pr.baseRefName}
              </span>
              .
            </Dialog.Description>
            <form
              class="mt-4 space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                void merge();
              }}
            >
              <fieldset class="space-y-1" disabled={merging()}>
                <legend class="mb-1 text-meta font-semibold">
                  Merge strategy
                </legend>
                <For each={methods}>
                  {(choice) => (
                    <label class="flex min-h-7 cursor-pointer items-center gap-2 text-row">
                      <input
                        type="radio"
                        name="pr-merge-method"
                        class="accent-theme-accent"
                        checked={method() === choice.value}
                        onChange={() => setMethod(choice.value)}
                      />
                      {choice.label}
                    </label>
                  )}
                </For>
              </fieldset>
              <label class="flex min-h-7 cursor-pointer items-center gap-2 text-row">
                <input
                  type="checkbox"
                  class={prCheckbox}
                  disabled={merging()}
                  checked={deleteBranch()}
                  onChange={(event) =>
                    setDeleteBranch(event.currentTarget.checked)
                  }
                />
                Delete branch after merge
              </label>
              <Show when={error()}>
                <p
                  role="alert"
                  class="break-words text-meta text-theme-deleted"
                >
                  {error()}
                </p>
              </Show>
              <div class="flex flex-wrap justify-end gap-2">
                <Dialog.CloseButton class={prButton} disabled={merging()}>
                  Cancel
                </Dialog.CloseButton>
                <button
                  type="submit"
                  class={prPrimary}
                  disabled={merging() || Boolean(mergeBlock())}
                >
                  {merging() ? "Merging…" : "Confirm merge"}
                </button>
              </div>
            </form>
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog>
  );
};
