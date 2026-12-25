import { useEffect, useRef, useState, type ReactNode } from "react";

export function DatabaseHorizontalScrollArea({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  const targetRef = useRef<HTMLDivElement>(null);
  const [metrics, setMetrics] = useState({
    canScroll: false,
    width: 0,
    left: 0,
  });
  const [isScrolling, setIsScrolling] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const visibilityTimerRef = useRef<number | null>(null);
  const dragRef = useRef<{ startX: number; startScrollLeft: number } | null>(
    null,
  );
  useEffect(() => {
    const target = targetRef.current;
    if (!target) return;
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
      const maxScroll = target.scrollWidth - target.clientWidth;
      const canScroll = maxScroll > 1;
      const width = canScroll
        ? Math.max(
            44,
            (target.clientWidth * target.clientWidth) / target.scrollWidth,
          )
        : 0;
      const left = canScroll
        ? (target.scrollLeft / maxScroll) * (target.clientWidth - width)
        : 0;
      setMetrics((current) =>
        current.canScroll === canScroll &&
        Math.abs(current.width - width) < 0.5 &&
        Math.abs(current.left - left) < 0.5
          ? current
          : { canScroll, width, left },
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
    if (target.firstElementChild)
      resizeObserver.observe(target.firstElementChild);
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
  }, []);
  const beginDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const target = targetRef.current;
    if (!target) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      startX: event.clientX,
      startScrollLeft: target.scrollLeft,
    };
    setIsDragging(true);
  };
  const drag = (event: React.PointerEvent<HTMLDivElement>) => {
    const target = targetRef.current;
    const start = dragRef.current;
    if (!target || !start) return;
    target.scrollLeft =
      start.startScrollLeft +
      (event.clientX - start.startX) *
        (target.scrollWidth / Math.max(target.clientWidth, 1));
  };
  const endDrag = () => {
    dragRef.current = null;
    setIsDragging(false);
  };
  return (
    <div
      className={`database-scroll-shell ${metrics.canScroll ? "has-overflow" : ""}`}
    >
      <div ref={targetRef} className={`${className} database-native-scroll`}>
        {children}
      </div>
      {metrics.canScroll && (
        <div
          className={`database-scrollbar ${isScrolling ? "is-scrolling" : ""} ${isDragging ? "is-dragging" : ""}`}
          aria-hidden="true"
        >
          <div
            className="database-scrollbar-thumb"
            style={{
              width: metrics.width,
              transform: `translateX(${metrics.left}px)`,
            }}
            onPointerDown={beginDrag}
            onPointerMove={drag}
            onPointerUp={endDrag}
            onLostPointerCapture={endDrag}
          />
        </div>
      )}
    </div>
  );
}
