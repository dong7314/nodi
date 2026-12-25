import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { isComposingKey } from "../../ime";

const WIDTH_KEY = "nodi:page-drawer-width";

export function usePreviewSize(panelRef: RefObject<HTMLElement | null>) {
  const [preferred, setPreferred] = useState(() => {
    const stored = Number(window.localStorage.getItem(WIDTH_KEY));
    return Number.isFinite(stored) && stored > 0 ? stored : null;
  });
  const [space, setSpace] = useState({ viewport: window.innerWidth, split: 0 });
  const [isResizing, setIsResizing] = useState(false);
  const start = useRef<{ x: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const layer = panelRef.current?.parentElement;
    const desk = layer?.parentElement;
    if (!layer || !desk) return;
    const sidebar = desk.querySelector<HTMLElement>(":scope > .sidebar");
    const measure = () => {
      const viewport = desk.clientWidth;
      const style = getComputedStyle(layer);
      // CSS docks the panel only when two documents fit next to the library.
      const split =
        style.position === "relative"
          ? viewport -
            (sidebar?.offsetWidth ?? 0) -
            2 * parseFloat(style.marginTop)
          : 0;
      setSpace((prev) =>
        prev.viewport === viewport && prev.split === split
          ? prev
          : { viewport, split },
      );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(desk);
    if (sidebar) observer.observe(sidebar);
    measure();
    return () => observer.disconnect();
  }, [panelRef]);

  const min = Math.min(440, space.viewport);
  const max = Math.max(min, space.viewport - 48);
  const fit = (value: number) =>
    Math.round(Math.min(max, Math.max(min, value)));
  const automatic = Math.min(
    680,
    space.split ? space.split / 2 : space.viewport * 0.56,
  );
  const width = fit(preferred ?? automatic);
  const docked = space.split > 0 && width <= space.split - 440;
  const save = (value: number) => {
    setPreferred(value);
    window.localStorage.setItem(WIDTH_KEY, String(value));
  };

  const endResize = () => {
    if (!start.current) return;
    start.current = null;
    setIsResizing(false);
    save(width);
  };

  return {
    width,
    docked,
    isResizing,
    handle: {
      "aria-valuemin": min,
      "aria-valuemax": max,
      "aria-valuenow": width,
      onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
        event.preventDefault();
        event.stopPropagation();
        event.currentTarget.setPointerCapture(event.pointerId);
        start.current = { x: event.clientX, width };
        setIsResizing(true);
      },
      onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
        if (start.current) {
          setPreferred(
            fit(start.current.width + start.current.x - event.clientX),
          );
        }
      },
      onPointerUp: endResize,
      onPointerCancel: endResize,
      onLostPointerCapture: endResize,
      onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
        if (isComposingKey(event.nativeEvent)) return;
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        save(fit(width + (event.key === "ArrowLeft" ? 24 : -24)));
      },
    },
  };
}
