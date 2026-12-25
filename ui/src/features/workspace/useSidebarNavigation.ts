import type {
  Dispatch,
  MouseEvent as ReactMouseEvent,
  RefObject,
  SetStateAction,
} from "react";
import { useEffect, useRef, useState } from "react";
import { isComposingKey } from "../../ime";
import type { StoredFolders, StoredPage, StoredPages } from "../../page-store";
import type { ContextMenuState } from "../editor/selection-model";
import { createSidebarFolderActions } from "./sidebar-folder-actions";
import type {
  SidebarContextMenuState,
  SidebarFolderDropTarget,
  SidebarFolderPointerDragState,
  SidebarPageDropTarget,
  SidebarPagePointerDragState,
  SidebarRenameState,
} from "./sidebar-model";
import { createSidebarPageActions } from "./sidebar-page-actions";
import { useFolderBrowser } from "./useFolderBrowser";
import { useSidebarFolderDrag } from "./useSidebarFolderDrag";
import { useSidebarPageDrag } from "./useSidebarPageDrag";
import type { PageNavigationOptions } from "./workspace-model";

type SidebarNavigationOptions = {
  accountId: string | null;
  folders: StoredFolders;
  pages: StoredPages;
  currentPageId: string;
  foldersRef: RefObject<StoredFolders>;
  setNotice: Dispatch<SetStateAction<string | null>>;
  pagesRef: RefObject<StoredPages>;
  commitFolders: (nextFolders: StoredFolders) => void;
  updatePage: (
    pageId: string,
    patch: Partial<StoredPage>,
    options?: { preserveUpdatedAt?: boolean },
  ) => StoredPage | null;
  currentPageIdRef: RefObject<string>;
  setTitle: Dispatch<SetStateAction<string>>;
  commitPages: (nextPages: StoredPages) => boolean;
  openPage: (pageId: string, options?: PageNavigationOptions) => void;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState | null>>;
};

