import { useEffect, useMemo, useRef, useState } from "react";
import type { LocalAuthUser } from "../../account-store";
import {
  readStoredBlockComments,
  type StoredBlockComments,
} from "../../comment-store";
import {
  readStoredFolders,
  ROOT_PAGE_ID,
  type StoredFolders,
  type StoredPages,
} from "../../page-store";
import { readPageDraft } from "../../page-sync";
import {
  readStoredPageShares,
  type StoredPageShares,
} from "../../sharing-store";
import { getInitialPages } from "../documents/page-bootstrap";
import type { PageSettings } from "../page-settings/page-settings";

type WorkspaceStateOptions = {
  initialAuthUser: LocalAuthUser | null;
};

export function useWorkspaceState({ initialAuthUser }: WorkspaceStateOptions) {
  // The editor and its in-memory stores belong to the identity they mounted
  // with. A completed transition may precede this tab's reload/storage event.
  const workspaceCacheIsCurrent = () =>
    window.localStorage.getItem("nodi:workspace-owner") ===
    (initialAuthUser?.id ?? "guest");
  const publicPageId = useMemo(
    () => new URLSearchParams(window.location.search).get("publicPage"),
    [],
  );
  const linkedPageId = useMemo(
    () => new URLSearchParams(window.location.search).get("page"),
    [],
  );
  const [workspaceCacheError, setWorkspaceCacheError] = useState<string | null>(
    null,
  );
  const initialPages = useMemo(getInitialPages, []);
  const initialServerPages = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(initialPages).map(([id, page]) => [
          id,
          readPageDraft(id)?.base ?? page,
        ]),
      ) as StoredPages,
    [initialPages],
  );
  const initialFolders = useMemo(readStoredFolders, []);
  const initialPageShares = useMemo(readStoredPageShares, []);
  const initialBlockComments = useMemo(readStoredBlockComments, []);
  const initialPageId =
    linkedPageId && initialPages[linkedPageId] ? linkedPageId : ROOT_PAGE_ID;
  const rootPage = initialPages[ROOT_PAGE_ID];
  const initialPage = initialPages[initialPageId] ?? rootPage;
  const [pages, setPages] = useState<StoredPages>(initialPages);
  const [folders, setFolders] = useState<StoredFolders>(initialFolders);
  const [currentPageId, setCurrentPageId] = useState(initialPageId);
  const [title, setTitle] = useState(initialPage.title);
  const [pageShares, setPageShares] =
    useState<StoredPageShares>(initialPageShares);
  const [blockComments, setBlockComments] =
    useState<StoredBlockComments>(initialBlockComments);
  const [pageSettings, setPageSettings] = useState<PageSettings>(
    initialPage.settings,
  );
  const [isArchived, setIsArchived] = useState(initialPage.archived);
  const editorMetadataRef = useRef({
    pageId: currentPageId,
    title,
    settings: pageSettings,
    archived: isArchived,
  });
  editorMetadataRef.current = {
    pageId: currentPageId,
    title,
    settings: pageSettings,
    archived: isArchived,
  };
  const pagesRef = useRef(initialPages);
  const foldersRef = useRef(initialFolders);
  const pageSharesRef = useRef<StoredPageShares>(initialPageShares);
  const currentPageIdRef = useRef(initialPageId);

  useEffect(() => {
    pageSharesRef.current = pageShares;
  }, [pageShares]);

  return {
    workspaceCacheIsCurrent,
    publicPageId,
    linkedPageId,
    workspaceCacheError,
    setWorkspaceCacheError,
    initialServerPages,
    initialFolders,
    initialPageId,
    rootPage,
    initialPage,
    pages,
    setPages,
    folders,
    setFolders,
    currentPageId,
    setCurrentPageId,
    title,
    setTitle,
    pageShares,
    setPageShares,
    blockComments,
    setBlockComments,
    pageSettings,
    setPageSettings,
    isArchived,
    setIsArchived,
    editorMetadataRef,
    pagesRef,
    foldersRef,
    pageSharesRef,
    currentPageIdRef,
  };
}
