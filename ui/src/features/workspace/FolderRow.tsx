import { useId, useRef, type ReactNode } from "react";
import { revealLibraryItem } from "./revealLibraryItem";
import { FolderContents } from "./FolderContents";
import { ChevronRight, Ellipsis, Plus } from "lucide-react";
import { FolderGlyph } from "../../components/ui/folder-glyph";
import { isComposingKey } from "../../ime";
import type { StoredFolder } from "../../page-store";
import { InlineNavRename } from "./NavigationRow";
import type { useSidebarNavigation } from "./useSidebarNavigation";

type Props = {
  folder: StoredFolder;
  count: number;
  renderContents: () => ReactNode;
  containsActive: boolean;
  editing: boolean;
  sidebar: ReturnType<typeof useSidebarNavigation>;
  onCreatePage: (id: string) => void;
};

export function FolderRow({
  folder,
  count,
  renderContents,
  containsActive,
  editing,
  sidebar,
  onCreatePage,
}: Props) {
  const { id, title } = folder;
  const { sidebarSuppressClickRef, openSidebarContextMenu, renameSidebarItem } =
    sidebar;
  const drop = sidebar.sidebarPageDropTarget ?? sidebar.sidebarFolderDropTarget;
  const expanded = sidebar.openFolders.has(id);
  const panelId = useId();
  const header = useRef<HTMLDivElement>(null);
  const menuOpen =
    sidebar.sidebarContextMenu?.kind === "folder" &&
    sidebar.sidebarContextMenu.folderId === id;
  const placement =
    drop?.kind === "folder" && drop.folderId === id ? drop.placement : null;
  const dragKind = sidebar.sidebarDraggedPageId ? "page" : "folder";
  const toggle = () => {
    if (editing) return;
    if (sidebarSuppressClickRef.current) {
      sidebarSuppressClickRef.current = false;
      return;
    }
    sidebar.toggleFolder(id);
    if (!expanded)
      requestAnimationFrame(() => {
        if (header.current) revealLibraryItem(header.current, true);
      });
  };

  return (
    <div
      data-sidebar-folder-id={id}
      data-active-path={containsActive || undefined}
      data-menu-open={menuOpen || undefined}
      className={`sidebar-folder ${placement ? `is-${dragKind}-drop-${placement}` : ""} ${sidebar.sidebarDraggedFolderId === id ? "is-folder-dragging" : ""}`}
    >
      <div
        ref={header}
        role={editing ? undefined : "button"}
        tabIndex={editing ? undefined : 0}
        aria-label={editing ? undefined : title}
        aria-expanded={editing ? undefined : expanded}
        aria-controls={expanded ? panelId : undefined}
        aria-description={
          editing
            ? undefined
            : `${count}개 항목${containsActive ? ", 현재 페이지 포함" : ""}`
        }
        data-tooltip-overflow={editing ? undefined : true}
        data-sidebar-folder-row-id={id}
        className={`sidebar-folder-row ${editing ? "is-editing" : ""}`}
        onClick={toggle}
        onKeyDown={(event) => {
          if (
            editing ||
            isComposingKey(event.nativeEvent) ||
            event.altKey ||
            event.ctrlKey ||
            event.metaKey ||
            event.shiftKey
          )
            return;
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            toggle();
          }
        }}
        onContextMenu={(event) =>
          openSidebarContextMenu(event, { kind: "folder", folderId: id })
        }
        onPointerDown={
          editing
            ? undefined
            : (event) => sidebar.beginSidebarFolderPointerDrag(event, id)
        }
        onPointerMove={
          editing ? undefined : sidebar.updateSidebarFolderPointerDrag
        }
        onPointerUp={
          editing ? undefined : sidebar.finishSidebarFolderPointerDrag
        }
        onPointerCancel={
          editing ? undefined : sidebar.finishSidebarFolderPointerDrag
        }
        onMouseUp={editing ? undefined : sidebar.finishSidebarFolderMouseDrag}
      >
        <FolderGlyph open={expanded} />
        {editing ? (
          <InlineNavRename
            value={title}
            ariaLabel="폴더 이름"
            onCancel={() => sidebar.setSidebarRename(null)}
            onSubmit={(name) => renameSidebarItem({ kind: "folder", id }, name)}
          />
        ) : (
          <>
            <span className="note-name" data-tooltip-label>
              {title}
            </span>
            <ChevronRight
              className="folder-chevron"
              size={14}
              aria-hidden="true"
            />
            <span className="folder-count" aria-hidden="true">
              {count}
            </span>
          </>
        )}
      </div>
      {!editing && (
        <div className="folder-tools">
          <button
            type="button"
            tabIndex={0}
            className="folder-add"
            aria-label="폴더에 페이지 추가"
            aria-description={title}
            data-nodi-tooltip="페이지 추가"
            onClick={() => onCreatePage(id)}
          >
            <Plus size={15} />
          </button>
          <button
            type="button"
            tabIndex={0}
            className="folder-actions"
            aria-label="폴더 작업"
            aria-description={title}
            data-nodi-tooltip="폴더 작업"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={(event) =>
              openSidebarContextMenu(event, { kind: "folder", folderId: id })
            }
          >
            <Ellipsis size={16} />
          </button>
        </div>
      )}
      <FolderContents id={panelId} folderId={id} open={expanded}>
        {renderContents}
      </FolderContents>
    </div>
  );
}
