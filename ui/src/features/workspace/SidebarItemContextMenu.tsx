import { FolderGlyph } from "../../components/ui/folder-glyph";
import { PageGlyph } from "../../components/ui/page-glyph";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  ChevronRight,
  Folder,
  FolderOpen,
  FolderPlus,
  LayoutGrid,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { isComposingKey } from "../../ime";
import {
  MAX_FOLDER_DEPTH,
  type StoredFolders,
  type StoredPages,
} from "../../page-store";
import {
  getFolderDepth,
  getFolderDestinations,
  getPageSidebarParentId,
  getSidebarOrderedItems,
  type SidebarContextMenuState,
  type SidebarRenameState,
} from "./sidebar-model";
import { SidebarScrollOverlay } from "./SidebarScrollOverlay";

type MenuSnapshot = {
  menu: SidebarContextMenuState;
  pages: StoredPages;
  folders: StoredFolders;
  expanded: boolean;
};

type MenuActions = {
  onClose: () => void;
  onOpenPage: (pageId: string) => void;
  onPreviewPage: (pageId: string) => void;
  onRename: (rename: SidebarRenameState) => void;
  onReorderPage: (pageId: string, direction: -1 | 1) => void;
  onReorderFolder: (folderId: string, direction: -1 | 1) => void;
  onMovePage: (pageId: string, folderId: string | null) => void;
  onToggleFolder: (folderId: string) => void;
  onCreatePage: (folderId: string) => void;
  onCreateFolder: (parentId: string) => void;
  onDeleteFolder: (folderId: string) => void;
  onDeletePage: (pageId: string) => void;
};

export function SidebarItemContextMenu({
  menu,
  pages,
  folders,
  expanded,
  ...actions
}: MenuActions &
  Omit<MenuSnapshot, "menu"> & { menu: SidebarContextMenuState | null }) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [last, setLast] = useState<MenuSnapshot | null>(null);

  // Closing an action can change or delete its folder in the same render.
  // Keep only the last visible content until its own exit animation finishes.
  useLayoutEffect(() => {
    if (menu) {
      setLast({ menu, pages, folders, expanded });
      return;
    }
    const animations = menuRef.current?.getAnimations();
    if (!animations?.length) {
      setLast(null);
      return;
    }
    let cancelled = false;
    void Promise.allSettled(animations.map((a) => a.finished)).then(() => {
      if (!cancelled) setLast(null);
    });
    return () => {
      cancelled = true;
    };
  }, [menu, pages, folders, expanded]);

  const snapshot = menu ? { menu, pages, folders, expanded } : last;
  if (!snapshot) return null;
  const target = snapshot.menu;
  return (
    <MenuContent
      key={target.kind === "page" ? target.pageId : target.folderId}
      {...snapshot}
      {...actions}
      menuRef={menuRef}
      open={!!menu}
    />
  );
}

