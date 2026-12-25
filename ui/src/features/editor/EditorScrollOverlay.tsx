import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDownToLine, ArrowUpToLine } from "lucide-react";

export function EditorScrollOverlay({
  targetRef,
  jumpSlot,
}: {
  targetRef: { current: HTMLElement | null };
  jumpSlot?: HTMLElement | null;
}) {
  const railRef = useRef<HTMLDivElement>(null);
  const [metrics, setMetrics] = useState({
    canScroll: false,
    atEnd: false,
    height: 0,
    top: 0,
  });
  const [isScrolling, setIsScrolling] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const visibilityTimerRef = useRef<number | null>(null);
  const dragRef = useRef<{ startY: number; startScrollTop: number } | null>(
    null,
  );

  useEffect(() => {
    const target = targetRef.current;
    const rail = railRef.current;
    if (!target || !rail) return;
    let frame = 0;
    const reveal = () => {
      setIsScrolling(true);
      if (visibilityTimerRef.current)
        window.clearTimeout(visibilityTimerRef.current);
      visibilityTimerRef.current = window.setTimeout(
        () => setIsScrolling(false),
        700,
      );
    };
    const refresh = () => {
      const maxScroll = target.scrollHeight - target.clientHeight;
      const railHeight = rail.clientHeight;
      const canScroll = maxScroll > 1 && railHeight > 0;
      const height = canScroll
        ? Math.min(
            railHeight,
            Math.max(
              36,
              (railHeight * target.clientHeight) / target.scrollHeight,
            ),
          )
        : 0;
      const atEnd = target.scrollTop >= maxScroll - 1;
      const progress = canScroll
        ? Math.min(1, Math.max(0, target.scrollTop / maxScroll))
        : 0;
      const top = progress * (railHeight - height);
      setMetrics((current) =>
        current.canScroll === canScroll &&
        current.atEnd === atEnd &&
        Math.abs(current.height - height) < 0.5 &&
        Math.abs(current.top - top) < 0.5
          ? current
          : { canScroll, height, top, atEnd },
      );
    };
    const scheduleRefresh = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(refresh);
    };
    const onScroll = () => {
      scheduleRefresh();
      reveal();
    };
    const resizeObserver = new ResizeObserver(scheduleRefresh);
    const mutationObserver = new MutationObserver(scheduleRefresh);
    resizeObserver.observe(target);
    resizeObserver.observe(rail);
    const notePage = target.querySelector(".note-page, .page-preview-content");
    if (notePage) resizeObserver.observe(notePage);
    mutationObserver.observe(target, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    target.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", scheduleRefresh);
    scheduleRefresh();
    return () => {
      window.cancelAnimationFrame(frame);
      if (visibilityTimerRef.current)
        window.clearTimeout(visibilityTimerRef.current);
      target.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", scheduleRefresh);
      resizeObserver.disconnect();
      mutationObserver.disconnect();
    };
  }, [targetRef]);

  const beginDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const target = targetRef.current;
    if (!target) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      startY: event.clientY,
      startScrollTop: target.scrollTop,
    };
    setIsDragging(true);
  };
  const drag = (event: React.PointerEvent<HTMLDivElement>) => {
    const target = targetRef.current;
    const rail = railRef.current;
    const start = dragRef.current;
    if (!target || !rail || !start) return;
    const travel = rail.clientHeight - metrics.height;
    if (travel <= 0) return;
    const maxScroll = target.scrollHeight - target.clientHeight;
    target.scrollTop =
      start.startScrollTop +
      ((event.clientY - start.startY) * maxScroll) / travel;
  };
  const endDrag = () => {
    dragRef.current = null;
    setIsDragging(false);
  };

  const jump = (end: boolean) => {
    const target = targetRef.current;
    if (!target) return;
    target.scrollTo({
      top: end ? target.scrollHeight : 0,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  };

  return (
    <>
      <div
        ref={railRef}
        className={`editor-scrollbar ${isScrolling ? "is-scrolling" : ""} ${isDragging ? "is-dragging" : ""}`}
        aria-hidden="true"
      >
        {metrics.canScroll && (
          <div
            className="editor-scrollbar-thumb"
            style={{
              height: metrics.height,
              transform: `translateY(${metrics.top}px)`,
            }}
            onPointerDown={beginDrag}
            onPointerMove={drag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onLostPointerCapture={endDrag}
          />
        )}
      </div>
      {jumpSlot &&
        metrics.canScroll &&
        createPortal(
          <div className="home-jumps" role="group" aria-label="메모 내 이동">
            <button
              type="button"
              aria-label="메모 맨 위로"
              data-nodi-tooltip="맨 위로"
              disabled={metrics.top < 0.5}
              onClick={() => jump(false)}
            >
              <ArrowUpToLine size={15} />
            </button>
            <button
              type="button"
              aria-label="메모 맨 아래로"
              data-nodi-tooltip="맨 아래로"
              disabled={metrics.atEnd}
              onClick={() => jump(true)}
            >
              <ArrowDownToLine size={15} />
            </button>
          </div>,
          jumpSlot,
        )}
    </>
  );
}
