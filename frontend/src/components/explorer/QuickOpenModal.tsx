import { Dialog } from "@kobalte/core/dialog";
import { Search, X } from "lucide-solid";
import {
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  For,
  on,
  Show,
  type Component,
} from "solid-js";
import { explorerStore } from "../../store/explorerStore";
import { workspaceStore } from "../../store/workspaceStore";
import type { IndexedFile } from "../../types/explorer";
import { FileIcon } from "../common/FileIcon";
import { RepoHistoryPill } from "../history/RepoHistoryPill";

const RESULT_LIMIT = 100;

const QuickOpenPicker: Component = () => {
  const [query, setQuery] = createSignal("");
  const [selected, setSelected] = createSignal(0);
  const matches = createMemo(() => explorerStore.searchFiles(query()));
  const results = createMemo(() => matches().slice(0, RESULT_LIMIT));
  const listId = createUniqueId();
  const optionId = (index: number) => `${listId}-${index}`;
  const activeIndex = () => Math.min(selected(), results().length - 1);
  const activeFile = () => results()[activeIndex()];

  createEffect(
    on(workspaceStore.repoPaths, (paths) => {
      setSelected(0);
      void explorerStore.refreshFileIndex(paths);
    }),
  );

  function open(file: IndexedFile) {
    explorerStore.setQuickOpenVisible(false);
    void explorerStore.openFile(file.repoPath, file.relPath);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.isComposing || !results().length) return;
    if (event.key === "Enter") {
      event.preventDefault();
      const file = activeFile();
      if (file) open(file);
    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      const step = event.key === "ArrowUp" ? -1 : 1;
      const next = (activeIndex() + step + results().length) % results().length;
      setSelected(next);
      document
        .getElementById(optionId(next))
        ?.scrollIntoView({ block: "nearest" });
    }
  }

  return (
    <>
      <header class="flex items-center justify-between gap-2 px-3 pb-1 pt-2">
        <Dialog.Title id={`${listId}-label`} class="text-section">
          Quick Open
        </Dialog.Title>
        <Dialog.CloseButton
          aria-label="Close Quick Open"
          class="cursor-pointer rounded p-1.5 text-theme-muted hover:bg-theme-hover hover:text-theme-text"
        >
          <X class="size-4" aria-hidden="true" />
        </Dialog.CloseButton>
      </header>
      <div class="mx-3 mb-2 flex items-center gap-2 rounded border border-theme-control-border bg-theme-canvas px-2.5 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-theme-accent">
        <Search class="size-4 shrink-0 text-theme-muted" aria-hidden="true" />
        <input
          type="text"
          role="combobox"
          data-quick-open-input
          aria-labelledby={`${listId}-label`}
          aria-expanded={results().length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            activeFile() ? optionId(activeIndex()) : undefined
          }
          autocomplete="off"
          spellcheck={false}
          value={query()}
          onInput={(event) => {
            setSelected(0);
            setQuery(event.currentTarget.value);
            const list = document.getElementById(listId);
            if (list) list.scrollTop = 0;
          }}
          onKeyDown={onKeyDown}
          placeholder="Search workspace files"
          class="min-h-9 min-w-0 flex-1 bg-transparent text-row outline-none placeholder:text-theme-muted focus-visible:outline-none"
        />
      </div>
      <ul
        id={listId}
        role="listbox"
        aria-label="Workspace files"
        class="max-h-[50vh] overflow-auto px-2"
      >
        <For each={results()}>
          {(file, index) => (
            <li
              id={optionId(index())}
              role="option"
              aria-selected={index() === activeIndex()}
              class="flex min-h-8 cursor-pointer items-center gap-2 rounded border-l border-transparent px-2 text-row hover:bg-theme-hover"
              classList={{
                "bg-theme-accent-soft !border-theme-accent hover:bg-theme-accent-soft":
                  index() === activeIndex(),
              }}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => open(file)}
              title={file.relPath}
            >
              <FileIcon filePath={file.relPath} class="shrink-0" />
              <span class="min-w-0 flex-1 truncate">{file.relPath}</span>
              <span class="max-w-[35%] min-w-0">
                <RepoHistoryPill path={file.repoPath} name={file.repoName} />
              </span>
            </li>
          )}
        </For>
      </ul>
      <Show
        when={explorerStore.indexError()}
        fallback={
          <p role="status" class="px-3 py-2 text-meta text-theme-muted">
            {explorerStore.indexLoading()
              ? "Indexing workspace files…"
              : !workspaceStore.repoPaths().length
                ? "Add a repository to search its files."
                : !matches().length
                  ? "No matching files"
                  : `${results().length === matches().length ? matches().length : `${results().length} of ${matches().length}`} files`}
          </p>
        }
      >
        <div class="flex flex-wrap items-center gap-2 px-3 py-2 text-meta">
          <p role="alert" class="min-w-0 break-words text-theme-deleted">
            Could not index files. {explorerStore.indexError()}
          </p>
          <button
            type="button"
            class="cursor-pointer rounded px-2 py-1 text-theme-accent hover:bg-theme-hover"
            onClick={() =>
              void explorerStore.refreshFileIndex(workspaceStore.repoPaths())
            }
          >
            Retry
          </button>
        </div>
      </Show>
    </>
  );
};

export const QuickOpenModal: Component = () => {
  let previousFocus: HTMLElement | undefined;
  return (
    <Dialog
      open={explorerStore.quickOpenVisible()}
      onOpenChange={explorerStore.setQuickOpenVisible}
    >
      <Dialog.Portal>
        <Dialog.Overlay class="fixed inset-0 z-50 bg-theme-canvas/75" />
        <div class="pointer-events-none fixed inset-0 z-50 flex items-start justify-center px-3 pt-[min(12vh,80px)]">
          <Dialog.Content
            class="pointer-events-auto w-full max-w-[560px] overflow-hidden rounded-lg bg-theme-elevated text-theme-text shadow-xl"
            onOpenAutoFocus={(event) => {
              const focused = document.activeElement;
              previousFocus =
                focused instanceof HTMLElement ? focused : undefined;
              const input = document.querySelector<HTMLInputElement>(
                "[data-quick-open-input]",
              );
              if (input) {
                event.preventDefault();
                input.focus();
              }
            }}
            onCloseAutoFocus={(event) => {
              if (previousFocus?.isConnected) {
                event.preventDefault();
                previousFocus.focus({ preventScroll: true });
              }
              previousFocus = undefined;
            }}
          >
            <QuickOpenPicker />
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog>
  );
};
