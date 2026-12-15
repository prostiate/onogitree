import { Component, createSignal, For, Show } from "solid-js";
import { FolderOpen, FolderPlus, Plus, Trash2, X } from "../../../icons";

interface OpenLocalFolderTabProps {
  queuedPaths: readonly string[];
  openRepoPaths: ReadonlySet<string>;
  onBrowseMultiple: () => void;
  onAddPaths: (paths: readonly string[]) => void;
  onRemovePath: (path: string) => void;
  onClearQueue: () => void;
}

export const OpenLocalFolderTab: Component<OpenLocalFolderTabProps> = (
  props,
) => {
  const [inputPath, setInputPath] = createSignal("");

  const handleQueueInput = () => {
    const raw = inputPath().trim();
    if (!raw) return;
    const paths = raw
      .split(/\r?\n/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (paths.length > 0) {
      props.onAddPaths(paths);
      setInputPath("");
    }
  };

  return (
    <div class="space-y-3">
      <p class="text-theme-muted text-xs">
        Pick one or multiple Git repository folders (use{" "}
        <span class="font-mono text-theme-text">Ctrl+Click</span> /{" "}
        <span class="font-mono text-theme-text">Shift+Click</span> in the folder
        picker, or browse repeatedly to queue folders).
      </p>

      <div class="flex gap-2">
        <input
          type="text"
          placeholder="/home/user/workspaces/my-repo"
          value={inputPath()}
          onInput={(e) => setInputPath(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && inputPath().trim()) {
              handleQueueInput();
            }
          }}
          class="flex-1 px-3 py-1.5 bg-theme-canvas border border-theme-control-border rounded text-theme-text font-mono text-xs focus:outline-none focus:border-theme-accent"
        />
        <button
          type="button"
          onClick={handleQueueInput}
          disabled={!inputPath().trim()}
          class="px-3 py-1.5 bg-theme-elevated hover:bg-theme-hover disabled:opacity-40 border border-theme-border text-theme-text font-medium rounded text-xs flex items-center gap-1 cursor-pointer"
          title="Add path to queue"
        >
          <Plus class="w-3.5 h-3.5" />
          <span>Queue</span>
        </button>
        <button
          type="button"
          onClick={props.onBrowseMultiple}
          class="px-3 py-1.5 bg-theme-accent hover:opacity-90 text-theme-on-accent font-medium rounded text-xs flex items-center gap-1.5 cursor-pointer"
          title="Browse and select one or multiple repository folders"
        >
          <FolderOpen class="w-3.5 h-3.5" />
          <span>Browse Folders...</span>
        </button>
      </div>

      <Show
        when={props.queuedPaths.length > 0}
        fallback={
          <div class="flex flex-col items-center justify-center gap-1.5 rounded border border-dashed border-theme-border bg-theme-canvas/60 py-8 text-center text-theme-muted">
            <FolderPlus class="w-5 h-5 opacity-60" aria-hidden="true" />
            <p class="text-xs">No folders queued yet.</p>
            <p class="text-[11px]">
              Click{" "}
              <span class="text-theme-text font-medium">Browse Folders...</span>{" "}
              to select multiple repositories at once.
            </p>
          </div>
        }
      >
        <div class="space-y-1.5">
          <div class="flex items-center justify-between text-[11px] text-theme-muted">
            <span class="font-medium">
              Queued Repositories ({props.queuedPaths.length})
            </span>
            <button
              type="button"
              onClick={props.onClearQueue}
              class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-theme-hover hover:text-theme-deleted cursor-pointer"
            >
              <Trash2 class="w-3 h-3" />
              <span>Clear queue</span>
            </button>
          </div>

          <div class="max-h-52 overflow-y-auto rounded border border-theme-border divide-y divide-theme-border bg-theme-canvas">
            <For each={props.queuedPaths}>
              {(path) => {
                const name = path.replace(/\\/g, "/").split("/").pop() || path;
                const alreadyOpen = () => props.openRepoPaths.has(path);
                return (
                  <div class="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                    <div class="min-w-0 flex-1">
                      <div class="flex items-center gap-2">
                        <span class="font-medium text-theme-text truncate">
                          {name}
                        </span>
                        <Show when={alreadyOpen()}>
                          <span class="shrink-0 rounded bg-theme-elevated px-1.5 py-0.5 text-[10px] text-theme-muted">
                            Already open
                          </span>
                        </Show>
                      </div>
                      <p
                        class="font-mono text-[11px] text-theme-muted truncate"
                        title={path}
                      >
                        {path}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => props.onRemovePath(path)}
                      aria-label={`Remove ${name}`}
                      class="p-1 rounded text-theme-muted hover:bg-theme-hover hover:text-theme-deleted cursor-pointer shrink-0"
                    >
                      <X class="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              }}
            </For>
          </div>
        </div>
      </Show>
    </div>
  );
};
