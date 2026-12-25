import type { PartialBlock } from "@blocknote/core";
import type { Dispatch, RefObject, SetStateAction } from "react";
import type { LocalAuthUser } from "../../account-store";
import {
  persistStoredBlockComments,
  type StoredBlockComments,
} from "../../comment-store";
import {
  ROOT_PAGE_ID,
  type StoredPage,
  type StoredPages,
} from "../../page-store";
import {
  mergePageDraft,
  rememberPageDraft,
  type PageConflict,
} from "../../page-sync";
import { workspaceApi } from "../../server-api";
import {
  persistStoredPageShares,
  type StoredPageShares,
} from "../../sharing-store";
import type { NodiEditor } from "../editor/editor-schema";
import type { PageSettings } from "../page-settings/page-settings";
import { getPageEditableSnapshot, sameServerValue } from "../sync/page-patch";
import {
  storedCommentFromServer,
  storedPageFromServer,
  storedShareFromServer,
} from "../sync/server-mappers";
import type { LocalSaveState } from "../workspace/workspace-model";

type SharedPageRefreshOptions = {
  authUser: LocalAuthUser | null;
  serverPagesSnapshotRef: RefObject<StoredPages>;
  workspaceCacheIsCurrent: () => boolean;
  pagesRef: RefObject<StoredPages>;
  pageConflictsRef: RefObject<Record<string, PageConflict>>;
  currentPageDraft: (pageId: string) => StoredPage;
  setPageConflicts: Dispatch<SetStateAction<Record<string, PageConflict>>>;
  setPages: Dispatch<SetStateAction<StoredPages>>;
  setPageShares: Dispatch<SetStateAction<StoredPageShares>>;
  setBlockComments: Dispatch<SetStateAction<StoredBlockComments>>;
  currentPageIdRef: RefObject<string>;
  setTitle: Dispatch<SetStateAction<string>>;
  setPageSettings: Dispatch<SetStateAction<PageSettings>>;
  setIsArchived: Dispatch<SetStateAction<boolean>>;
  editor: NodiEditor;
  loadEditorPage: (
    pageId: string,
    blocks: PartialBlock[],
    options?: { focusTitle?: boolean; resetView?: boolean },
  ) => void;
  cacheServerPages: (nextPages: StoredPages) => boolean;
  setLocalSaveState: Dispatch<SetStateAction<LocalSaveState>>;
  setNotice: Dispatch<SetStateAction<string | null>>;
};

export function createSharedPageRefresh({
  authUser,
  serverPagesSnapshotRef,
  workspaceCacheIsCurrent,
  pagesRef,
  pageConflictsRef,
  currentPageDraft,
  setPageConflicts,
  setPages,
  setPageShares,
  setBlockComments,
  currentPageIdRef,
  setTitle,
  setPageSettings,
  setIsArchived,
  editor,
  loadEditorPage,
  cacheServerPages,
  setLocalSaveState,
  setNotice,
}: SharedPageRefreshOptions) {
  const refreshSharedPages = async () => {
    if (!authUser) return;
    const requestedSnapshot = serverPagesSnapshotRef.current;
    try {
      const [serverPages, serverShares, serverComments] = await Promise.all([
        workspaceApi.listPages(true, true),
        workspaceApi.listAllShares(),
        workspaceApi.listAllComments(),
      ]);
      if (!workspaceCacheIsCurrent()) return;
      const currentPages = pagesRef.current;
      const nextPages: StoredPages = {};
      const nextSnapshot: StoredPages = { ...serverPagesSnapshotRef.current };
      const nextConflicts = { ...pageConflictsRef.current };
      if (currentPages[ROOT_PAGE_ID])
        nextPages[ROOT_PAGE_ID] = currentPages[ROOT_PAGE_ID];
      serverPages.forEach((page) => {
        const local = currentPageDraft(page.id);
        const snapshot = serverPagesSnapshotRef.current[page.id];
        const newerSnapshot = (snapshot?.revision ?? 0) > page.revision;
        if (newerSnapshot) {
          nextPages[page.id] = local ?? snapshot;
          return;
        }
        const remote = storedPageFromServer(page);
        const base = nextConflicts[page.id]?.base ?? snapshot;
        if (local && !base) {
          // A local creation may still be in flight; its acknowledged version
          // will establish the baseline without discarding those edits.
          nextPages[page.id] = local;
          return;
        }
        const merged =
          local && base
            ? mergePageDraft(base, local, remote)
            : { page: remote, conflicts: [] };
        nextPages[page.id] = merged.page;
        nextSnapshot[page.id] = remote;
        if (merged.conflicts.length && base)
          nextConflicts[page.id] = { base, remote };
        else delete nextConflicts[page.id];
        rememberPageDraft(
          merged.page,
          merged.conflicts.length && base ? base : remote,
        );
      });
      Object.values(currentPages).forEach((page) => {
        if (nextPages[page.id]) return;
        const snapshot = serverPagesSnapshotRef.current[page.id];
        if (
          !requestedSnapshot[page.id] ||
          snapshot !== requestedSnapshot[page.id] ||
          !sameServerValue(
            getPageEditableSnapshot(page),
            getPageEditableSnapshot(snapshot ?? page),
          )
        ) {
          nextPages[page.id] = page;
        } else {
          delete nextSnapshot[page.id];
          delete nextConflicts[page.id];
        }
      });
      const nextPageShares = Object.fromEntries(
        serverShares.map((share) => [
          share.pageId,
          storedShareFromServer(share),
        ]),
      ) as StoredPageShares;
      const nextBlockComments = Object.fromEntries(
        serverComments.map((thread) => [
          thread.id,
          storedCommentFromServer(thread),
        ]),
      ) as StoredBlockComments;

      serverPagesSnapshotRef.current = nextSnapshot;
      pageConflictsRef.current = nextConflicts;
      setPageConflicts(nextConflicts);
      pagesRef.current = nextPages;
      setPages(nextPages);
      setPageShares(nextPageShares);
      setBlockComments(nextBlockComments);
      const displayed = nextPages[currentPageIdRef.current];
      if (displayed) {
        setTitle(displayed.title);
        setPageSettings(displayed.settings);
        setIsArchived(displayed.archived);
        if (!sameServerValue(editor.document, displayed.blocks))
          loadEditorPage(displayed.id, displayed.blocks);
      }
      const cached = cacheServerPages(nextPages);
      setLocalSaveState(
        cached && !Object.keys(nextConflicts).length ? "saved" : "error",
      );
      persistStoredPageShares(nextPageShares);
      persistStoredBlockComments(nextBlockComments);
    } catch (error) {
      setLocalSaveState("error");
      setNotice(
        error instanceof Error
          ? error.message
          : "공유 페이지 목록을 불러오지 못했어요",
      );
    }
  };

  return {
    refreshSharedPages,
  };
}
