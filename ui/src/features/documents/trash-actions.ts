import type { Dispatch, RefObject, SetStateAction } from "react";
import type { LocalAuthUser } from "../../account-store";
import type { StoredBlockComments } from "../../comment-store";
import {
  persistStoredPages,
  ROOT_PAGE_ID,
  type StoredFolders,
  type StoredPage,
  type StoredPages,
} from "../../page-store";
import { workspaceApi } from "../../server-api";
import type { StoredPageShares } from "../../sharing-store";
import type { NodiEditor } from "../editor/editor-schema";
import type { PageSettings } from "../page-settings/page-settings";
import { defaultPageSettings } from "../page-settings/page-settings";
import { storedPageFromServer } from "../sync/server-mappers";
import type { SidebarContextMenuState } from "../workspace/sidebar-model";
import type { LocalSaveState } from "../workspace/workspace-model";
import type { PageNavigationOptions } from "../workspace/workspace-model";
import { PAGE_TRASH_STORAGE_KEY } from "./page-bootstrap";

type TrashActionsOptions = {
  pagesRef: RefObject<StoredPages>;
  authUser: LocalAuthUser | null;
  trashBusyPageId: string | null;
  setTrashBusyPageId: Dispatch<SetStateAction<string | null>>;
  setLocalSaveState: Dispatch<SetStateAction<LocalSaveState>>;
  serverMutationQueueRef: RefObject<Promise<void>>;
  foldersRef: RefObject<StoredFolders>;
  serverPagesSnapshotRef: RefObject<StoredPages>;
  setPages: Dispatch<SetStateAction<StoredPages>>;
  setNotice: Dispatch<SetStateAction<string | null>>;
  setPendingPermanentPageDeletion: Dispatch<SetStateAction<string | null>>;
  commitPageShares: (
    updater: (current: StoredPageShares) => StoredPageShares,
  ) => void;
  commitBlockComments: (
    updater: (current: StoredBlockComments) => StoredBlockComments,
  ) => void;
  title: string;
  pageSettings: PageSettings;
  editor: NodiEditor;
  setTitle: Dispatch<SetStateAction<string>>;
  setPageSettings: Dispatch<SetStateAction<PageSettings>>;
  setIsArchived: Dispatch<SetStateAction<boolean>>;
  setActiveCommentBlockId: Dispatch<SetStateAction<string | null>>;
  setPendingPageDeletion: Dispatch<SetStateAction<string | null>>;
  currentPageIdRef: RefObject<string>;
  commitPages: (nextPages: StoredPages) => boolean;
  drawerPageId: string | null;
  setDrawerPageId: Dispatch<SetStateAction<string | null>>;
  setSidebarContextMenu: Dispatch<
    SetStateAction<SidebarContextMenuState | null>
  >;
  openPage: (pageId: string, options?: PageNavigationOptions) => void;
};

