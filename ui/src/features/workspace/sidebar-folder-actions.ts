import type { Dispatch, RefObject, SetStateAction } from "react";
import {
  MAX_FOLDER_DEPTH,
  type StoredFolder,
  type StoredFolders,
  type StoredPage,
  type StoredPages,
} from "../../page-store";
import { makeId } from "../../types";
import {
  assignSidebarItemOrder,
  canPlaceFolderAtParent,
  getFolderDepth,
  getFolderPath,
  getNextSidebarOrder,
  getSidebarDropParent,
  getSidebarInsertionIndex,
  getSidebarOrderedItems,
  type SidebarContextMenuState,
  type SidebarFolderDropTarget,
  type SidebarRenameState,
} from "./sidebar-model";

type SidebarFolderActionsOptions = {
  foldersRef: RefObject<StoredFolders>;
  setSidebarCreateMenuOpen: Dispatch<SetStateAction<boolean>>;
  setSidebarContextMenu: Dispatch<
    SetStateAction<SidebarContextMenuState | null>
  >;
  setNotice: Dispatch<SetStateAction<string | null>>;
  pagesRef: RefObject<StoredPages>;
  commitFolders: (nextFolders: StoredFolders) => void;
  setSidebarRename: Dispatch<SetStateAction<SidebarRenameState | null>>;
  updatePage: (
    pageId: string,
    patch: Partial<StoredPage>,
    options?: { preserveUpdatedAt?: boolean },
  ) => StoredPage | null;
  currentPageIdRef: RefObject<string>;
  setTitle: Dispatch<SetStateAction<string>>;
  commitPages: (nextPages: StoredPages) => boolean;
};

export function createSidebarFolderActions({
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
}: SidebarFolderActionsOptions) {
  const createFolder = (parentId: string | null = null) => {
    const folderId = makeId("folder");
    const safeParentId =
      parentId && foldersRef.current[parentId] ? parentId : null;
    if (
      safeParentId &&
      getFolderDepth(foldersRef.current, safeParentId) >= MAX_FOLDER_DEPTH
    ) {
      setSidebarCreateMenuOpen(false);
      setSidebarContextMenu(null);
      setNotice(`폴더는 최대 ${MAX_FOLDER_DEPTH}단계까지만 만들 수 있어요`);
      return;
    }
    const nextOrder = getNextSidebarOrder(
      pagesRef.current,
      foldersRef.current,
      safeParentId,
    );
    const folder: StoredFolder = {
      id: folderId,
      parentId: safeParentId,
      title: "새 폴더",
      order: nextOrder,
      collapsed: false,
      createdAt: new Date().toISOString(),
    };
    commitFolders({ ...foldersRef.current, [folderId]: folder });
    setSidebarCreateMenuOpen(false);
    setSidebarContextMenu(null);
    setSidebarRename({ kind: "folder", id: folderId });
  };

  const renameSidebarItem = (rename: SidebarRenameState, nextTitle: string) => {
    const normalizedTitle =
      nextTitle.trim() || (rename.kind === "page" ? "제목 없음" : "새 폴더");
    if (rename.kind === "page") {
      updatePage(rename.id, { title: normalizedTitle });
      if (rename.id === currentPageIdRef.current) setTitle(normalizedTitle);
    } else {
      const folder = foldersRef.current[rename.id];
      if (folder)
        commitFolders({
          ...foldersRef.current,
          [rename.id]: { ...folder, title: normalizedTitle },
        });
    }
    setSidebarRename(null);
  };

  const folderContainsFolder = (
    ancestorFolderId: string,
    candidateFolderId: string | null,
  ) =>
    getFolderPath(foldersRef.current, candidateFolderId).has(ancestorFolderId);

  const moveSidebarFolder = (
    folderId: string,
    target: SidebarFolderDropTarget,
  ) => {
    const draggedFolder = foldersRef.current[folderId];
    if (!draggedFolder) return;

    const destinationParentId = getSidebarDropParent(
      pagesRef.current,
      foldersRef.current,
      target,
    );
    if (destinationParentId === undefined) return;
    if (folderContainsFolder(folderId, destinationParentId)) return;
    if (
      draggedFolder.parentId !== destinationParentId &&
      !canPlaceFolderAtParent(foldersRef.current, folderId, destinationParentId)
    ) {
      setNotice(`폴더는 최대 ${MAX_FOLDER_DEPTH}단계까지만 이동할 수 있어요`);
      return;
    }

    const sourceParentId = draggedFolder.parentId;
    const destinationItems = getSidebarOrderedItems(
      pagesRef.current,
      foldersRef.current,
      destinationParentId,
    ).filter((item) => !(item.kind === "folder" && item.id === folderId));
    const insertionIndex = getSidebarInsertionIndex(destinationItems, target);
    if (insertionIndex < 0) return;
    destinationItems.splice(insertionIndex, 0, {
      kind: "folder",
      id: draggedFolder.id,
      order: draggedFolder.order,
      createdAt: draggedFolder.createdAt,
      folder: draggedFolder,
    });

    const nextPages = { ...pagesRef.current };
    const nextFolders = { ...foldersRef.current };
    if (sourceParentId !== destinationParentId) {
      const sourceItems = getSidebarOrderedItems(
        pagesRef.current,
        foldersRef.current,
        sourceParentId,
      ).filter((item) => !(item.kind === "folder" && item.id === folderId));
      assignSidebarItemOrder(
        nextPages,
        nextFolders,
        sourceParentId,
        sourceItems,
      );
    }
    assignSidebarItemOrder(
      nextPages,
      nextFolders,
      destinationParentId,
      destinationItems,
    );
    commitPages(nextPages);
    commitFolders(nextFolders);
    const destinationLabel = destinationParentId
      ? `“${foldersRef.current[destinationParentId]?.title ?? "폴더"}” 안으로`
      : "개인 페이지로";
    setNotice(`“${draggedFolder.title}” 폴더를 ${destinationLabel} 이동했어요`);
  };

  const removeFolder = (folderId: string) => {
    const folder = foldersRef.current[folderId];
    if (!folder) return;
    const nextPages = { ...pagesRef.current };
    const nextFolders = { ...foldersRef.current };
    const parentItems = getSidebarOrderedItems(
      pagesRef.current,
      foldersRef.current,
      folder.parentId,
    ).filter((item) => !(item.kind === "folder" && item.id === folderId));
    const promotedItems = getSidebarOrderedItems(
      pagesRef.current,
      foldersRef.current,
      folderId,
    );
    delete nextFolders[folderId];
    assignSidebarItemOrder(nextPages, nextFolders, folder.parentId, [
      ...parentItems,
      ...promotedItems,
    ]);
    promotedItems.forEach((item) => {
      if (item.kind === "page" && nextPages[item.id]) {
        nextPages[item.id] = {
          ...nextPages[item.id],
          updatedAt: new Date().toISOString(),
        };
      }
    });
    commitPages(nextPages);
    commitFolders(nextFolders);
    setSidebarContextMenu(null);
    setNotice(
      `“${folder.title}” 폴더를 삭제하고 내부 항목은 상위 위치로 이동했어요`,
    );
  };

  return {
    createFolder,
    renameSidebarItem,
    folderContainsFolder,
    moveSidebarFolder,
    removeFolder,
  };
}
