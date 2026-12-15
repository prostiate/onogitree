import {
  Component,
  createSignal,
  onCleanup,
  onMount,
  Show,
  For,
  JSX,
} from "solid-js";
import { ChevronRight } from "../../icons";

export interface MenuItem {
  id: string;
  label: string;
  icon?: JSX.Element;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  divider?: boolean;
  onClick?: () => void;
  subItems?: MenuItem[];
}

interface ContextMenuProps {
  x: number;
  y: number;
  isOpen: boolean;
  items: MenuItem[];
  onClose: () => void;
}

const MENU_WIDTH = 224;
const SUBMENU_WIDTH = 216;
const VIEWPORT_MARGIN = 10;

export const ContextMenu: Component<ContextMenuProps> = (props) => {
  let menuRef: HTMLDivElement | undefined;
  const [activeSubmenu, setActiveSubmenu] = createSignal<string | null>(null);

  const handleClickOutside = (e: MouseEvent) => {
    if (menuRef && !menuRef.contains(e.target as Node)) {
      props.onClose();
    }
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      props.onClose();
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

  const getPosition = () => {
    const estimatedHeight = props.items.reduce(
      (sum, item) => sum + (item.divider ? 9 : 28),
      16,
    );

    let posX = props.x;
    let posY = props.y;

    if (posX + MENU_WIDTH > window.innerWidth - VIEWPORT_MARGIN) {
      posX = Math.max(
        VIEWPORT_MARGIN,
        window.innerWidth - MENU_WIDTH - VIEWPORT_MARGIN,
      );
    }
    if (posY + estimatedHeight > window.innerHeight - VIEWPORT_MARGIN) {
      posY = Math.max(
        VIEWPORT_MARGIN,
        window.innerHeight - estimatedHeight - VIEWPORT_MARGIN,
      );
    }

    return { x: posX, y: posY };
  };

  const openSubmenuLeft = () =>
    getPosition().x + MENU_WIDTH + SUBMENU_WIDTH >
    window.innerWidth - VIEWPORT_MARGIN;

  const itemClasses = (item: MenuItem) =>
    `w-full px-3 py-1.5 flex items-center justify-between gap-3 text-left transition-colors ${
      item.disabled
        ? "opacity-40 cursor-not-allowed text-theme-muted"
        : item.danger
          ? "cursor-pointer text-theme-deleted hover:bg-theme-deleted-bg"
          : "cursor-pointer text-theme-text hover:bg-theme-hover"
    }`;

  return (
    <Show when={props.isOpen}>
      <div
        ref={menuRef}
        role="menu"
        style={{
          top: `${getPosition().y}px`,
          left: `${getPosition().x}px`,
        }}
        class="fixed z-50 min-w-[216px] rounded-xl border border-theme-border bg-theme-elevated py-1.5 text-xs text-theme-text shadow-2xl select-none"
      >
        <For each={props.items}>
          {(item) => (
            <Show
              when={!item.divider}
              fallback={<div class="my-1 border-t border-theme-border" />}
            >
              <div
                class="relative group"
                onMouseEnter={() =>
                  setActiveSubmenu(item.subItems ? item.id : null)
                }
                onMouseLeave={() => {
                  if (activeSubmenu() === item.id) {
                    setActiveSubmenu(null);
                  }
                }}
              >
                <button
                  type="button"
                  role="menuitem"
                  aria-haspopup={item.subItems ? "menu" : undefined}
                  aria-expanded={
                    item.subItems ? activeSubmenu() === item.id : undefined
                  }
                  disabled={item.disabled}
                  onClick={() => {
                    if (item.disabled) return;
                    if (item.subItems) {
                      setActiveSubmenu((prev) =>
                        prev === item.id ? null : item.id,
                      );
                      return;
                    }
                    if (item.onClick) {
                      item.onClick();
                      props.onClose();
                    }
                  }}
                  class={itemClasses(item)}
                >
                  <div class="flex min-w-0 items-center gap-2">
                    <Show when={item.icon}>
                      <span class="flex h-4 w-4 shrink-0 items-center justify-center opacity-85 group-hover:opacity-100">
                        {item.icon}
                      </span>
                    </Show>
                    <span class="truncate font-medium">{item.label}</span>
                  </div>

                  <div class="flex shrink-0 items-center gap-1.5">
                    <Show when={item.shortcut}>
                      <span class="font-mono text-[10px] text-theme-muted">
                        {item.shortcut}
                      </span>
                    </Show>
                    <Show when={item.subItems}>
                      <ChevronRight
                        size={12}
                        class="text-theme-muted"
                        aria-hidden="true"
                      />
                    </Show>
                  </div>
                </button>

                <Show when={item.subItems && activeSubmenu() === item.id}>
                  <div
                    role="menu"
                    class={`absolute top-0 z-50 min-w-[208px] max-h-[75vh] overflow-y-auto rounded-xl border border-theme-border bg-theme-elevated py-1.5 text-xs text-theme-text shadow-2xl ${
                      openSubmenuLeft() ? "right-full mr-1" : "left-full ml-1"
                    }`}
                  >
                    <For each={item.subItems}>
                      {(sub) => (
                        <Show
                          when={!sub.divider}
                          fallback={
                            <div class="my-1 border-t border-theme-border" />
                          }
                        >
                          <button
                            type="button"
                            role="menuitem"
                            disabled={sub.disabled}
                            onClick={() => {
                              if (sub.disabled) return;
                              if (sub.onClick) {
                                sub.onClick();
                                props.onClose();
                              }
                            }}
                            class={itemClasses(sub)}
                          >
                            <div class="flex min-w-0 items-center gap-2">
                              <Show when={sub.icon}>
                                <span class="flex h-4 w-4 shrink-0 items-center justify-center opacity-85">
                                  {sub.icon}
                                </span>
                              </Show>
                              <span class="truncate font-medium">
                                {sub.label}
                              </span>
                            </div>
                          </button>
                        </Show>
                      )}
                    </For>
                  </div>
                </Show>
              </div>
            </Show>
          )}
        </For>
      </div>
    </Show>
  );
};
