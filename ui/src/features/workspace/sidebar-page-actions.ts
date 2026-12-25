import type { Dispatch, RefObject, SetStateAction } from "react";
import {
  ROOT_PAGE_ID,
  type StoredFolders,
  type StoredPages,
} from "../../page-store";
import {
  assignSidebarItemOrder,
  getPageSidebarParentId,
  getSidebarDropParent,
  getSidebarInsertionIndex,
  getSidebarOrderedItems,
  type SidebarContextMenuState,
  type SidebarPageDropTarget,
} from "./sidebar-model";

type SidebarPageActionsOptions = {
  pagesRef: RefObject<StoredPages>;
  foldersRef: RefObject<StoredFolders>;
  commitPages: (nextPages: StoredPages) => boolean;
  commitFolders: (nextFolders: StoredFolders) => void;
  setSidebarContextMenu: Dispatch<
    SetStateAction<SidebarContextMenuState | null>
  >;
  setNotice: Dispatch<SetStateAction<string | null>>;
};

export function createSidebarPageActions({
  pagesRef,
  foldersRef,
  commitPages,
  commitFolders,
  setSidebarContextMenu,
  setNotice,
}: SidebarPageActionsOptions) {
  const reorderSidebarItem = (
    kind: "page" | "folder",
    id: string,
    direction: -1 | 1,
  ) => {
    const parentId =
      kind === "page"
        ? pagesRef.current[id]
          ? getPageSidebarParentId(pagesRef.current[id], foldersRef.current)
          : null
        : (foldersRef.current[id]?.parentId ?? null);
    const siblings = getSidebarOrderedItems(
      pagesRef.current,
      foldersRef.current,
      parentId,
    );
    const currentIndex = siblings.findIndex(
      (candidate) => candidate.kind === kind && candidate.id === id,
    );
    const targetIndex = currentIndex + direction;
    if (currentIndex < 0 || targetIndex < 0 || targetIndex >= siblings.length)
      return;
    const reorderedItems = [...siblings];
    [reorderedItems[currentIndex], reorderedItems[targetIndex]] = [
      reorderedItems[targetIndex],
      reorderedItems[currentIndex],
    ];
    const nextPages = { ...pagesRef.current };
    const nextFolders = { ...foldersRef.current };
    assignSidebarItemOrder(nextPages, nextFolders, parentId, reorderedItems);
    commitPages(nextPages);
    commitFolders(nextFolders);
    setSidebarContextMenu(null);
  };

  const reorderPage = (pageId: string, direction: -1 | 1) => {
    reorderSidebarItem("page", pageId, direction);
  };

  const reorderFolder = (folderId: string, direction: -1 | 1) => {
    reorderSidebarItem("folder", folderId, direction);
  };

  const movePageToFolder = (pageId: string, folderId: string | null) => {
    const page = pagesRef.current[pageId];
    if (
      !page ||
      pageId === ROOT_PAGE_ID ||
      page.archived ||
      (page.permission ?? "owner") !== "owner" ||
      page.folderId === folderId ||
      (folderId && !foldersRef.current[folderId])
    ) {
      setSidebarContextMenu(null);
      return;
    }
    const sourceParentId = getPageSidebarParentId(page, foldersRef.current);
    const destinationItems = getSidebarOrderedItems(
      pagesRef.current,
      foldersRef.current,
      folderId,
    ).filter((item) => !(item.kind === "page" && item.id === pageId));
    destinationItems.push({
      kind: "page",
      id: page.id,
      order: page.order,
      createdAt: page.createdAt,
      page,
    });
    const nextPages = { ...pagesRef.current };
    const nextFolders = { ...foldersRef.current };
    const sourceItems = getSidebarOrderedItems(
      pagesRef.current,
      foldersRef.current,
      sourceParentId,
    ).filter((item) => !(item.kind === "page" && item.id === pageId));
    assignSidebarItemOrder(nextPages, nextFolders, sourceParentId, sourceItems);
    assignSidebarItemOrder(nextPages, nextFolders, folderId, destinationItems);
    nextPages[pageId] = {
      ...nextPages[pageId],
      updatedAt: new Date().toISOString(),
    };
    commitPages(nextPages);
    commitFolders(nextFolders);
    setSidebarContextMenu(null);
    setNotice(
      folderId
        ? "페이지를 폴더로 이동했어요"
        : "페이지를 폴더 밖으로 이동했어요",
    );
  };

  const moveSidebarPage = (pageId: string, target: SidebarPageDropTarget) => {
    const page = pagesRef.current[pageId];
    if (
      !page ||
      pageId === ROOT_PAGE_ID ||
      page.archived ||
      (page.permission ?? "owner") !== "owner"
    )
      return;
    const targetFolderId = getSidebarDropParent(
      pagesRef.current,
      foldersRef.current,
      target,
    );
    if (targetFolderId === undefined) return;
    const sourceFolderId = getPageSidebarParentId(page, foldersRef.current);
    const destinationItems = getSidebarOrderedItems(
      pagesRef.current,
      foldersRef.current,
      targetFolderId,
    ).filter((item) => !(item.kind === "page" && item.id === pageId));
    const insertionIndex = getSidebarInsertionIndex(destinationItems, target);
    if (insertionIndex < 0) return;
    destinationItems.splice(insertionIndex, 0, {
      kind: "page",
      id: page.id,
      order: page.order,
      createdAt: page.createdAt,
      page,
    });

    const nextPages = { ...pagesRef.current };
    const nextFolders = { ...foldersRef.current };
    if (sourceFolderId !== targetFolderId) {
      const sourceItems = getSidebarOrderedItems(
        pagesRef.current,
        foldersRef.current,
        sourceFolderId,
      ).filter((item) => !(item.kind === "page" && item.id === pageId));
      assignSidebarItemOrder(
        nextPages,
        nextFolders,
        sourceFolderId,
        sourceItems,
      );
    }
    assignSidebarItemOrder(
      nextPages,
      nextFolders,
      targetFolderId,
      destinationItems,
    );
    nextPages[pageId] = {
      ...nextPages[pageId],
      updatedAt: new Date().toISOString(),
    };
    commitPages(nextPages);
    commitFolders(nextFolders);
    const destinationLabel = targetFolderId
      ? `“${foldersRef.current[targetFolderId]?.title ?? "폴더"}”`
      : "개인 페이지";
    setNotice(`${destinationLabel}에서 페이지 위치를 변경했어요`);
  };

  return {
    reorderPage,
    reorderFolder,
    movePageToFolder,
    moveSidebarPage,
  };
}