export function createTrashActions({
  pagesRef,
  authUser,
  trashBusyPageId,
  setTrashBusyPageId,
  setLocalSaveState,
  serverMutationQueueRef,
  foldersRef,
  serverPagesSnapshotRef,
  setPages,
  setNotice,
  setPendingPermanentPageDeletion,
  commitPageShares,
  commitBlockComments,
  title,
  pageSettings,
  editor,
  setTitle,
  setPageSettings,
  setIsArchived,
  setActiveCommentBlockId,
  setPendingPageDeletion,
  currentPageIdRef,
  commitPages,
  drawerPageId,
  setDrawerPageId,
  setSidebarContextMenu,
  openPage,
}: TrashActionsOptions) {
  const restoreTrashPage = async (pageId: string) => {
    const page = pagesRef.current[pageId];
    if (
      !authUser ||
      !page?.archived ||
      (page.permission ?? "owner") !== "owner" ||
      trashBusyPageId
    )
      return;
    setTrashBusyPageId(pageId);
    setLocalSaveState("saving");
    try {
      await serverMutationQueueRef.current;
      const parentIsAvailable =
        !page.parentId ||
        (pagesRef.current[page.parentId] &&
          !pagesRef.current[page.parentId].archived);
      const folderIsAvailable =
        !page.folderId || Boolean(foldersRef.current[page.folderId]);
      const patch: Partial<
        Pick<StoredPage, "parentId" | "folderId" | "archived" | "revision">
      > = {
        archived: false,
        revision:
          serverPagesSnapshotRef.current[pageId]?.revision ?? page.revision,
      };
      if (!parentIsAvailable) patch.parentId = null;
      if (!folderIsAvailable) patch.folderId = null;
      const savedPage = storedPageFromServer(
        await workspaceApi.updatePage(pageId, patch),
      );
      const nextPages = { ...pagesRef.current, [pageId]: savedPage };
      serverPagesSnapshotRef.current = {
        ...serverPagesSnapshotRef.current,
        [pageId]: savedPage,
      };
      pagesRef.current = nextPages;
      persistStoredPages(nextPages);
      setPages(nextPages);
      setLocalSaveState("saved");
      setNotice(`“${savedPage.title || "제목 없음"}” 페이지를 복원했어요`);
    } catch (error) {
      setLocalSaveState("error");
      setNotice(
        error instanceof Error ? error.message : "페이지를 복원하지 못했어요",
      );
    } finally {
      setTrashBusyPageId(null);
    }
  };

  const permanentlyDeleteTrashPages = async (target: string | "all") => {
    if (!authUser || trashBusyPageId) return;
    const pageIds =
      target === "all"
        ? Object.values(pagesRef.current)
            .filter(
              (page) =>
                page.archived && (page.permission ?? "owner") === "owner",
            )
            .map((page) => page.id)
        : [target];
    if (pageIds.length === 0) {
      setPendingPermanentPageDeletion(null);
      return;
    }

    setPendingPermanentPageDeletion(null);
    setTrashBusyPageId(target);
    setLocalSaveState("saving");
    try {
      await serverMutationQueueRef.current;
      for (const pageId of pageIds)
        await workspaceApi.archivePage(pageId, true);
      const deletedPageIds = new Set(pageIds);
      const nextPages = Object.fromEntries(
        Object.entries(pagesRef.current).filter(
          ([pageId]) => !deletedPageIds.has(pageId),
        ),
      ) as StoredPages;
      const nextSnapshot = Object.fromEntries(
        Object.entries(serverPagesSnapshotRef.current).filter(
          ([pageId]) => !deletedPageIds.has(pageId),
        ),
      ) as StoredPages;
      serverPagesSnapshotRef.current = nextSnapshot;
      pagesRef.current = nextPages;
      persistStoredPages(nextPages);
      setPages(nextPages);
      commitPageShares(
        (current) =>
          Object.fromEntries(
            Object.entries(current).filter(
              ([pageId]) => !deletedPageIds.has(pageId),
            ),
          ) as StoredPageShares,
      );
      commitBlockComments((current) =>
        Object.fromEntries(
          Object.entries(current).filter(
            ([, thread]) => !deletedPageIds.has(thread.pageId),
          ),
        ),
      );
      setLocalSaveState("saved");
      setNotice(
        pageIds.length > 1
          ? `${pageIds.length}개 페이지를 영구 삭제했어요`
          : "페이지를 영구 삭제했어요",
      );
    } catch (error) {
      setLocalSaveState("error");
      setNotice(
        error instanceof Error
          ? error.message
          : "페이지를 영구 삭제하지 못했어요",
      );
    } finally {
      setTrashBusyPageId(null);
    }
  };

  const deletePage = (pageId: string) => {
    const page = pagesRef.current[pageId];
    if (!page) return;

    if (pageId === ROOT_PAGE_ID) {
      window.localStorage.setItem(
        PAGE_TRASH_STORAGE_KEY,
        JSON.stringify({
          id: pageId,
          title,
          pageSettings,
          blocks: editor.document,
          deletedAt: new Date().toISOString(),
        }),
      );
      editor.replaceBlocks(editor.document, [
        { type: "paragraph", content: "" },
      ]);
      setTitle("제목 없음");
      setPageSettings(defaultPageSettings);
      setIsArchived(false);
      commitBlockComments((current) =>
        Object.fromEntries(
          Object.entries(current).filter(
            ([, thread]) => thread.pageId !== pageId,
          ),
        ),
      );
      setActiveCommentBlockId(null);
      setPendingPageDeletion(null);
      setNotice("홈 메모를 초기화했어요");
      return;
    }

    const pageIdsToDelete = new Set<string>([pageId]);
    let foundDescendant = true;
    while (foundDescendant) {
      foundDescendant = false;
      Object.values(pagesRef.current).forEach((candidate) => {
        if (
          candidate.parentId &&
          pageIdsToDelete.has(candidate.parentId) &&
          !pageIdsToDelete.has(candidate.id)
        ) {
          pageIdsToDelete.add(candidate.id);
          foundDescendant = true;
        }
      });
    }
    const deletedPages = [...pageIdsToDelete]
      .map((id) => pagesRef.current[id])
      .filter(Boolean);
    window.localStorage.setItem(
      PAGE_TRASH_STORAGE_KEY,
      JSON.stringify({
        pages: deletedPages,
        deletedAt: new Date().toISOString(),
      }),
    );

    const deletedAt = new Date().toISOString();
    const nextPages: StoredPages = {};
    Object.values(pagesRef.current).forEach((candidate) => {
      if (pageIdsToDelete.has(candidate.id)) {
        nextPages[candidate.id] = {
          ...candidate,
          archived: true,
          favoritedAt: null,
          updatedAt: deletedAt,
        };
        return;
      }
      const blocks = candidate.blocks.filter((block) => {
        const childBlock = block as unknown as {
          type?: string;
          props?: { pageId?: string };
        };
        return !(
          childBlock.type === "childPage" &&
          childBlock.props?.pageId &&
          pageIdsToDelete.has(childBlock.props.pageId)
        );
      });
      nextPages[candidate.id] = { ...candidate, blocks };
    });

    const liveChildBlocks = editor.document.filter((block) => {
      const childBlock = block as unknown as {
        type?: string;
        props?: { pageId?: string };
      };
      return (
        childBlock.type === "childPage" &&
        !!childBlock.props?.pageId &&
        pageIdsToDelete.has(childBlock.props.pageId)
      );
    });
    if (
      liveChildBlocks.length > 0 &&
      !pageIdsToDelete.has(currentPageIdRef.current)
    ) {
      editor.removeBlocks(liveChildBlocks.map((block) => block.id));
    }

    const currentPageWasDeleted = pageIdsToDelete.has(currentPageIdRef.current);
    const fallbackPageId =
      page.parentId &&
      nextPages[page.parentId] &&
      !nextPages[page.parentId].archived
        ? page.parentId
        : ROOT_PAGE_ID;
    commitPages(nextPages);
    commitPageShares((current) => {
      const nextPageShares = { ...current };
      pageIdsToDelete.forEach(
        (deletedPageId) => delete nextPageShares[deletedPageId],
      );
      return nextPageShares;
    });
    commitBlockComments((current) =>
      Object.fromEntries(
        Object.entries(current).filter(
          ([, thread]) => !pageIdsToDelete.has(thread.pageId),
        ),
      ),
    );
    if (drawerPageId && pageIdsToDelete.has(drawerPageId))
      setDrawerPageId(null);
    if (currentPageWasDeleted) setActiveCommentBlockId(null);
    setPendingPageDeletion(null);
    setSidebarContextMenu(null);
    // `commitPages` has already archived the current page. Saving the still
    // mounted editor once more while navigating would write the stale
    // `isArchived === false` view state back and make the deleted page reappear
    // in the sidebar.
    if (currentPageWasDeleted)
      openPage(fallbackPageId, {
        skipCurrentPageSave: true,
        historyMode: "replace",
      });
    setNotice(
      pageIdsToDelete.size > 1
        ? `${pageIdsToDelete.size}개 페이지를 휴지통으로 옮겼어요`
        : "페이지를 휴지통으로 옮겼어요",
    );
  };

  return {
    restoreTrashPage,
    permanentlyDeleteTrashPages,
    deletePage,
  };
}
