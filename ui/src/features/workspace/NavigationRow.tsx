import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { StoredPage } from "../../page-store";
import { PageGlyph } from "../../components/ui/page-glyph";
import { Input } from "../../components/ui/input";
import { isComposingKey } from "../../ime";

export function InlineNavRename({
  value,
  ariaLabel,
  onSubmit,
  onCancel,
}: {
  value: string;
  ariaLabel: string;
  onSubmit: (value: string) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelledRef = useRef(false);

  useEffect(() => {
    window.requestAnimationFrame(() => inputRef.current?.select());
  }, []);

  return (
    <Input
      appearance="inline"
      ref={inputRef}
      className="sidebar-inline-rename"
      value={draft}
      aria-label={ariaLabel}
      onClick={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        if (!cancelledRef.current) onSubmit(draft);
      }}
      onKeyDown={(event) => {
        if (isComposingKey(event.nativeEvent)) return;
        event.stopPropagation();
        if (event.key === "Enter") {
          event.preventDefault();
          onSubmit(draft);
        }
        if (event.key === "Escape") {
          event.preventDefault();
          cancelledRef.current = true;
          onCancel();
        }
      }}
    />
  );
}

export function NavItem({
  page,
  active = false,
  editing = false,
  draggable = false,
  dragging = false,
  dropPlacement = null,
  onClick,
  onContextMenu,
  onRename,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onMouseUp,
}: {
  page: StoredPage;
  active?: boolean;
  editing?: boolean;
  draggable?: boolean;
  dragging?: boolean;
  dropPlacement?: "before" | "after" | null;
  onClick?: () => void;
  onContextMenu?: (event: ReactMouseEvent<HTMLButtonElement>) => void;
  onRename?: (value: string) => void;
  onPointerDown?: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onPointerMove?: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onPointerUp?: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onPointerCancel?: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onMouseUp?: (event: ReactMouseEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      type="button"
      className={`nav-item ${active ? "active" : ""} ${editing ? "is-editing" : ""} ${draggable ? "is-page-draggable" : ""} ${dragging ? "is-dragging" : ""} ${dropPlacement ? `is-drop-${dropPlacement}` : ""}`}
      data-sidebar-page-id={draggable ? page.id : undefined}
      data-note-id={page.id}
      aria-current={active ? "page" : undefined}
      aria-label={page.title || "제목 없음"}
      data-tooltip-overflow={!editing || undefined}
      onClick={() => {
        if (!editing) onClick?.();
      }}
      onContextMenu={onContextMenu}
      onPointerDown={editing ? undefined : onPointerDown}
      onPointerMove={editing ? undefined : onPointerMove}
      onPointerUp={editing ? undefined : onPointerUp}
      onPointerCancel={editing ? undefined : onPointerCancel}
      onMouseUp={editing ? undefined : onMouseUp}
    >
      <span className="nav-icon">
        <PageGlyph icon={page.settings.icon} />
      </span>
      {editing && onRename ? (
        <InlineNavRename
          value={page.title}
          ariaLabel="페이지 이름"
          onSubmit={onRename}
          onCancel={() => onRename(page.title)}
        />
      ) : (
        <span className="note-name" data-tooltip-label>
          {page.title || "제목 없음"}
        </span>
      )}
    </button>
  );
}
