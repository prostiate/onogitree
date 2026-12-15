import {
  createVirtualizer,
  defaultRangeExtractor,
  type Range,
} from "@tanstack/solid-virtual";
import {
  createMemo,
  createSignal,
  For,
  onCleanup,
  onMount,
  Show,
  type JSX,
} from "solid-js";

interface VirtualDiffRowsProps<T> {
  rows: T[];
  /** The scrolling ancestor shared by every file section of the diff. */
  scrollElement: () => HTMLElement | undefined;
  rowKey: (row: T) => string | number;
  /** Rows that stay mounted while off screen (hunk headers used by navigation). */
  isPinned: (row: T) => boolean;
  estimateSize: number;
  children: (row: NonNullable<T>) => JSX.Element;
}

function withPinned(range: Range, pinned: readonly number[]): number[] {
  const visible = defaultRangeExtractor(range);
  if (pinned.length === 0) return visible;
  return [...new Set([...visible, ...pinned])].sort((a, b) => a - b);
}

/**
 * Renders only the rows of one diff file section that are near the viewport of
 * a scroll container shared with other sections. Rows are absolutely
 * positioned, so pinned rows can stay mounted far away from the visible range.
 */
export function VirtualDiffRows<T>(props: VirtualDiffRowsProps<T>) {
  let list!: HTMLDivElement;
  // Offset of this list inside the scroll content; it moves when sections above resize.
  const [scrollMargin, setScrollMargin] = createSignal(0);
  const pinned = createMemo(() =>
    props.rows.flatMap((row, index) => (props.isPinned(row) ? [index] : [])),
  );

  const virtualizer = createVirtualizer<HTMLElement, HTMLDivElement>({
    get count() {
      return props.rows.length;
    },
    getScrollElement: () => props.scrollElement() ?? null,
    estimateSize: () => props.estimateSize,
    overscan: 20,
    get scrollMargin() {
      return scrollMargin();
    },
    // Getters return fresh functions so the virtualizer recomputes when rows change.
    get getItemKey() {
      const rows = props.rows;
      return (index: number) => props.rowKey(rows[index]);
    },
    get rangeExtractor() {
      const indexes = pinned();
      return (range: Range) => withPinned(range, indexes);
    },
  });

  onMount(() => {
    const scroller = props.scrollElement();
    if (!scroller) return;
    const updateMargin = () =>
      setScrollMargin(
        list.getBoundingClientRect().top -
          scroller.getBoundingClientRect().top +
          scroller.scrollTop,
      );
    updateMargin();
    // Any ancestor up to the scroller grows or shrinks when content above moves.
    const observer = new ResizeObserver(updateMargin);
    observer.observe(scroller);
    for (
      let node = list.parentElement;
      node && node !== scroller;
      node = node.parentElement
    ) {
      observer.observe(node);
    }
    onCleanup(() => observer.disconnect());
  });

  return (
    <div
      ref={list}
      class="relative"
      style={{ height: `${virtualizer.getTotalSize()}px` }}
    >
      <For each={virtualizer.getVirtualItems()}>
        {(item) => {
          let row!: HTMLDivElement;
          // Solid sets dynamic attributes after the ref callback.
          onMount(() => virtualizer.measureElement(row));
          return (
            <div
              ref={row}
              data-index={item.index}
              class="absolute left-0 top-0 w-full"
              style={{
                transform: `translateY(${item.start - scrollMargin()}px)`,
              }}
            >
              <Show keyed when={props.rows[item.index]}>
                {(value) => props.children(value)}
              </Show>
            </div>
          );
        }}
      </For>
    </div>
  );
}
