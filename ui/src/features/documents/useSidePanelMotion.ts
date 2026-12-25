import { useCallback, useLayoutEffect, useRef, type RefObject } from "react";
import { keepPanelSourceVisible } from "./panel-scroll-anchor";

// A different block or child page remounts its panel in the same React commit.
// Transfer only the space still occupied by the outgoing panel in that workspace.
const outgoingSpace = new WeakMap<HTMLElement, number>();

// The panel keeps its full width while the editor and the panel's leading
// edge move together. Overlay mode never changes the size of the editor.
export function useSidePanelMotion(
  panelRef: RefObject<HTMLElement | null>,
  source: string,
  onClose: () => void,
) {
  const latestClose = useRef(onClose);
  const pending = useRef<(() => void) | null>(null);
  const motion = useRef<AbortController | null>(null);
  useLayoutEffect(() => {
    latestClose.current = onClose;
  }, [onClose]);

  const move = useCallback(
    (closing: boolean) => {
      const panel = panelRef.current;
      if (!panel) return;
      const layer = panel.closest<HTMLElement>(".page-preview-layer") ?? panel;
      const docked = getComputedStyle(layer).position === "relative";
      const target = docked ? layer : panel;
      motion.current?.abort();
      const controller = new AbortController();
      motion.current = controller;
      if (docked) keepPanelSourceVisible(layer, source, controller.signal);
      layer.setAttribute("data-moving", "");
      layer.toggleAttribute("data-closed", closing);
      layer.style.removeProperty("--previous-space");
      const transitions = target
        .getAnimations()
        .filter((a) => a instanceof CSSTransition);
      const done = () => {
        if (controller.signal.aborted) return;
        controller.abort();
        layer.removeAttribute("data-moving");
        if (closing) pending.current?.();
      };
      if (!transitions.length) {
        done();
        return;
      }
      void Promise.allSettled(transitions.map((a) => a.finished)).then(done);
    },
    [panelRef, source],
  );

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const layer = panel.closest<HTMLElement>(".page-preview-layer") ?? panel;
    const desk = layer.parentElement!;
    const previous = outgoingSpace.get(desk);
    if (previous) layer.style.setProperty("--previous-space", previous + "px");
    layer.setAttribute("data-closed", "");
    // Wait for the preview to measure its preferred width before enabling
    // the transition, so its initial estimate never moves the editor.
    const frame = requestAnimationFrame(() => {
      if (!pending.current) move(false);
    });
    return () => {
      const style = getComputedStyle(layer);
      if (style.position === "relative") {
        outgoingSpace.set(
          desk,
          layer.offsetWidth + parseFloat(style.marginRight),
        );
        queueMicrotask(() => outgoingSpace.delete(desk));
      }
      cancelAnimationFrame(frame);
      motion.current?.abort();
    };
  }, [move, panelRef]);

  return useCallback(
    (afterClose?: () => void) => {
      if (pending.current) return;
      pending.current = afterClose ?? (() => latestClose.current());
      move(true);
    },
    [move],
  );
}
