import { useLayoutEffect, useRef, useState } from "react";

function updateFades(strip: HTMLElement) {
  const max = strip.scrollWidth - strip.clientWidth;
  const left = String(strip.scrollLeft > 1);
  const right = String(strip.scrollLeft < max - 1);
  if (strip.dataset.fadeLeft !== left) strip.dataset.fadeLeft = left;
  if (strip.dataset.fadeRight !== right) strip.dataset.fadeRight = right;
}

// Scroll just the tab strip. Scrolling ancestors can move the document or
// dismiss a floating editor menu while the header changes size.
function reveal(strip: HTMLElement, tab: Element | null) {
  if (tab && strip.clientWidth) {
    const bounds = strip.getBoundingClientRect();
    const rect = tab.getBoundingClientRect();
    const pad = Math.max(0, Math.min(32, (bounds.width - rect.width) / 2));
    const before = rect.left - bounds.left - pad;
    const after = rect.right - bounds.right + pad;
    if (before < -0.5) strip.scrollLeft += Math.round(before);
    else if (after > 0.5) strip.scrollLeft += Math.round(after);
  }
  updateFades(strip);
}

export function useTabStrip(
  activeId: string,
  section: string,
  opened: string[],
) {
  const stripRef = useRef<HTMLDivElement>(null);
  const [inlineCreate, setInlineCreate] = useState(false);

  useLayoutEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const nav = strip.parentElement!;
    const layout = () => {
      // On narrow phones the add button scrolls with the tabs to leave
      // enough room for a readable title and its close button.
      const narrow = nav.clientWidth < 180;
      if (narrow !== inlineCreate) setInlineCreate(narrow);
      reveal(strip, strip.querySelector("[data-active=true]"));
    };
    const observer = new ResizeObserver(layout);
    observer.observe(nav);
    observer.observe(strip);
    observer.observe(strip.firstElementChild!);
    const scroll = () => updateFades(strip);
    const wheel = (event: WheelEvent) => {
      if (
        event.ctrlKey ||
        event.metaKey ||
        Math.abs(event.deltaX) >= Math.abs(event.deltaY) ||
        strip.scrollWidth <= strip.clientWidth
      )
        return;
      const unit =
        event.deltaMode === WheelEvent.DOM_DELTA_LINE
          ? 16
          : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
            ? strip.clientWidth
            : 1;
      event.preventDefault();
      strip.scrollLeft += event.deltaY * unit;
    };
    const focus = (event: FocusEvent) => {
      if (
        event.target instanceof HTMLElement &&
        event.target.matches(":focus-visible")
      )
        reveal(strip, event.target.closest(".document-tab") ?? event.target);
    };
    strip.addEventListener("scroll", scroll);
    strip.addEventListener("wheel", wheel, { passive: false });
    strip.addEventListener("focusin", focus);
    layout();
    return () => {
      observer.disconnect();
      strip.removeEventListener("scroll", scroll);
      strip.removeEventListener("wheel", wheel);
      strip.removeEventListener("focusin", focus);
    };
  }, [activeId, section, opened, inlineCreate]);

  return { stripRef, inlineCreate };
}
