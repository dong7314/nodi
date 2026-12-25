import type { PartialBlock } from "@blocknote/core";
import type { Dispatch, RefObject, SetStateAction } from "react";
import type { LocalAuthUser } from "../../account-store";
import { NodiApiError } from "../../api-client";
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
import type { NodiEditor } from "../editor/editor-schema";
import type { PageSettings } from "../page-settings/page-settings";
import type { LocalSaveState } from "../workspace/workspace-model";
import { getPageServerPatch, sameServerValue } from "./page-patch";
import { storedHomeFromServer, storedPageFromServer } from "./server-mappers";

type PagePersistenceOptions = {
  serverMutationQueueRef: RefObject<Promise<void>>;
  pageSaveSequenceRef: RefObject<number>;
  workspaceCacheIsCurrent: () => boolean;
  setLocalSaveState: Dispatch<SetStateAction<LocalSaveState>>;
  pageConflictsRef: RefObject<Record<string, PageConflict>>;
  setNotice: Dispatch<SetStateAction<string | null>>;
  serverPagesSnapshotRef: RefObject<StoredPages>;
  pagesRef: RefObject<StoredPages>;
  setPages: Dispatch<SetStateAction<StoredPages>>;
  cacheServerPages: (nextPages: StoredPages) => boolean;
  setPageConflicts: Dispatch<SetStateAction<Record<string, PageConflict>>>;
  commitPages: (nextPages: StoredPages) => boolean;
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
  editorMetadataRef: RefObject<{
    pageId: string;
    title: string;
    settings: PageSettings;
    archived: boolean;
  }>;
  realtimeSocketIsReady: (pageId: string) => boolean;
  authUser: LocalAuthUser | null;
  serverWorkspaceReadyRef: RefObject<boolean>;
  serverPagesTimerRef: RefObject<number | null>;
  localSaveStateTimerRef: RefObject<number | null>;
  flushRealtimeBlockPatch: () => boolean;
};

