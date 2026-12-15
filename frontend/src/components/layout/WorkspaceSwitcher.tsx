import {
  Component,
  createSignal,
  For,
  onCleanup,
  onMount,
  Show,
} from "solid-js";
import {
  Check,
  ChevronDown,
  Download,
  FolderClosed,
  FolderOpen,
  Layers,
  Pencil,
  Plus,
  Save,
  Trash2,
  Upload,
} from "../../icons";
import { repoStore } from "../../store/repoStore";
import { workspaceManagerStore } from "../../store/workspaceManagerStore";
import { confirmStore } from "../../store/confirmStore";

type PromptMode =
  | { kind: "save-as" }
  | { kind: "new" }
  | { kind: "rename"; workspaceId: string };

export const WorkspaceSwitcher: Component = () => {
  const [open, setOpen] = createSignal(false);
  const [promptMode, setPromptMode] = createSignal<PromptMode | null>(null);
  const [inputName, setInputName] = createSignal("");
  let containerRef: HTMLDivElement | undefined;
  let nameInputRef: HTMLInputElement | undefined;

  const active = () => workspaceManagerStore.activeWorkspace();
  const repoCount = () => repoStore.repositories().length;

  const closeMenu = () => {
    setOpen(false);
    setPromptMode(null);
    setInputName("");
  };

  const openPrompt = (mode: PromptMode, initial = "") => {
    setPromptMode(mode);
    setInputName(initial);
    queueMicrotask(() => {
      nameInputRef?.focus();
      nameInputRef?.select();
    });
  };

  const submitPrompt = async () => {
    const mode = promptMode();
    const trimmed = inputName().trim();
    if (!mode || !trimmed) return;
    if (mode.kind === "save-as") {
      await workspaceManagerStore.saveWorkspaceAs(trimmed);
    } else if (mode.kind === "new") {
      await workspaceManagerStore.createWorkspace(trimmed);
    } else if (mode.kind === "rename") {
      await workspaceManagerStore.renameWorkspace(mode.workspaceId, trimmed);
    }
    setPromptMode(null);
    setInputName("");
  };

  const handleClickOutside = (e: MouseEvent) => {
    if (open() && containerRef && !containerRef.contains(e.target as Node)) {
      closeMenu();
    }
  };
  const handleKeyDown = (e: KeyboardEvent) => {
    if (open() && e.key === "Escape") {
      e.preventDefault();
      closeMenu();
    }
  };

  onMount(() => {
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
  });
  onCleanup(() => {
    document.removeEventListener("mousedown", handleClickOutside);
    document.removeEventListener("keydown", handleKeyDown);
  });

  return (
    <div ref={containerRef} class="relative flex-shrink-0">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open()}
        onClick={() => {
          if (open()) {
            closeMenu();
          } else {
            workspaceManagerStore.clearMessages();
            void workspaceManagerStore.refreshList();
            setOpen(true);
          }
        }}
        title="Switch, Save As, Export, or Close Workspace"
        class="flex items-center gap-1.5 px-2.5 py-1 bg-carbon-elevated hover:bg-carbon-hover border border-carbon-border rounded-lg text-gray-200 font-medium transition-colors cursor-pointer max-w-[200px]"
      >
        <Layers class="w-3.5 h-3.5 text-theme-accent shrink-0" />
        <span class="truncate">{active()?.name || "No Workspace"}</span>
        <Show when={active()}>
          <span class="px-1 rounded bg-theme-surface text-[10px] tabular-nums text-theme-muted shrink-0">
            {repoCount()}
          </span>
        </Show>
        <ChevronDown class="w-3 h-3 text-gray-400 shrink-0" />
      </button>

      <Show when={open()}>
        <div
          role="menu"
          class="absolute left-0 top-full z-50 mt-1.5 w-72 rounded-xl border border-theme-control-border bg-theme-elevated shadow-2xl overflow-hidden text-meta text-theme-text"
        >
          <div class="px-3 py-2 border-b border-theme-border flex items-center justify-between">
            <span class="text-[11px] font-semibold uppercase tracking-wider text-theme-muted">
              Workspaces
            </span>
            <span class="text-[11px] tabular-nums text-theme-muted">
              {workspaceManagerStore.workspaces().length} saved
            </span>
          </div>

          {/* Saved Workspaces List */}
          <div class="max-h-52 overflow-auto py-1">
            <For
              each={workspaceManagerStore.workspaces()}
              fallback={
                <div class="px-3 py-2 text-theme-muted">
                  No saved workspaces yet.
                </div>
              }
            >
              {(ws) => (
                <div class="group flex items-center gap-1 px-2 py-0.5 hover:bg-theme-hover">
                  <button
                    type="button"
                    onClick={() => {
                      void workspaceManagerStore.switchWorkspace(ws.id);
                      closeMenu();
                    }}
                    class="flex flex-1 min-w-0 items-center gap-2 py-1 text-left cursor-pointer"
                  >
                    <span class="w-3.5 shrink-0 flex items-center justify-center">
                      <Show when={ws.isActive}>
                        <Check class="w-3.5 h-3.5 text-theme-accent" />
                      </Show>
                    </span>
                    <span
                      class={`truncate flex-1 ${
                        ws.isActive ? "font-semibold text-theme-text" : ""
                      }`}
                    >
                      {ws.name}
                    </span>
                    <span class="text-[10px] tabular-nums text-theme-muted shrink-0">
                      {ws.repos?.length ?? 0}
                    </span>
                  </button>
                  <button
                    type="button"
                    title={`Rename ${ws.name}`}
                    aria-label={`Rename ${ws.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      openPrompt(
                        { kind: "rename", workspaceId: ws.id },
                        ws.name,
                      );
                    }}
                    class="opacity-0 group-hover:opacity-100 p-1 rounded text-theme-muted hover:text-theme-text hover:bg-theme-canvas cursor-pointer"
                  >
                    <Pencil class="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    title={`Delete ${ws.name}`}
                    aria-label={`Delete ${ws.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      void confirmStore
                        .confirm({
                          title: "Delete Workspace",
                          message: `Delete saved workspace "${ws.name}"? Your repositories on disk will not be affected.`,
                          confirmLabel: "Delete",
                          danger: true,
                        })
                        .then((ok) => {
                          if (ok) {
                            void workspaceManagerStore.deleteWorkspace(ws.id);
                          }
                        });
                    }}
                    class="opacity-0 group-hover:opacity-100 p-1 rounded text-theme-muted hover:text-theme-deleted hover:bg-theme-canvas cursor-pointer"
                  >
                    <Trash2 class="w-3 h-3" />
                  </button>
                </div>
              )}
            </For>
          </div>

          {/* Inline Name Prompt (Save As / New / Rename) */}
          <Show when={promptMode()}>
            {(mode) => (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitPrompt();
                }}
                class="border-t border-theme-border bg-theme-surface p-2.5 space-y-2"
              >
                <label class="block text-[11px] font-medium text-theme-muted">
                  {mode().kind === "save-as"
                    ? "Save current repos as workspace:"
                    : mode().kind === "new"
                      ? "New workspace name:"
                      : "Rename workspace:"}
                </label>
                <div class="flex items-center gap-1.5">
                  <input
                    ref={nameInputRef}
                    type="text"
                    value={inputName()}
                    onInput={(e) => setInputName(e.currentTarget.value)}
                    placeholder="e.g. Work Monorepo"
                    class="min-w-0 flex-1 rounded border border-theme-control-border bg-theme-canvas px-2 py-1 text-meta text-theme-text focus:outline-none focus:border-theme-accent"
                  />
                  <button
                    type="submit"
                    disabled={!inputName().trim()}
                    class="px-2.5 py-1 rounded bg-theme-accent text-theme-on-accent font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              </form>
            )}
          </Show>

          {/* Actions */}
          <div class="border-t border-theme-border py-1">
            <button
              type="button"
              onClick={() =>
                openPrompt(
                  { kind: "save-as" },
                  active()?.name ? `${active()!.name} Copy` : "My Workspace",
                )
              }
              class="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-theme-hover cursor-pointer"
            >
              <Save class="w-3.5 h-3.5 text-theme-accent" />
              <span>Save Workspace As…</span>
            </button>
            <button
              type="button"
              onClick={() => openPrompt({ kind: "new" }, "")}
              class="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-theme-hover cursor-pointer"
            >
              <Plus class="w-3.5 h-3.5 text-theme-muted" />
              <span>New Empty Workspace…</span>
            </button>
            <div class="my-1 border-t border-theme-border/60" />
            <button
              type="button"
              disabled={!active()}
              onClick={() => {
                void workspaceManagerStore.exportWorkspaceFile(
                  active()?.id ?? "",
                );
                closeMenu();
              }}
              class="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-theme-hover disabled:opacity-40 cursor-pointer"
            >
              <Download class="w-3.5 h-3.5 text-theme-muted" />
              <span>Export .onogitree-workspace File…</span>
            </button>
            <button
              type="button"
              onClick={() => {
                void workspaceManagerStore.importWorkspaceFile();
                closeMenu();
              }}
              class="w-full flex items-center gap-2 px-3 py-1.5 text-left hover:bg-theme-hover cursor-pointer"
            >
              <Upload class="w-3.5 h-3.5 text-theme-muted" />
              <span>Open .onogitree-workspace File…</span>
            </button>
            <Show when={active()}>
              <div class="my-1 border-t border-theme-border/60" />
              <button
                type="button"
                onClick={() => {
                  void workspaceManagerStore.closeWorkspace();
                  closeMenu();
                }}
                class="w-full flex items-center gap-2 px-3 py-1.5 text-left text-theme-deleted hover:bg-theme-deleted-bg cursor-pointer"
              >
                <FolderClosed class="w-3.5 h-3.5" />
                <span>Close Workspace</span>
              </button>
            </Show>
          </div>

          <Show when={workspaceManagerStore.errorMessage()}>
            <p
              role="alert"
              class="px-3 py-1.5 border-t border-theme-border text-[11px] text-theme-deleted bg-theme-deleted-bg/40"
            >
              {workspaceManagerStore.errorMessage()}
            </p>
          </Show>
          <Show when={workspaceManagerStore.statusMessage()}>
            <p
              role="status"
              class="px-3 py-1.5 border-t border-theme-border text-[11px] text-theme-added flex items-center gap-1.5"
            >
              <FolderOpen class="w-3 h-3 shrink-0" />
              <span class="truncate">
                {workspaceManagerStore.statusMessage()}
              </span>
            </p>
          </Show>
        </div>
      </Show>
    </div>
  );
};
