// Keep the same paragraph at the same height as the document rewraps.
// Capture again on close because the reader may have scrolled in the meantime.
export function keepPanelSourceVisible(
  layer: HTMLElement,
  selector: string,
  signal: AbortSignal,
) {
  const stage = layer.parentElement?.querySelector<HTMLElement>(
    ".main-area .editor-stage",
  );
  if (!stage) return;
  const viewport = stage.getBoundingClientRect();
  let block = stage.querySelector(selector);
  let top = block?.getBoundingClientRect().top ?? -1;
  if (!block || top < viewport.top || top >= viewport.bottom) {
    if (!stage.scrollTop) return;
    block =
      document
        .elementFromPoint(
          viewport.left + viewport.width / 2,
          viewport.top + viewport.height / 2,
        )
        ?.closest("[data-id]") ?? null;
    if (!block || !stage.contains(block)) return;
    top = block.getBoundingClientRect().top;
  }

  const anchor = block;
  const atStart = stage.scrollTop === 0;
  let width = stage.clientWidth;
  const adjust = () => {
    if (width === stage.clientWidth || !stage.contains(anchor)) return;
    width = stage.clientWidth;
    const currentTop = anchor.getBoundingClientRect().top;
    if (atStart && currentTop < viewport.bottom - 32) return;
    stage.scrollTop += currentTop - top;
  };
  const observer = new ResizeObserver(adjust);
  observer.observe(stage);
  const stop = () => {
    observer.disconnect();
    signal.removeEventListener("abort", finish);
    stage.removeEventListener("wheel", stop);
    stage.removeEventListener("pointerdown", stop);
  };
  const finish = () => {
    adjust();
    stop();
  };
  signal.addEventListener("abort", finish, { once: true });
  stage.addEventListener("wheel", stop, { passive: true });
  stage.addEventListener("pointerdown", stop);
}
