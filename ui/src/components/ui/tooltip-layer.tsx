import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { isComposingKey } from "../../ime";

type NodiTooltipState = {
  target: HTMLElement;
  sequence: number;
  closing: boolean;
  text: string;
  left: number;
  top: number;
  placement: "top" | "bottom";
};

const NODI_TOOLTIP_ID = "nodi-global-tooltip";
const HOVER_DELAY = 320;
const FOCUS_DELAY = 80;
const SWITCH_DELAY = 110;

const NODI_TOOLTIP_TRIGGER_SELECTOR = [
  "[data-nodi-tooltip]",
  "button[aria-label]",
  "[role='button'][aria-label]",
  "[role='separator'][aria-label]",
].join(", ");

const NODI_TOOLTIP_MANAGED_EXTERNALLY_SELECTOR = [
  ".bn-toolbar",
  ".bn-formatting-toolbar",
  ".bn-side-menu",
  ".notice-area",
].join(", ");

export function NodiTooltipLayer() {
  const [tooltip, setTooltip] = useState<NodiTooltipState | null>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const rendered = useRef<NodiTooltipState | null>(null);

  useLayoutEffect(() => {
    const tooltipElement = tooltipRef.current;
    rendered.current = tooltip;
    if (!tooltipElement || !tooltip) return;

    if (tooltip.closing) {
      // A quick return to the same button reverses the transition. An old
      // completion must never dismiss a reopened tooltip or its successor.
      const finish = () =>
        setTooltip((value) => (value === tooltip ? null : value));
      const transitions = tooltipElement.getAnimations();
      if (!transitions.length) finish();
      else
        void Promise.allSettled(transitions.map((t) => t.finished)).then(
          finish,
        );
      return;
    }

    tooltipElement.style.setProperty("--nodi-tooltip-shift-x", "0px");
    const rect = tooltipElement.getBoundingClientRect();
    const viewportPadding = 9;
    if (tooltip.placement === "top" && rect.top < 0) {
      setTooltip({
        ...tooltip,
        placement: "bottom",
        top: tooltip.target.getBoundingClientRect().bottom + 8,
      });
      return;
    }
    const shift =
      rect.left < viewportPadding
        ? viewportPadding - rect.left
        : rect.right > window.innerWidth - viewportPadding
          ? window.innerWidth - viewportPadding - rect.right
          : 0;
    tooltipElement.style.setProperty("--nodi-tooltip-shift-x", `${shift}px`);

    const { target } = tooltip;
    const previous = target.getAttribute("aria-describedby");
    const ids = new Set((previous ?? "").split(/\s+/).filter(Boolean));
    ids.add(NODI_TOOLTIP_ID);
    target.setAttribute("aria-describedby", [...ids].join(" "));
    return () => {
      if (previous) target.setAttribute("aria-describedby", previous);
      else target.removeAttribute("aria-describedby");
    };
  }, [tooltip]);

  useEffect(() => {
    let activeTarget: HTMLElement | null = null;
    let sequence = 0;
    let showTimer: number | undefined;
    let suppressHoverAfterPointerDown = false;
    let pointerDownPosition: { x: number; y: number } | null = null;

    const prepareElement = (element: Element) => {
      if (element.closest(NODI_TOOLTIP_MANAGED_EXTERNALLY_SELECTOR)) return;
      const nativeTitle = element.getAttribute("title")?.trim();
      if (!nativeTitle) return;
      element.setAttribute("data-nodi-tooltip", nativeTitle);
      element.removeAttribute("title");
    };
    const prepareTree = (root: ParentNode) => {
      if (root instanceof Element) prepareElement(root);
      root.querySelectorAll?.("[title]").forEach(prepareElement);
    };
    prepareTree(document);

    const observer = new MutationObserver((mutations) => {
      if (activeTarget && !activeTarget.isConnected) dismiss();
      for (const mutation of mutations) {
        if (
          mutation.type === "attributes" &&
          mutation.target instanceof Element
        ) {
          const target = mutation.target;
          if (mutation.attributeName === "title") prepareElement(target);
          else if (target === activeTarget) {
            // Refresh a live status without restarting the tooltip animation.
            const text = getTooltipText(activeTarget);
            if (!text) dismiss();
            else
              setTooltip((current) =>
                current?.target === target &&
                !current.closing &&
                current.text !== text
                  ? { ...current, text }
                  : current,
              );
          }
          continue;
        }
        mutation.addedNodes.forEach((node) => {
          if (node instanceof Element) prepareTree(node);
        });
      }
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["title", "data-nodi-tooltip"],
    });

    const resolveTrigger = (target: EventTarget | null) => {
      if (!(target instanceof Element)) return null;
      const trigger = target.closest<HTMLElement>(
        NODI_TOOLTIP_TRIGGER_SELECTOR,
      );
      if (!trigger || trigger.closest(NODI_TOOLTIP_MANAGED_EXTERNALLY_SELECTOR))
        return null;
      return trigger;
    };
    const getTooltipText = (target: HTMLElement) => {
      const explicitText = target.dataset.nodiTooltip?.trim();
      if (explicitText) return explicitText;
      if (target.hasAttribute("data-tooltip-overflow")) {
        if (target instanceof HTMLInputElement) {
          return document.activeElement !== target && target.scrollWidth > target.clientWidth
            ? target.value
            : "";
        }
        const label = target.querySelector<HTMLElement>("[data-tooltip-label]");
        return label && label.scrollWidth > label.clientWidth
          ? (label.textContent?.trim() ?? "")
          : "";
      }
      if (target.textContent?.trim()) return "";
      return target.getAttribute("aria-label")?.trim() ?? "";
    };
    const dismiss = () => {
      if (!activeTarget) return;
      window.clearTimeout(showTimer);
      activeTarget = null;
      setTooltip((current) =>
        current && !current.closing ? { ...current, closing: true } : current,
      );
    };
    const scheduleShow = (target: HTMLElement, delay: number) => {
      if (target === activeTarget) return;
      dismiss();
      if (!getTooltipText(target)) return;
      activeTarget = target;
      const show = () => {
        if (!target.isConnected || activeTarget !== target) return;
        const text = getTooltipText(target);
        if (!text || !target.getClientRects().length) {
          activeTarget = null;
          return;
        }
        const rect = target.getBoundingClientRect();
        const placement = rect.top >= 54 ? "top" : "bottom";
        // Reverse an interrupted fade on re-entry, but replay the entrance
        // for a different button even when both buttons have the same text.
        const previous = rendered.current;
        setTooltip({
          target,
          sequence:
            previous?.target === target ? previous.sequence : ++sequence,
          closing: false,
          text,
          left: rect.left + rect.width / 2,
          top: placement === "top" ? rect.top - 8 : rect.bottom + 8,
          placement,
        });
      };
      if (delay === 0 || rendered.current?.target === target) show();
      else
        showTimer = window.setTimeout(
          show,
          rendered.current ? SWITCH_DELAY : delay,
        );
    };
    const handleMouseOver = (event: MouseEvent) => {
      if (suppressHoverAfterPointerDown) return;
      const target = resolveTrigger(event.target);
      if (target) scheduleShow(target, HOVER_DELAY);
    };
    const handleMouseMove = (event: MouseEvent) => {
      if (suppressHoverAfterPointerDown && pointerDownPosition) {
        const distance = Math.hypot(
          event.clientX - pointerDownPosition.x,
          event.clientY - pointerDownPosition.y,
        );
        if (distance <= 4) return;
        suppressHoverAfterPointerDown = false;
        pointerDownPosition = null;
      }
      const target = resolveTrigger(event.target);
      if (target) {
        scheduleShow(target, HOVER_DELAY);
        return;
      }
      if (activeTarget && document.activeElement !== activeTarget) dismiss();
    };
    const handleLeave = (event: MouseEvent | FocusEvent) => {
      const target = resolveTrigger(event.target);
      if (!target || target !== activeTarget) return;
      if (resolveTrigger(event.relatedTarget) === target) return;
      dismiss();
    };
    const handleFocusIn = (event: FocusEvent) => {
      if (suppressHoverAfterPointerDown) return;
      const target = resolveTrigger(event.target);
      if (target) scheduleShow(target, FOCUS_DELAY);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isComposingKey(event)) return;
      suppressHoverAfterPointerDown = false;
      pointerDownPosition = null;
      if (event.key === "Escape") {
        if (
          activeTarget?.hasAttribute("data-nodi-tooltip-toggle") &&
          rendered.current?.target === activeTarget
        )
          event.preventDefault();
        dismiss();
      }
    };
    const handlePointerDown = (event: PointerEvent) => {
      suppressHoverAfterPointerDown = true;
      pointerDownPosition = { x: event.clientX, y: event.clientY };
      if (
        activeTarget?.hasAttribute("data-nodi-tooltip-toggle") &&
        activeTarget === resolveTrigger(event.target)
      )
        return;
      dismiss();
    };
    // Help buttons have no other action. A tap or keyboard activation can
    // toggle the same tooltip used for hover without affecting normal buttons.
    const handleClick = (event: MouseEvent) => {
      const target = resolveTrigger(event.target);
      if (!target?.hasAttribute("data-nodi-tooltip-toggle")) return;
      if (activeTarget === target && rendered.current?.target === target)
        dismiss();
      else {
        dismiss();
        scheduleShow(target, 0);
      }
    };

    document.addEventListener("mouseover", handleMouseOver, true);
    document.addEventListener("mousemove", handleMouseMove, true);
    document.addEventListener("mouseout", handleLeave, true);
    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("click", handleClick, true);
    document.addEventListener("focusin", handleFocusIn, true);
    document.addEventListener("focusout", handleLeave, true);
    document.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("resize", dismiss);
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("blur", dismiss);

    return () => {
      observer.disconnect();
      window.clearTimeout(showTimer);
      document.removeEventListener("mouseover", handleMouseOver, true);
      document.removeEventListener("mousemove", handleMouseMove, true);
      document.removeEventListener("mouseout", handleLeave, true);
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("click", handleClick, true);
      document.removeEventListener("focusin", handleFocusIn, true);
      document.removeEventListener("focusout", handleLeave, true);
      document.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("blur", dismiss);
    };
  }, []);

  if (!tooltip) return null;
  return createPortal(
    <div
      key={tooltip.sequence}
      ref={tooltipRef}
      id={NODI_TOOLTIP_ID}
      className="nodi-tooltip"
      aria-hidden={tooltip.closing || undefined}
      data-placement={tooltip.placement}
      role="tooltip"
      style={{ left: tooltip.left, top: tooltip.top }}
    >
      {tooltip.text}
    </div>,
    document.body,
  );
}
