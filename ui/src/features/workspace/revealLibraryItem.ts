// Only scroll the notebook. A folder may still be opening higher up the list.
export function revealLibraryItem(row: HTMLElement, includeChildren = false) {
  const viewport = row.closest<HTMLElement>(".pages-section");
  if (!viewport) return;

  const reveal = () => {
    if (!row.isConnected || row.closest("[inert]")) return;
    const rect = row.getBoundingClientRect();
    const bounds = viewport.getBoundingClientRect();
    const group =
      includeChildren && row.getAttribute("aria-expanded") === "true"
        ? row.parentElement
        : null;
    const bottom = group
      ? Math.min(group.getBoundingClientRect().bottom, rect.bottom + 88)
      : rect.bottom;
    const delta =
      rect.top < bounds.top
        ? rect.top - bounds.top - 4
        : Math.min(
            Math.max(0, rect.top - bounds.top),
            Math.max(0, bottom - bounds.bottom + 4),
          );
    if (delta) viewport.scrollTop += delta;
  };

  const animations: Animation[] = [];
  const own = row.parentElement?.querySelector<HTMLElement>(
    ":scope > .folder-contents",
  );
  if (includeChildren && own) animations.push(...own.getAnimations());
  for (
    let panel = row.closest(".folder-contents");
    panel;
    panel = panel.parentElement?.closest(".folder-contents") ?? null
  ) {
    animations.push(...panel.getAnimations());
  }
  if (!animations.length) reveal();
  else
    Promise.all(animations.map((a) => a.finished)).then(reveal, () => {
      // A rapid second toggle cancelled the original request.
    });
}
