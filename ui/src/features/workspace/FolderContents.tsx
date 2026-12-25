import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

type Props = {
  id: string;
  folderId: string;
  open: boolean;
  children: () => ReactNode;
};

// Keep the grid in place so a second toggle reverses the current transition.
// Its rows leave keyboard navigation and drag hit testing as soon as it closes.
export function FolderContents({ id, folderId, open, children }: Props) {
  const [mounted, setMounted] = useState(open);
  const panel = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (open) {
      setMounted(true);
      return;
    }
    if (!mounted) return;
    const transitions = panel.current?.getAnimations();
    if (!transitions?.length) {
      setMounted(false);
      return;
    }
    let cancelled = false;
    Promise.allSettled(transitions.map((t) => t.finished)).then(() => {
      if (!cancelled) setMounted(false);
    });
    return () => {
      cancelled = true;
    };
  }, [open, mounted]);

  return (
    <div
      ref={panel}
      id={id}
      className="folder-contents"
      inert={!open}
      aria-hidden={!open}
    >
      {(open || mounted) && (
        <div className="folder-items" data-folder-scope={folderId}>
          {children()}
        </div>
      )}
    </div>
  );
}
