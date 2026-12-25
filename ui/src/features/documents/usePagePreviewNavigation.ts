import type { Dispatch, RefObject, SetStateAction } from "react";
import { useEffect } from "react";
import type { LocalAuthUser } from "../../account-store";
import { OPEN_PAGE_EVENT, type StoredPages } from "../../page-store";
import { workspaceApi } from "../../server-api";
import { storedPageFromServer } from "../sync/server-mappers";

type PagePreviewNavigationOptions = {
  pagesRef: RefObject<StoredPages>;
  openPagePreview: (pageId: string) => void;
  authUser: LocalAuthUser | null;
  publicPageId: string | null;
  workspaceCacheIsCurrent: () => boolean;
  serverPagesSnapshotRef: RefObject<StoredPages>;
  setPages: Dispatch<SetStateAction<StoredPages>>;
  cacheServerPages: (nextPages: StoredPages) => boolean;
  refreshInbox: (options?: {
    force?: boolean;
    reportError?: boolean;
  }) => Promise<void>;
  setNotice: Dispatch<SetStateAction<string | null>>;
  currentPageId: string;
};

export function usePagePreviewNavigation({
  pagesRef,
  openPagePreview,
  authUser,
  publicPageId,
  workspaceCacheIsCurrent,
  serverPagesSnapshotRef,
  setPages,
  cacheServerPages,
  refreshInbox,
  setNotice,
  currentPageId,
}: PagePreviewNavigationOptions) {
  useEffect(() => {
    let disposed = false;
    const controller = new AbortController();
    let requestVersion = 0;
    const handlePreviewPage = (event: Event) => {
      const pageId = (event as CustomEvent<{ pageId?: string }>).detail?.pageId;
      if (!pageId) return;
      const version = ++requestVersion;
      if (pagesRef.current[pageId]) {
        openPagePreview(pageId);
        return;
      }
      if (!authUser || publicPageId) return;
      void (async () => {
        try {
          const serverPage = storedPageFromServer(
            await workspaceApi.getPage(pageId, controller.signal),
          );
          if (
            disposed ||
            version !== requestVersion ||
            !workspaceCacheIsCurrent()
          )
            return;
          if (!pagesRef.current[pageId]) {
            serverPagesSnapshotRef.current = {
              ...serverPagesSnapshotRef.current,
              [pageId]: serverPage,
            };
            const next = { ...pagesRef.current, [pageId]: serverPage };
            pagesRef.current = next;
            setPages(next);
            cacheServerPages(next);
          }
          openPagePreview(pageId);
          void refreshInbox({ force: true });
        } catch (error) {
          if (
            !disposed &&
            version === requestVersion &&
            !controller.signal.aborted
          )
            setNotice(
              error instanceof Error
                ? error.message
                : "하위 페이지를 불러오지 못했어요",
            );
        }
      })();
    };
    window.addEventListener(OPEN_PAGE_EVENT, handlePreviewPage);
    return () => {
      disposed = true;
      controller.abort();
      window.removeEventListener(OPEN_PAGE_EVENT, handlePreviewPage);
    };
  }, [authUser?.id, publicPageId, currentPageId, openPagePreview]);
}