function MenuContent({
  menu,
  pages,
  folders,
  expanded,
  menuRef,
  open,
  onClose,
  onOpenPage,
  onPreviewPage,
  onRename,
  onReorderPage,
  onReorderFolder,
  onMovePage,
  onToggleFolder,
  onCreatePage,
  onCreateFolder,
  onDeleteFolder,
  onDeletePage,
}: MenuSnapshot &
  MenuActions & {
    menuRef: React.RefObject<HTMLDivElement | null>;
    open: boolean;
  }) {
  const page = menu.kind === "page" ? pages[menu.pageId] : undefined;
  const folder = menu.kind === "folder" ? folders[menu.folderId] : undefined;
  const folderTargetsScrollRef = useRef<HTMLDivElement>(null);
  const orderedFolderEntries = useMemo(
    () => (menu.kind === "page" ? getFolderDestinations(folders) : []),
    [menu.kind, folders],
  );
  const [menuPosition, setMenuPosition] = useState({
    left: menu.x,
    top: menu.y,
  });

  useLayoutEffect(() => {
    const constrainToViewport = () => {
      const menuElement = menuRef.current;
      if (!menuElement) return;
      const viewportMargin = 10;
      const maxLeft = Math.max(
        viewportMargin,
        window.innerWidth - menuElement.offsetWidth - viewportMargin,
      );
      const maxTop = Math.max(
        viewportMargin,
        window.innerHeight - menuElement.offsetHeight - viewportMargin,
      );
      const left = Math.round(
        Math.min(Math.max(menu.x, viewportMargin), maxLeft),
      );
      const top = Math.round(
        Math.min(Math.max(menu.y, viewportMargin), maxTop),
      );
      setMenuPosition((current) =>
        current.left === left && current.top === top ? current : { left, top },
      );
    };

    constrainToViewport();
    window.addEventListener("resize", constrainToViewport);
    return () => window.removeEventListener("resize", constrainToViewport);
  }, [menu.kind, menu.x, menu.y, orderedFolderEntries.length]);

  useLayoutEffect(() => {
    if (menu.trigger) {
      menuRef.current
        ?.querySelector<HTMLButtonElement>("button:enabled")
        ?.focus({ preventScroll: true });
    }
  }, [menu]);

  const navigate = (event: KeyboardEvent<HTMLDivElement>) => {
    if (isComposingKey(event.nativeEvent)) return;
    if (event.key === "Escape" || event.key === "Tab") {
      event.stopPropagation();
      if (event.key === "Escape") event.preventDefault();
      menu.trigger?.focus({ preventScroll: true });
      onClose();
      return;
    }
    if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>("button:enabled"),
    );
    const index = items.indexOf(event.target as HTMLButtonElement);
    const offset = event.key === "ArrowUp" ? -1 : 1;
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? items.length - 1
          : (index + offset + items.length) % items.length;
    items[next]?.focus();
  };

  const menuProps = {
    ref: menuRef,
    className: "sidebar-item-context sidebar-floating-menu",
    "data-state": open ? "open" : "closed",
    inert: !open,
    role: "menu",
    onKeyDown: navigate,
    style: {
      ...menuPosition,
      transformOrigin: `${menu.x - menuPosition.left}px ${menu.y - menuPosition.top}px`,
    },
    onMouseDown: (event: React.MouseEvent) => event.stopPropagation(),
    onContextMenu: (event: React.MouseEvent) => event.preventDefault(),
  };

  if (menu.kind === "page" && page) {
    const siblings = getSidebarOrderedItems(
      pages,
      folders,
      getPageSidebarParentId(page, folders),
    );
    const pageIndex = siblings.findIndex(
      (candidate) => candidate.kind === "page" && candidate.id === page.id,
    );
    return (
      <div {...menuProps} aria-label={`${page.title} 페이지 메뉴`}>
        <div className="sidebar-context-heading">
          <PageGlyph icon={page.settings.icon} size={16} />
          <strong>{page.title || "제목 없음"}</strong>
        </div>
        <button
          type="button"
          role="menuitem"
          onClick={() => onOpenPage(page.id)}
        >
          <ArrowUpRight size={15} /> 전체 페이지로 열기
        </button>
        <button
          type="button"
          role="menuitem"
          onClick={() => onPreviewPage(page.id)}
        >
          <ChevronRight size={15} /> 옆에서 열기
        </button>
        <button
          type="button"
          role="menuitem"
          onClick={() => onRename({ kind: "page", id: page.id })}
        >
          <Pencil size={15} /> 이름 바꾸기
        </button>
        <div className="sidebar-context-divider" />
        <span className="sidebar-context-label">순서</span>
        <div className="sidebar-context-row">
          <button
            type="button"
            role="menuitem"
            disabled={pageIndex <= 0}
            onClick={() => onReorderPage(page.id, -1)}
          >
            <ArrowUp size={14} /> 위로
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={pageIndex < 0 || pageIndex >= siblings.length - 1}
            onClick={() => onReorderPage(page.id, 1)}
          >
            <ArrowDown size={14} /> 아래로
          </button>
        </div>
        <div className="sidebar-context-divider" />
        <span className="sidebar-context-label">폴더로 이동</span>
        <div className="sidebar-scroll-shell sidebar-folder-targets-shell">
          <div
            ref={folderTargetsScrollRef}
            className="sidebar-folder-targets sidebar-native-scroll"
          >
            <button
              type="button"
              className={page.folderId === null ? "is-selected" : ""}
              role="menuitem"
              onClick={() => onMovePage(page.id, null)}
            >
              <LayoutGrid size={14} /> 폴더 없음
              {page.folderId === null && <span>✓</span>}
            </button>
            {orderedFolderEntries.map((targetFolder) => (
              <button
                type="button"
                key={targetFolder.id}
                role="menuitem"
                className={
                  page.folderId === targetFolder.id ? "is-selected" : ""
                }
                onClick={() => onMovePage(page.id, targetFolder.id)}
                aria-label={targetFolder.path}
                data-tooltip-overflow
              >
                <FolderGlyph size={16} />{" "}
                <span className="move-location" data-tooltip-label>
                  {targetFolder.path}
                </span>
                {page.folderId === targetFolder.id && <span>✓</span>}
              </button>
            ))}
          </div>
          <SidebarScrollOverlay targetRef={folderTargetsScrollRef} compact />
        </div>
        <div className="sidebar-context-divider" />
        <button
          type="button"
          role="menuitem"
          className="sidebar-context-danger"
          onClick={() => onDeletePage(page.id)}
        >
          <Trash2 size={15} /> 페이지 삭제
        </button>
      </div>
    );
  }

  if (menu.kind === "folder" && folder) {
    const siblings = getSidebarOrderedItems(pages, folders, folder.parentId);
    const folderIndex = siblings.findIndex(
      (candidate) => candidate.kind === "folder" && candidate.id === folder.id,
    );
    const folderDepth = getFolderDepth(folders, folder.id);
    const reachedFolderDepthLimit = folderDepth >= MAX_FOLDER_DEPTH;
    return (
      <div {...menuProps} aria-label={`${folder.title} 폴더 메뉴`}>
        <div className="sidebar-context-heading">
          <FolderGlyph size={16} open={expanded} />
          <strong>{folder.title}</strong>
        </div>
        <button
          type="button"
          role="menuitem"
          onClick={() => onCreatePage(folder.id)}
        >
          <Plus size={15} /> 이 폴더에 페이지 추가
        </button>
        <button
          type="button"
          role="menuitem"
          disabled={reachedFolderDepthLimit}
          title={
            reachedFolderDepthLimit
              ? `폴더는 최대 ${MAX_FOLDER_DEPTH}단계까지 만들 수 있어요`
              : undefined
          }
          onClick={() => onCreateFolder(folder.id)}
        >
          <FolderPlus size={15} />
          하위 폴더 추가
          {reachedFolderDepthLimit && (
            <small className="sidebar-depth-limit">
              최대 {MAX_FOLDER_DEPTH}단계
            </small>
          )}
        </button>
        <button
          type="button"
          role="menuitem"
          onClick={() => onRename({ kind: "folder", id: folder.id })}
        >
          <Pencil size={15} /> 이름 바꾸기
        </button>
        <button
          type="button"
          role="menuitem"
          onClick={() => onToggleFolder(folder.id)}
        >
          {expanded ? <Folder size={15} /> : <FolderOpen size={15} />}{" "}
          {expanded ? "폴더 접기" : "폴더 펼치기"}
        </button>
        <div className="sidebar-context-divider" />
        <span className="sidebar-context-label">순서</span>
        <div className="sidebar-context-row">
          <button
            type="button"
            role="menuitem"
            disabled={folderIndex <= 0}
            onClick={() => onReorderFolder(folder.id, -1)}
          >
            <ArrowUp size={14} /> 위로
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={folderIndex < 0 || folderIndex >= siblings.length - 1}
            onClick={() => onReorderFolder(folder.id, 1)}
          >
            <ArrowDown size={14} /> 아래로
          </button>
        </div>
        <div className="sidebar-context-divider" />
        <button
          type="button"
          role="menuitem"
          className="sidebar-context-danger"
          onClick={() => onDeleteFolder(folder.id)}
        >
          <Trash2 size={15} /> 폴더 삭제
        </button>
      </div>
    );
  }

  return null;
}
