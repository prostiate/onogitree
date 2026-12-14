import {
  Component,
  createMemo,
  createSignal,
  For,
  onCleanup,
  onMount,
  Show,
} from "solid-js";
import { Check, ChevronDown, Search } from "lucide-solid";

export interface SearchableOption {
  value: string;
  label: string;
  title?: string;
}

interface SearchableSelectProps {
  options: readonly SearchableOption[];
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  placeholder?: string;
  class?: string;
}

export const SearchableSelect: Component<SearchableSelectProps> = (props) => {
  const [open, setOpen] = createSignal(false);
  const [query, setQuery] = createSignal("");
  let containerRef: HTMLDivElement | undefined;
  let searchInputRef: HTMLInputElement | undefined;

  const selectedLabel = createMemo(
    () =>
      props.options.find((opt) => opt.value === props.value)?.label ??
      props.placeholder ??
      "Select…",
  );

  const filtered = createMemo(() => {
    const q = query().trim().toLowerCase();
    if (!q) return props.options;
    return props.options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.title ?? "").toLowerCase().includes(q),
    );
  });

  const close = () => {
    setOpen(false);
    setQuery("");
  };

  const toggle = () => {
    if (open()) {
      close();
    } else {
      setOpen(true);
      queueMicrotask(() => searchInputRef?.focus());
    }
  };

  const handleClickOutside = (e: MouseEvent) => {
    if (open() && containerRef && !containerRef.contains(e.target as Node)) {
      close();
    }
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (open() && e.key === "Escape") {
      e.preventDefault();
      close();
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
    <div ref={containerRef} class={`relative ${props.class ?? ""}`}>
      <button
        type="button"
        aria-label={props.ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open()}
        onClick={toggle}
        class="flex w-full min-w-0 items-center justify-between gap-1.5 rounded border border-theme-control-border bg-theme-canvas px-2 py-1.5 text-left text-meta text-theme-text hover:bg-theme-hover cursor-pointer"
      >
        <span class="truncate">{selectedLabel()}</span>
        <ChevronDown
          class="size-3.5 shrink-0 text-theme-muted"
          aria-hidden="true"
        />
      </button>

      <Show when={open()}>
        <div class="absolute left-0 top-full z-50 mt-1 w-56 max-w-[calc(100vw-2rem)] rounded-lg border border-theme-control-border bg-theme-elevated shadow-xl overflow-hidden">
          <div class="flex items-center gap-1.5 border-b border-theme-border px-2 py-1.5">
            <Search
              class="size-3.5 shrink-0 text-theme-muted"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="search"
              value={query()}
              onInput={(e) => setQuery(e.currentTarget.value)}
              placeholder="Filter…"
              aria-label={`Filter ${props.ariaLabel}`}
              class="min-w-0 flex-1 bg-transparent text-meta text-theme-text placeholder:text-theme-muted focus:outline-none"
            />
          </div>
          <ul
            role="listbox"
            class="max-h-60 overflow-auto py-1 text-meta text-theme-text"
          >
            <For
              each={filtered()}
              fallback={
                <li class="px-2.5 py-1.5 text-theme-muted">No matches</li>
              }
            >
              {(opt) => {
                const isSelected = () => opt.value === props.value;
                return (
                  <li>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected()}
                      title={opt.title ?? opt.label}
                      onClick={() => {
                        props.onChange(opt.value);
                        close();
                      }}
                      class={`flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left hover:bg-theme-hover cursor-pointer ${
                        isSelected()
                          ? "bg-theme-accent-soft font-semibold text-theme-text"
                          : ""
                      }`}
                    >
                      <span class="truncate">{opt.label}</span>
                      <Show when={isSelected()}>
                        <Check class="size-3.5 shrink-0 text-theme-accent" />
                      </Show>
                    </button>
                  </li>
                );
              }}
            </For>
          </ul>
        </div>
      </Show>
    </div>
  );
};
