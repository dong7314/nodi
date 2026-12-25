import { Plus } from "lucide-react";
import {
  useLayoutEffect,
  useRef,
  useMemo,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { isComposingKey } from "../../ime";
import type { StoredFolders, StoredPage, StoredPages } from "../../page-store";
import { revealLibraryItem } from "./revealLibraryItem";
import { FolderRow } from "./FolderRow";
import { NavItem } from "./NavigationRow";
import { groupSidebarItems } from "./sidebar-model";
import type { useSidebarNavigation } from "./useSidebarNavigation";

type Sidebar = ReturnType<typeof useSidebarNavigation>;

type Props = {
  pages: StoredPages;
  folders: StoredFolders;
  guestRoot?: StoredPage;
  activePageId: string;
  sidebar: Sidebar;
  onOpenPage: (id: string) => void;
  onCreatePage: (id: string) => void;
};

const libraryRows =
  ".nav-item, [data-sidebar-folder-row-id], .empty-folder-action";

export function FolderList({
  pages,
  folders,
  guestRoot,
  activePageId,
  sidebar,
  onOpenPage,
  onCreatePage,
}: Props) {
  const { sidebarRename, openSidebarContextMenu, renameSidebarItem } = sidebar;
  const children = useMemo(
    () => groupSidebarItems(pages, folders),
    [pages, folders],
  );
  const { activePath, activePathKey } = sidebar;
  const drop = sidebar.sidebarPageDropTarget ?? sidebar.sidebarFolderDropTarget;
  const list = useRef<HTMLDivElement>(null);
  const activeFolder = pages[activePageId]?.folderId;
  useLayoutEffect(() => {
    if (!activeFolder) return;
    const frame = requestAnimationFrame(() => {
      const active = list.current?.querySelector<HTMLElement>(
        ".nav-item[aria-current=page]",
      );
      if (active) revealLibraryItem(active);
    });
    return () => cancelAnimationFrame(frame);
  }, [activePageId, activeFolder, activePathKey]);

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    const row = event.target;
    if (
      !(row instanceof HTMLElement) ||
      !row.matches(libraryRows) ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      isComposingKey(event.nativeEvent) ||
      sidebarRename
    )
      return;
    const id = row.dataset.sidebarFolderRowId;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      if (id && sidebar.openFolders.has(id)) sidebar.toggleFolder(id);
      else
        row
          .closest(".folder-contents")
          ?.parentElement?.querySelector<HTMLElement>(
            ":scope > [data-sidebar-folder-row-id]",
          )
          ?.focus();
    } else if (event.key === "ArrowRight" && id) {
      event.preventDefault();
      if (!sidebar.openFolders.has(id)) {
        sidebar.toggleFolder(id);
        requestAnimationFrame(() => revealLibraryItem(row, true));
      } else
        row.parentElement
          ?.querySelector<HTMLElement>(".folder-contents")
          ?.querySelector<HTMLElement>(libraryRows)
          ?.focus();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const rows = Array.from(
        event.currentTarget.querySelectorAll<HTMLElement>(libraryRows),
      ).filter((entry) => !entry.closest("[inert]"));
      rows[rows.indexOf(row) + (event.key === "ArrowDown" ? 1 : -1)]?.focus();
    }
  }

  function renderItems(folderId: string | null): ReactNode {
    const items = children.get(folderId) ?? [];
    if (!items.length && folderId) {
      return (
        <button
          type="button"
          className="empty-folder-action"
          onClick={() => onCreatePage(folderId)}
        >
          <Plus size={14} /> 페이지 추가
        </button>
      );
    }
    return items.map((item) => {
      const editing =
        sidebarRename?.kind === item.kind && sidebarRename.id === item.id;
      if (item.kind === "page") {
        const { page } = item;
        return (
          <NavItem
            key={page.id}
            page={page}
            active={activePageId === page.id}
            editing={editing}
            draggable
            dragging={sidebar.sidebarDraggedPageId === page.id}
            dropPlacement={
              drop?.kind === "page" && drop.pageId === page.id
                ? drop.placement
                : null
            }
            onClick={() => onOpenPage(page.id)}
            onContextMenu={(event) =>
              openSidebarContextMenu(event, { kind: "page", pageId: page.id })
            }
            onRename={(title) =>
              renameSidebarItem({ kind: "page", id: page.id }, title)
            }
            onPointerDown={(event) =>
              sidebar.beginSidebarPagePointerDrag(event, page.id)
            }
            onPointerMove={sidebar.updateSidebarPagePointerDrag}
            onPointerUp={sidebar.finishSidebarPagePointerDrag}
            onPointerCancel={sidebar.finishSidebarPagePointerDrag}
            onMouseUp={sidebar.finishSidebarPageMouseDrag}
          />
        );
      }

      return (
        <FolderRow
          key={item.id}
          folder={item.folder}
          count={children.get(item.id)?.length ?? 0}
          renderContents={() => renderItems(item.id)}
          containsActive={!!activePageId && activePath.has(item.id)}
          editing={editing}
          sidebar={sidebar}
          onCreatePage={onCreatePage}
        />
      );
    });
  }

  return (
    <div
      ref={list}
      className="sidebar-unfiled-pages"
      data-folder-scope=""
      onKeyDown={navigate}
    >
      {guestRoot && (
        <NavItem
          page={guestRoot}
          active={activePageId === guestRoot.id}
          onClick={() => onOpenPage(guestRoot.id)}
        />
      )}
      {renderItems(null)}
    </div>
  );
}
