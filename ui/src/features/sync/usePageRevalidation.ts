import type { PartialBlock } from "@blocknote/core";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { useEffect } from "react";
import type { LocalAuthUser } from "../../account-store";
import {
  ROOT_PAGE_ID,
  type StoredPage,
  type StoredPages,
} from "../../page-store";
import { workspaceApi } from "../../server-api";
import type { NodiEditor } from "../editor/editor-schema";
import type { PageSettings } from "../page-settings/page-settings";
import { getPageEditableSnapshot, sameServerValue } from "./page-patch";
import { storedPageFromServer } from "./server-mappers";

type PageRevalidationOptions = {
  authUser: LocalAuthUser | null;
  publicPageId: string | null;
  currentPageIdRef: RefObject<string>;
  serverWorkspaceReadyRef: RefObject<boolean>;
  serverPagesTimerRef: RefObject<number | null>;
  serverMutationQueueRef: RefObject<Promise<void>>;
  serverPagesSnapshotRef: RefObject<StoredPages>;
  currentPageDraft: (pageId: string) => StoredPage;
  workspaceCacheIsCurrent: () => boolean;
  pagesRef: RefObject<StoredPages>;
  setPages: Dispatch<SetStateAction<StoredPages>>;
  cacheServerPages: (nextPages: StoredPages) => boolean;
  loadingPageRef: RefObject<boolean>;
  setTitle: Dispatch<SetStateAction<string>>;
  setPageSettings: Dispatch<SetStateAction<PageSettings>>;
  setIsArchived: Dispatch<SetStateAction<boolean>>;
  loadEditorPage: (
    pageId: string,
    blocks: PartialBlock[],
    options?: { focusTitle?: boolean; resetView?: boolean },
  ) => void;
  setNotice: Dispatch<SetStateAction<string | null>>;
  currentPageId: string;
  editor: NodiEditor;
};

export function usePageRevalidation({
  authUser,
  publicPageId,
  currentPageIdRef,
  serverWorkspaceReadyRef,
  serverPagesTimerRef,
  serverMutationQueueRef,
  serverPagesSnapshotRef,
  currentPageDraft,
  workspaceCacheIsCurrent,
  pagesRef,
  setPages,
  cacheServerPages,
  loadingPageRef,
  setTitle,
  setPageSettings,
  setIsArchived,
  loadEditorPage,
  setNotice,
  currentPageId,
  editor,
}: PageRevalidationOptions) {
  useEffect(() => {
    if (!authUser || publicPageId) return;
    let active = true;
    let refreshing = false;
    let refreshController: AbortController | null = null;
    const cancelRefresh = () => refreshController?.abort();

    const refreshCurrentPage = async () => {
      const pageId = currentPageIdRef.current;
      if (
        refreshing ||
        document.visibilityState !== "visible" ||
        !serverWorkspaceReadyRef.current ||
        pageId === ROOT_PAGE_ID ||
        serverPagesTimerRef.current
      )
        return;

      refreshing = true;
      try {
        await serverMutationQueueRef.current;
        if (
          !active ||
          document.visibilityState !== "visible" ||
          pageId !== currentPageIdRef.current ||
          serverPagesTimerRef.current
        )
          return;

        const previous = serverPagesSnapshotRef.current[pageId];
        const localPage = currentPageDraft(pageId);
        if (
          previous &&
          localPage &&
          !sameServerValue(
            getPageEditableSnapshot(previous),
            getPageEditableSnapshot(localPage),
          )
        )
          return;

        refreshController = new AbortController();
        const serverPage = await workspaceApi.getPage(
          pageId,
          refreshController.signal,
        );
        if (
          !active ||
          !workspaceCacheIsCurrent() ||
          pageId !== currentPageIdRef.current
        )
          return;
        // Editing can resume while the GET is in flight. Recheck against the
        // latest local state instead of overwriting it with that response.
        const latestSnapshot = serverPagesSnapshotRef.current[pageId];
        const latestLocal = currentPageDraft(pageId);
        if (
          serverPagesTimerRef.current ||
          (latestSnapshot &&
            latestLocal &&
            !sameServerValue(
              getPageEditableSnapshot(latestSnapshot),
              getPageEditableSnapshot(latestLocal),
            ))
        )
          return;
        if (
          latestSnapshot?.revision !== undefined &&
          serverPage.revision <= latestSnapshot.revision
        )
          return;

        const latestPage = storedPageFromServer(serverPage);
        const nextPages = { ...pagesRef.current, [pageId]: latestPage };
        serverPagesSnapshotRef.current = {
          ...serverPagesSnapshotRef.current,
          [pageId]: latestPage,
        };
        pagesRef.current = nextPages;
        setPages(nextPages);
        const cached = cacheServerPages(nextPages);

        loadingPageRef.current = true;
        setTitle(latestPage.title);
        setPageSettings(latestPage.settings);
        setIsArchived(latestPage.archived);
        loadEditorPage(pageId, latestPage.blocks);
        if (cached) setNotice("다른 위치의 최신 변경 내용을 불러왔어요");
      } catch {
        // Background revalidation should not interrupt the editor. Explicit
        // saves still surface their server error through the mutation queue.
      } finally {
        refreshController = null;
        refreshing = false;
      }
    };

    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void refreshCurrentPage();
      else cancelRefresh();
    };
    const initialTimer = window.setTimeout(
      () => void refreshCurrentPage(),
      900,
    );
    window.addEventListener("focus", refreshWhenVisible);
    window.addEventListener("pageshow", refreshWhenVisible);
    window.addEventListener("pagehide", cancelRefresh);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      active = false;
      cancelRefresh();
      window.clearTimeout(initialTimer);
      window.removeEventListener("focus", refreshWhenVisible);
      window.removeEventListener("pageshow", refreshWhenVisible);
      window.removeEventListener("pagehide", cancelRefresh);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [authUser?.id, currentPageId, editor, publicPageId]);
}