export function createPagePersistence({
  serverMutationQueueRef,
  pageSaveSequenceRef,
  workspaceCacheIsCurrent,
  setLocalSaveState,
  pageConflictsRef,
  setNotice,
  serverPagesSnapshotRef,
  pagesRef,
  setPages,
  cacheServerPages,
  setPageConflicts,
  commitPages,
  currentPageIdRef,
  setTitle,
  setPageSettings,
  setIsArchived,
  editor,
  loadEditorPage,
  editorMetadataRef,
  realtimeSocketIsReady,
  authUser,
  serverWorkspaceReadyRef,
  serverPagesTimerRef,
  localSaveStateTimerRef,
  flushRealtimeBlockPatch,
}: PagePersistenceOptions) {
  const enqueueServerMutation = (task: () => Promise<void>) => {
    serverMutationQueueRef.current = serverMutationQueueRef.current
      .catch(() => undefined)
      .then(async () => {
        if (!workspaceCacheIsCurrent()) return;
        try {
          await task();
        } catch (error) {
          setLocalSaveState("error");
          setNotice(
            error instanceof Error
              ? error.message
              : "서버에 변경 사항을 저장하지 못했어요",
          );
        }
      });
  };

  // Folder and preference sync share this queue, but cannot confirm a page save.
  const enqueuePageSave = (task: () => Promise<void>) => {
    const sequence = ++pageSaveSequenceRef.current;
    enqueueServerMutation(async () => {
      await task();
      // A newer edit may still be debouncing or already waiting in the queue.
      if (
        !workspaceCacheIsCurrent() ||
        serverPagesTimerRef.current !== null ||
        sequence !== pageSaveSequenceRef.current
      )
        return;
      setLocalSaveState(
        Object.keys(pageConflictsRef.current).length ? "error" : "saved",
      );
    });
  };

  const acknowledgePageSave = (saved: StoredPage) => {
    if (!workspaceCacheIsCurrent()) return;
    const previous = serverPagesSnapshotRef.current[saved.id];
    // A realtime acknowledgement may have arrived before the HTTP response.
    if ((previous?.revision ?? 0) > (saved.revision ?? 0)) return;
    serverPagesSnapshotRef.current = {
      ...serverPagesSnapshotRef.current,
      [saved.id]: saved,
    };
    const local = pagesRef.current[saved.id];
    if (!local) return;
    rememberPageDraft(local, saved);
    const nextPages = {
      ...pagesRef.current,
      [saved.id]: {
        ...local,
        ownerId: saved.ownerId,
        permission: saved.permission,
        revision: saved.revision,
      },
    };
    pagesRef.current = nextPages;
    setPages(nextPages);
    cacheServerPages(nextPages);
  };

  const setPageConflict = (pageId: string, conflict: PageConflict | null) => {
    const next = { ...pageConflictsRef.current };
    if (conflict) next[pageId] = conflict;
    else delete next[pageId];
    pageConflictsRef.current = next;
    setPageConflicts(next);
  };

  const applyMergedPage = (page: StoredPage) => {
    if (!workspaceCacheIsCurrent()) return;
    // Local persistence failure must not interrupt conflict registration or
    // applying a user's resolution to the in-memory editor.
    commitPages({ ...pagesRef.current, [page.id]: page });
    if (page.id === currentPageIdRef.current) {
      setTitle(page.title);
      setPageSettings(page.settings);
      setIsArchived(page.archived);
      if (!sameServerValue(editor.document, page.blocks))
        loadEditorPage(page.id, page.blocks);
    }
  };

  const currentPageDraft = (pageId: string) => {
    const cached = pagesRef.current[pageId];
    const metadata = editorMetadataRef.current;
    return cached && metadata.pageId === pageId
      ? {
          ...cached,
          title: metadata.title.trim() || "제목 없음",
          settings: metadata.settings,
          archived: metadata.archived,
        }
      : cached;
  };

  const savePageToServer = async (
    pageId: string,
    retry = true,
    includeRealtimeBlocks = false,
  ): Promise<void> => {
    if (!workspaceCacheIsCurrent()) return;
    if (pageConflictsRef.current[pageId]) return;
    const local = pagesRef.current[pageId];
    const base = serverPagesSnapshotRef.current[pageId];
    if (!local || !base || local.permission === "view") return;
    const patch = getPageServerPatch(base, local);
    if (pageId === ROOT_PAGE_ID) {
      delete patch.parentId;
      delete patch.folderId;
      delete patch.order;
      delete patch.archived;
    }
    if (realtimeSocketIsReady(pageId) && !includeRealtimeBlocks)
      delete patch.blocks;
    if (!Object.keys(patch).length) return;
    patch.revision = base.revision;
    try {
      const saved =
        pageId === ROOT_PAGE_ID
          ? storedHomeFromServer(await workspaceApi.updateHome(patch))
          : storedPageFromServer(await workspaceApi.updatePage(pageId, patch));
      acknowledgePageSave(saved);
    } catch (error) {
      if (!(error instanceof NodiApiError) || error.status !== 409) throw error;
      const remote =
        pageId === ROOT_PAGE_ID
          ? storedHomeFromServer(await workspaceApi.getHome())
          : storedPageFromServer(await workspaceApi.getPage(pageId));
      if (!workspaceCacheIsCurrent()) return;
      const latest = currentPageDraft(pageId);
      if (!latest) return;
      const merged = mergePageDraft(base, latest, remote);
      if (merged.conflicts.length) setPageConflict(pageId, { base, remote });
      serverPagesSnapshotRef.current = {
        ...serverPagesSnapshotRef.current,
        [pageId]: remote,
      };
      rememberPageDraft(merged.page, merged.conflicts.length ? base : remote);
      applyMergedPage(merged.page);
      if (merged.conflicts.length) {
        setLocalSaveState("error");
        setNotice(
          `“${latest.title || "제목 없음"}”의 변경이 겹쳤어요. 페이지에서 저장할 내용을 선택해 주세요.`,
        );
      } else if (retry)
        await savePageToServer(pageId, false, includeRealtimeBlocks);
      else
        throw new Error(
          "다른 변경이 계속 저장되고 있어요. 잠시 후 다시 저장해 주세요.",
        );
    }
  };

  const resolvePageConflict = (pageId: string, choice: "local" | "remote") => {
    if (!workspaceCacheIsCurrent()) return;
    const conflict = pageConflictsRef.current[pageId];
    const local = currentPageDraft(pageId);
    if (!conflict || !local) return;
    const next =
      choice === "remote"
        ? conflict.remote
        : mergePageDraft(conflict.base, local, conflict.remote).page;
    serverPagesSnapshotRef.current = {
      ...serverPagesSnapshotRef.current,
      [pageId]: conflict.remote,
    };
    setPageConflict(pageId, null);
    rememberPageDraft(next, conflict.remote);
    applyMergedPage(next);
    // A recovered block conflict has no pending realtime patch. Resolve it
    // against the reviewed revision through HTTP even with an open socket.
    enqueuePageSave(() => savePageToServer(pageId, true, true));
  };

  const syncPageImmediately = (
    pageId: string,
    options: { notify?: boolean } = {},
  ) => {
    if (!authUser || !serverWorkspaceReadyRef.current) {
      if (options.notify) setNotice("메모를 저장했어요");
      return;
    }
    if (serverPagesTimerRef.current) {
      window.clearTimeout(serverPagesTimerRef.current);
      serverPagesTimerRef.current = null;
    }
    if (localSaveStateTimerRef.current) {
      window.clearTimeout(localSaveStateTimerRef.current);
      localSaveStateTimerRef.current = null;
    }
    setLocalSaveState("saving");
    enqueuePageSave(async () => {
      flushRealtimeBlockPatch();
      await savePageToServer(pageId);
      if (options.notify && !pageConflictsRef.current[pageId])
        setNotice("메모를 서버에 저장했어요");
    });
  };

  return {
    enqueueServerMutation,
    enqueuePageSave,
    acknowledgePageSave,
    setPageConflict,
    applyMergedPage,
    currentPageDraft,
    savePageToServer,
    resolvePageConflict,
    syncPageImmediately,
  };
}