export function useSidebarNavigation({
  accountId,
  folders,
  pages,
  currentPageId,
  foldersRef,
  setNotice,
  pagesRef,
  commitFolders,
  updatePage,
  currentPageIdRef,
  setTitle,
  commitPages,
  openPage,
  setContextMenu,
}: SidebarNavigationOptions) {
  const browser = useFolderBrowser({
    accountId,
    folders,
    pages,
    currentPageId,
  });
  const [sidebarContextMenu, setSidebarContextMenu] =
    useState<SidebarContextMenuState | null>(null);
  const [sidebarCreateMenuOpen, setSidebarCreateMenuOpen] = useState(false);
  const [sidebarRename, setSidebarRename] = useState<SidebarRenameState | null>(
    null,
  );
  const [sidebarDraggedPageId, setSidebarDraggedPageId] = useState<
    string | null
  >(null);
  const [sidebarPageDropTarget, setSidebarPageDropTarget] =
    useState<SidebarPageDropTarget | null>(null);
  const [sidebarDraggedFolderId, setSidebarDraggedFolderId] = useState<
    string | null
  >(null);
  const [sidebarFolderDropTarget, setSidebarFolderDropTarget] =
    useState<SidebarFolderDropTarget | null>(null);
  const sidebarDraggedPageIdRef = useRef<string | null>(null);
  const sidebarPageDropTargetRef = useRef<SidebarPageDropTarget | null>(null);
  const sidebarDraggedFolderIdRef = useRef<string | null>(null);
  const sidebarFolderDropTargetRef = useRef<SidebarFolderDropTarget | null>(
    null,
  );
  const sidebarPagePointerDragRef = useRef<SidebarPagePointerDragState | null>(
    null,
  );
  const sidebarFolderPointerDragRef =
    useRef<SidebarFolderPointerDragState | null>(null);
  const sidebarSuppressClickRef = useRef(false);

  useEffect(() => {
    if (!sidebarContextMenu && !sidebarCreateMenuOpen) return;
    const closeSidebarMenus = (event: PointerEvent) => {
      if (
        event.target instanceof Element &&
        event.target.closest(
          ".sidebar-floating-menu, .sidebar-create-wrap, .folder-actions",
        )
      )
        return;
      setSidebarContextMenu(null);
      setSidebarCreateMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (isComposingKey(event)) return;
      if (event.key !== "Escape") return;
      setSidebarContextMenu(null);
      setSidebarCreateMenuOpen(false);
    };
    // Editor block selection can consume pointerdown and suppress mousedown.
    // Observe it in capture without interfering with the editor's first click.
    document.addEventListener("pointerdown", closeSidebarMenus, true);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeSidebarMenus, true);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [sidebarContextMenu, sidebarCreateMenuOpen]);

  const {
    createFolder,
    renameSidebarItem,
    folderContainsFolder,
    moveSidebarFolder,
    removeFolder,
  } = createSidebarFolderActions({
    foldersRef,
    setSidebarCreateMenuOpen,
    setSidebarContextMenu,
    setNotice,
    pagesRef,
    commitFolders,
    setSidebarRename,
    updatePage,
    currentPageIdRef,
    setTitle,
    commitPages,
  });

  const { reorderPage, reorderFolder, movePageToFolder, moveSidebarPage } =
    createSidebarPageActions({
      pagesRef,
      foldersRef,
      commitPages,
      commitFolders,
      setSidebarContextMenu,
      setNotice,
    });

  const {
    beginSidebarPagePointerDrag,
    updateSidebarPagePointerDrag,
    finishSidebarPagePointerDrag,
    finishSidebarPageMouseDrag,
    openSidebarPage,
  } = useSidebarPageDrag({
    sidebarPageDropTargetRef,
    setSidebarPageDropTarget,
    sidebarDraggedFolderIdRef,
    sidebarRename,
    sidebarPagePointerDragRef,
    sidebarDraggedPageIdRef,
    setSidebarDraggedPageId,
    setSidebarContextMenu,
    setSidebarCreateMenuOpen,
    sidebarSuppressClickRef,
    moveSidebarPage,
    openPage,
    sidebarDraggedPageId,
  });

  const {
    beginSidebarFolderPointerDrag,
    updateSidebarFolderPointerDrag,
    finishSidebarFolderPointerDrag,
    finishSidebarFolderMouseDrag,
  } = useSidebarFolderDrag({
    sidebarFolderDropTargetRef,
    setSidebarFolderDropTarget,
    sidebarDraggedPageIdRef,
    sidebarRename,
    sidebarFolderPointerDragRef,
    sidebarDraggedFolderIdRef,
    setSidebarDraggedFolderId,
    pagesRef,
    foldersRef,
    folderContainsFolder,
    setSidebarContextMenu,
    setSidebarCreateMenuOpen,
    sidebarSuppressClickRef,
    moveSidebarFolder,
    sidebarDraggedFolderId,
  });

  const openSidebarContextMenu = (
    event: ReactMouseEvent,
    target:
      | { kind: "page"; pageId: string }
      | { kind: "folder"; folderId: string },
  ) => {
    event.preventDefault();
    event.stopPropagation();
    if (
      event.type === "click" &&
      sidebarContextMenu?.kind === "folder" &&
      target.kind === "folder" &&
      target.folderId === sidebarContextMenu.folderId
    ) {
      setSidebarContextMenu(null);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const anchored =
      event.type === "click" || (!event.clientX && !event.clientY);
    const x = anchored ? rect.right + 4 : event.clientX;
    const y = anchored ? rect.top : event.clientY;
    setSidebarCreateMenuOpen(false);
    setContextMenu(null);
    const trigger =
      anchored && event.currentTarget instanceof HTMLElement
        ? event.currentTarget
        : undefined;
    setSidebarContextMenu({ ...target, x, y, trigger });
  };

  const openFolder = (id: string | null) => {
    setSidebarCreateMenuOpen(false);
    setSidebarContextMenu(null);
    browser.revealFolder(id);
  };

  return {
    ...browser,
    openFolder,
    sidebarContextMenu,
    setSidebarContextMenu,
    sidebarCreateMenuOpen,
    setSidebarCreateMenuOpen,
    sidebarRename,
    setSidebarRename,
    sidebarDraggedPageId,
    sidebarPageDropTarget,
    sidebarDraggedFolderId,
    sidebarFolderDropTarget,
    sidebarSuppressClickRef,
    createFolder: (parentId: string | null) => {
      openFolder(parentId);
      createFolder(parentId);
    },
    renameSidebarItem,
    reorderPage,
    reorderFolder,
    movePageToFolder,
    beginSidebarPagePointerDrag,
    updateSidebarPagePointerDrag,
    finishSidebarPagePointerDrag,
    finishSidebarPageMouseDrag,
    openSidebarPage,
    beginSidebarFolderPointerDrag,
    updateSidebarFolderPointerDrag,
    finishSidebarFolderPointerDrag,
    finishSidebarFolderMouseDrag,
    removeFolder,
    openSidebarContextMenu,
  };
}
