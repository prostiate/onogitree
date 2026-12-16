/**
 * Installs a single delegated pointerover listener that automatically supplies
 * native hover tooltips (`title`) for any `.truncate` element across the app
 * whose text is actually clipped (`scrollWidth > clientWidth`) and that does
 * not already define a custom `title`.
 */
export function installOverflowTooltips(): () => void {
  if (typeof document === "undefined") return () => {};

  const handlePointerOver = (event: PointerEvent) => {
    const rawTarget = event.target;
    if (!(rawTarget instanceof Element)) return;
    const el = rawTarget.closest(".truncate");
    if (!(el instanceof HTMLElement)) return;

    const existingTitle = el.getAttribute("title");
    const isAuto = el.dataset.autoTooltip === "1";
    // Never overwrite a hand-crafted tooltip.
    if (existingTitle && !isAuto) return;

    const isOverflowing = el.scrollWidth > el.clientWidth + 1;
    if (isOverflowing) {
      const text = el.textContent?.trim() ?? "";
      if (text) {
        el.title = text;
        el.dataset.autoTooltip = "1";
      }
    } else if (isAuto) {
      el.removeAttribute("title");
      delete el.dataset.autoTooltip;
    }
  };

  document.addEventListener("pointerover", handlePointerOver, {
    passive: true,
  });
  return () => {
    document.removeEventListener("pointerover", handlePointerOver);
  };
}
