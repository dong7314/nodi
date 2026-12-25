import type { PartialBlock } from "@blocknote/core";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { useEffect, useRef, useState } from "react";
import { INLINE_DATABASE_REALTIME_EVENT } from "../database/database-model";
import type { LocalAuthUser } from "../../account-store";
import { applyRemoteEditorChange } from "../../editor-remote";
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
import {
  workspaceApi,
  type ServerPage,
  type ServerPageRealtimeEvent,
  type ServerRealtimeParticipant,
} from "../../server-api";
import type { StoredPageShares } from "../../sharing-store";
import { makeId } from "../../types";
import type { NodiEditor } from "../editor/editor-schema";
import type { PageSettings } from "../page-settings/page-settings";
import type {
  LocalSaveState,
  WorkspaceSection,
} from "../workspace/workspace-model";

import {
  buildRealtimeBlockPatch,
  cloneRealtimeBlocks,
  realtimeBlockId,
  sameServerValue,
} from "./page-patch";
import { storedPageFromServer } from "./server-mappers";

type PageRealtimeOptions = {
  initialPage: StoredPage;
  workspaceCacheIsCurrent: () => boolean;
  pageConflictsRef: RefObject<Record<string, PageConflict>>;
  setLocalSaveState: Dispatch<SetStateAction<LocalSaveState>>;
  currentPageIsEditable: () => boolean;
  currentPageIdRef: RefObject<string>;
  pageShares: StoredPageShares;
  currentPageId: string;
  pagesRef: RefObject<StoredPages>;
  authUser: LocalAuthUser | null;
  publicPageId: string | null;
  workspaceSection: WorkspaceSection;
  pageSharesRef: RefObject<StoredPageShares>;
  serverPagesSnapshotRef: RefObject<StoredPages>;
  editorMetadataRef: RefObject<{
    pageId: string;
    title: string;
    settings: PageSettings;
    archived: boolean;
  }>;
  setPageConflict: (pageId: string, conflict: PageConflict | null) => void;
  editor: NodiEditor;
  cacheServerPages: (nextPages: StoredPages) => boolean;
  setPages: Dispatch<SetStateAction<StoredPages>>;
  setTitle: Dispatch<SetStateAction<string>>;
  setPageSettings: Dispatch<SetStateAction<PageSettings>>;
  setIsArchived: Dispatch<SetStateAction<boolean>>;
  loadEditorPage: (
    pageId: string,
    blocks: PartialBlock[],
    options?: { focusTitle?: boolean; resetView?: boolean },
  ) => void;
  currentPageDraft: (pageId: string) => StoredPage;
  applyMergedPage: (page: StoredPage) => void;
  loadingPageRef: RefObject<boolean>;
  editorLoadVersionRef: RefObject<number>;
  setCurrentPageId: Dispatch<SetStateAction<string>>;
  setWorkspaceSection: Dispatch<SetStateAction<WorkspaceSection>>;
  setNotice: Dispatch<SetStateAction<string | null>>;
};

export function usePageRealtime({
  initialPage,
  workspaceCacheIsCurrent,
  pageConflictsRef,
  setLocalSaveState,
  currentPageIsEditable,
  currentPageIdRef,
  pageShares,
  currentPageId,
  pagesRef,
  authUser,
  publicPageId,
  workspaceSection,
  pageSharesRef,
  serverPagesSnapshotRef,
  editorMetadataRef,
  setPageConflict,
  editor,
  cacheServerPages,
  setPages,
  setTitle,
  setPageSettings,
  setIsArchived,
  loadEditorPage,
  currentPageDraft,
  applyMergedPage,
  loadingPageRef,
  editorLoadVersionRef,
  setCurrentPageId,
  setWorkspaceSection,
  setNotice,
}: PageRealtimeOptions) {
  const [realtimeParticipants, setRealtimeParticipants] = useState<
    ServerRealtimeParticipant[]
  >([]);
  const realtimeSocketRef = useRef<WebSocket | null>(null);
  const realtimeConnectedPageIdRef = useRef<string | null>(null);
  const realtimeReconnectTimerRef = useRef<number | null>(null);
  const realtimeBlocksTimerRef = useRef<number | null>(null);
  const realtimeLocalBlocksRef = useRef<PartialBlock[]>(
    cloneRealtimeBlocks(initialPage.blocks),
  );
  const realtimePendingBlocksRef = useRef<{
    pageId: string;
    base: PartialBlock[];
    next: PartialBlock[];
  } | null>(null);
  const realtimeSentPatchesRef = useRef(
    new Map<string, { changedBlockIds: string[]; deletedBlockIds: string[] }>(),
  );
  const realtimeProtectedBlockIdsRef = useRef(new Set<string>());
  const realtimeProtectedDeletedBlockIdsRef = useRef(new Set<string>());
  const realtimePresenceBlockRef = useRef<string | null>(null);

  const realtimeSocketIsReady = (pageId: string) =>
    realtimeConnectedPageIdRef.current === pageId &&
    realtimeSocketRef.current?.readyState === WebSocket.OPEN;

  const flushRealtimeBlockPatch = () => {
    if (realtimeBlocksTimerRef.current) {
      window.clearTimeout(realtimeBlocksTimerRef.current);
      realtimeBlocksTimerRef.current = null;
    }
    const pending = realtimePendingBlocksRef.current;
    realtimePendingBlocksRef.current = null;
    if (
      !pending ||
      !workspaceCacheIsCurrent() ||
      !realtimeSocketIsReady(pending.pageId)
    )
      return false;
    if (pageConflictsRef.current[pending.pageId]) return false;
    const patch = buildRealtimeBlockPatch(pending.base, pending.next);
    if (!patch) return true;
    patch.changedBlockIds.forEach((id) =>
      realtimeProtectedBlockIdsRef.current.add(id),
    );
    patch.deletedBlockIds.forEach((id) => {
      realtimeProtectedBlockIdsRef.current.delete(id);
      realtimeProtectedDeletedBlockIdsRef.current.add(id);
    });
    const mutationId = makeId("change");
    realtimeSentPatchesRef.current.set(mutationId, patch);
    realtimeSocketRef.current?.send(
      JSON.stringify({
        type: "page.blocks.patch",
        mutationId,
        ...patch,
      }),
    );
    setLocalSaveState("saving");
    return true;
  };

  const queueRealtimeBlockPatch = (blocks: PartialBlock[]) => {
    if (!currentPageIsEditable()) return false;
    const pageId = currentPageIdRef.current;
    if (pageConflictsRef.current[pageId]) return false;
    if (!realtimeSocketIsReady(pageId)) return false;
    const nextBlocks = cloneRealtimeBlocks(blocks);
    const pending = realtimePendingBlocksRef.current;
    realtimePendingBlocksRef.current =
      pending?.pageId === pageId
        ? { ...pending, next: nextBlocks }
        : {
            pageId,
            base: cloneRealtimeBlocks(realtimeLocalBlocksRef.current),
            next: nextBlocks,
          };
    realtimeLocalBlocksRef.current = nextBlocks;
    if (!realtimeBlocksTimerRef.current) {
      realtimeBlocksTimerRef.current = window.setTimeout(
        flushRealtimeBlockPatch,
        70,
      );
    }
    return true;
  };

  const sendRealtimePresence = (activeBlockId: string | null) => {
    const pageId = currentPageIdRef.current;
    const normalizedBlockId =
      activeBlockId && currentPageIsEditable() ? activeBlockId : null;
    if (realtimePresenceBlockRef.current === normalizedBlockId) return;
    realtimePresenceBlockRef.current = normalizedBlockId;
    if (!realtimeSocketIsReady(pageId)) return;
    realtimeSocketRef.current?.send(
      JSON.stringify({
        type: "presence.update",
        activeBlockId: normalizedBlockId ?? "",
      }),
    );
  };

  const currentPageHasShares =
    (pageShares[currentPageId]?.members.length ?? 0) > 0;

  useEffect(() => {
    flushRealtimeBlockPatch();
    if (realtimeReconnectTimerRef.current) {
      window.clearTimeout(realtimeReconnectTimerRef.current);
      realtimeReconnectTimerRef.current = null;
    }
    realtimeSocketRef.current?.close();
    realtimeSocketRef.current = null;
    realtimeConnectedPageIdRef.current = null;
    realtimePresenceBlockRef.current = null;
    realtimePendingBlocksRef.current = null;
    realtimeSentPatchesRef.current.clear();
    realtimeProtectedBlockIdsRef.current.clear();
    realtimeProtectedDeletedBlockIdsRef.current.clear();
    setRealtimeParticipants([]);

    const pageId = currentPageIdRef.current;
    const localPage = pagesRef.current[pageId];
    const isCollaborative = Boolean(
      authUser &&
        !publicPageId &&
        pageId !== ROOT_PAGE_ID &&
        (workspaceSection === "pages" || workspaceSection === "shared-page") &&
        ((localPage?.permission ?? "owner") !== "owner" ||
          (pageSharesRef.current[pageId]?.members.length ?? 0) > 0),
    );
    if (!isCollaborative || !authUser || !localPage) return;

    realtimeLocalBlocksRef.current = cloneRealtimeBlocks(localPage.blocks);

    let disposed = false;
    let reconnectAttempt = 0;
    let heartbeatTimer: number | null = null;

    const mergeMetadata = (remote: StoredPage) => {
      const base = serverPagesSnapshotRef.current[pageId];
      const cached = pagesRef.current[pageId];
      if (!base || !cached) return remote;
      const metadata = editorMetadataRef.current;
      const local = {
        ...cached,
        ...(metadata.pageId === pageId
          ? {
              title: metadata.title,
              settings: metadata.settings,
              archived: metadata.archived,
            }
          : {}),
        blocks: base.blocks,
      };
      const merged = mergePageDraft(base, local, remote);
      if (merged.conflicts.length) setPageConflict(pageId, { base, remote });
      return merged.page;
    };

    const replaceCurrentPage = (
      nextPage: StoredPage,
      preservePendingBlocks = false,
    ) => {
      if (disposed || currentPageIdRef.current !== pageId) return;
      let editorBlocks = nextPage.blocks;
      if (
        preservePendingBlocks &&
        (realtimeProtectedBlockIdsRef.current.size > 0 ||
          realtimeProtectedDeletedBlockIdsRef.current.size > 0)
      ) {
        const liveBlocks = editor.document as unknown as PartialBlock[];
        const liveById = new Map(
          liveBlocks.map((block) => [realtimeBlockId(block), block]),
        );
        const included = new Set<string>();
        editorBlocks = nextPage.blocks
          .filter(
            (block) =>
              !realtimeProtectedDeletedBlockIdsRef.current.has(
                realtimeBlockId(block),
              ),
          )
          .map((block) => {
            const id = realtimeBlockId(block);
            included.add(id);
            return realtimeProtectedBlockIdsRef.current.has(id)
              ? (liveById.get(id) ?? block)
              : block;
          });
        liveBlocks.forEach((block) => {
          const id = realtimeBlockId(block);
          if (realtimeProtectedBlockIdsRef.current.has(id) && !included.has(id))
            editorBlocks.push(block);
        });
      }
      const localNextPage = {
        ...mergeMetadata(nextPage),
        blocks: editorBlocks,
      };
      const nextPages = { ...pagesRef.current, [pageId]: localNextPage };
      serverPagesSnapshotRef.current = {
        ...serverPagesSnapshotRef.current,
        [pageId]: nextPage,
      };
      pagesRef.current = nextPages;
      cacheServerPages(nextPages);
      setPages(nextPages);

      setTitle(localNextPage.title);
      setPageSettings(localNextPage.settings);
      setIsArchived(localNextPage.archived);
      rememberPageDraft(
        localNextPage,
        pageConflictsRef.current[pageId]?.base ?? nextPage,
      );
      if (!sameServerValue(editor.document, editorBlocks))
        loadEditorPage(pageId, editorBlocks);
      realtimeLocalBlocksRef.current = cloneRealtimeBlocks(editorBlocks);
    };

    const reconcilePageDraft = (received: StoredPage) => {
      const currentSnapshot = serverPagesSnapshotRef.current[pageId];
      const remote =
        (currentSnapshot?.revision ?? 0) > (received.revision ?? 0)
          ? currentSnapshot!
          : received;
      const base =
        pageConflictsRef.current[pageId]?.base ?? currentSnapshot ?? remote;
      const local = currentPageDraft(pageId);
      if (!local) return;
      const merged = mergePageDraft(base, local, remote);
      setPageConflict(
        pageId,
        merged.conflicts.length ? { base, remote } : null,
      );
      serverPagesSnapshotRef.current = {
        ...serverPagesSnapshotRef.current,
        [pageId]: remote,
      };
      realtimePendingBlocksRef.current = null;
      realtimeSentPatchesRef.current.clear();
      realtimeProtectedBlockIdsRef.current.clear();
      realtimeProtectedDeletedBlockIdsRef.current.clear();
      rememberPageDraft(merged.page, merged.conflicts.length ? base : remote);
      applyMergedPage(merged.page);
      realtimeLocalBlocksRef.current = cloneRealtimeBlocks(remote.blocks);
      realtimeConnectedPageIdRef.current = pageId;
      if (merged.conflicts.length) setLocalSaveState("error");
      else if (!sameServerValue(remote.blocks, merged.page.blocks))
        queueRealtimeBlockPatch(merged.page.blocks);
    };

    const applyServerPage = (
      serverPage: ServerPage,
      message: ServerPageRealtimeEvent,
    ) => {
      if (
        disposed ||
        !workspaceCacheIsCurrent() ||
        serverPage.id !== pageId ||
        currentPageIdRef.current !== pageId
      )
        return;
      const currentLocalPage = pagesRef.current[pageId];
      const currentSnapshot = serverPagesSnapshotRef.current[pageId];
      if (!currentLocalPage) return;

      if (message.type === "page.snapshot") {
        // Reconcile recovered/offline work before this connection may send it.
        reconcilePageDraft(storedPageFromServer(serverPage));
        return;
      }

      const ownAcknowledgement =
        message.actorId === authUser.id &&
        message.mutationId &&
        realtimeSentPatchesRef.current.has(message.mutationId);
      if (ownAcknowledgement) {
        realtimeSentPatchesRef.current.delete(message.mutationId!);
        // Only the acknowledged mutation is released. Later edits to the same
        // block remain protected, including changes still in the debounce.
        const pending = realtimePendingBlocksRef.current;
        const queued =
          pending?.pageId === pageId
            ? buildRealtimeBlockPatch(pending.base, pending.next)
            : null;
        realtimeProtectedBlockIdsRef.current.clear();
        realtimeProtectedDeletedBlockIdsRef.current.clear();
        for (const patch of [
          ...realtimeSentPatchesRef.current.values(),
          ...(queued ? [queued] : []),
        ]) {
          patch.changedBlockIds.forEach((id) => {
            realtimeProtectedBlockIdsRef.current.add(id);
            realtimeProtectedDeletedBlockIdsRef.current.delete(id);
          });
          patch.deletedBlockIds.forEach((id) => {
            realtimeProtectedDeletedBlockIdsRef.current.add(id);
            realtimeProtectedBlockIdsRef.current.delete(id);
          });
        }
      }
      if ((currentSnapshot?.revision ?? 0) >= serverPage.revision) {
        if (
          ownAcknowledgement &&
          !realtimeSentPatchesRef.current.size &&
          !pageConflictsRef.current[pageId]
        )
          setLocalSaveState("saved");
        return;
      }

      const nextPage = storedPageFromServer({
        ...serverPage,
        permission: currentLocalPage.permission ?? serverPage.permission,
        favoritedAt: currentLocalPage.favoritedAt,
      });

      if (Object.hasOwn(pageConflictsRef.current, pageId)) {
        // Later broadcasts cannot bypass a still-unresolved recovered draft.
        reconcilePageDraft(nextPage);
        return;
      }

      if (
        message.type === "page.updated" &&
        message.changedBlockIds?.length &&
        !message.structural
      ) {
        // Apply remote text/property edits one top-level block at a time. This
        // preserves the local caret and any unsent work in all other blocks.
        const nextById = new Map(
          nextPage.blocks.map((block) => [realtimeBlockId(block), block]),
        );
        const liveIds = new Set(editor.document.map((block) => block.id));
        const removable = (message.deletedBlockIds ?? []).filter(
          (id) =>
            liveIds.has(id) && !realtimeProtectedBlockIdsRef.current.has(id),
        );
        const updates = (message.changedBlockIds ?? []).filter(
          (id) =>
            !realtimeProtectedBlockIdsRef.current.has(id) &&
            liveIds.has(id) &&
            nextById.has(id) &&
            !sameServerValue(editor.getBlock(id), nextById.get(id)),
        );
        // A persistence acknowledgement usually changes no editor blocks. Do
        // not suspend input (even for one frame) or touch history in that case.
        let loadVersion: number | undefined;
        if (removable.length || updates.length) {
          loadingPageRef.current = true;
          loadVersion = ++editorLoadVersionRef.current;
          try {
            applyRemoteEditorChange(editor, () => {
              if (removable.length) editor.removeBlocks(removable);
              updates.forEach((id) =>
                editor.updateBlock(id, nextById.get(id) as never),
              );
            });
          } catch {
            replaceCurrentPage(nextPage, true);
            return;
          }
        }
        const localBlocks = editor.document as unknown as PartialBlock[];
        realtimeLocalBlocksRef.current = cloneRealtimeBlocks(localBlocks);
        const mergedLocalPage = {
          ...mergeMetadata(nextPage),
          blocks: localBlocks,
        };
        const nextPages = { ...pagesRef.current, [pageId]: mergedLocalPage };
        serverPagesSnapshotRef.current = {
          ...serverPagesSnapshotRef.current,
          [pageId]: nextPage,
        };
        pagesRef.current = nextPages;
        cacheServerPages(nextPages);
        setPages(nextPages);
        setTitle(mergedLocalPage.title);
        setPageSettings(mergedLocalPage.settings);
        setIsArchived(mergedLocalPage.archived);
        rememberPageDraft(
          mergedLocalPage,
          pageConflictsRef.current[pageId]?.base ?? nextPage,
        );
        if (
          !realtimeSentPatchesRef.current.size &&
          !pageConflictsRef.current[pageId]
        )
          setLocalSaveState("saved");
        if (loadVersion !== undefined)
          window.requestAnimationFrame(() => {
            if (loadVersion === editorLoadVersionRef.current)
              loadingPageRef.current = false;
          });
        return;
      }

      const blocksChanged =
        !currentSnapshot ||
        !sameServerValue(currentSnapshot.blocks, nextPage.blocks);
      if (message.structural || blocksChanged) {
        replaceCurrentPage(nextPage, message.type === "page.updated");
        return;
      }

      // Metadata-only updates should not disturb the current editing surface.
      const localPage = {
        ...mergeMetadata(nextPage),
        blocks: currentLocalPage.blocks,
      };
      const nextPages = { ...pagesRef.current, [pageId]: localPage };
      serverPagesSnapshotRef.current = {
        ...serverPagesSnapshotRef.current,
        [pageId]: nextPage,
      };
      pagesRef.current = nextPages;
      cacheServerPages(nextPages);
      setPages(nextPages);
      setTitle(localPage.title);
      setPageSettings(localPage.settings);
      setIsArchived(localPage.archived);
    };

    const leaveUnavailablePage = (message: string) => {
      const current = pagesRef.current[pageId];
      if ((current?.permission ?? "owner") !== "owner") {
        const nextPages = { ...pagesRef.current };
        const nextSnapshot = { ...serverPagesSnapshotRef.current };
        delete nextPages[pageId];
        delete nextSnapshot[pageId];
        pagesRef.current = nextPages;
        serverPagesSnapshotRef.current = nextSnapshot;
        cacheServerPages(nextPages);
        setPages(nextPages);
      }
      const homePage = pagesRef.current[ROOT_PAGE_ID];
      currentPageIdRef.current = ROOT_PAGE_ID;
      setCurrentPageId(ROOT_PAGE_ID);
      setWorkspaceSection("shared");
      if (homePage) {
        setTitle(homePage.title);
        setPageSettings(homePage.settings);
        setIsArchived(homePage.archived);
      }
      loadEditorPage(ROOT_PAGE_ID, homePage?.blocks ?? []);
      const url = new URL(window.location.href);
      url.searchParams.delete("page");
      window.history.replaceState(null, "", url);
      setNotice(message);
    };

    const connect = () => {
      if (disposed || !workspaceCacheIsCurrent()) return;
      const socket = new WebSocket(workspaceApi.pageRealtimeURL(pageId));
      realtimeSocketRef.current = socket;
      socket.addEventListener("open", () => {
        reconnectAttempt = 0;
        // Socket transport readiness is not page synchronization readiness.
        // The initial snapshot must reconcile any recovered draft first.
        realtimeConnectedPageIdRef.current = null;
        realtimeLocalBlocksRef.current = cloneRealtimeBlocks(
          editor.document as unknown as PartialBlock[],
        );
        let activeBlockId = realtimePresenceBlockRef.current;
        try {
          activeBlockId = editor.getTextCursorPosition().block.id;
        } catch {
          activeBlockId = null;
        }
        realtimePresenceBlockRef.current = activeBlockId;
        socket.send(
          JSON.stringify({
            type: "presence.update",
            activeBlockId: activeBlockId ?? "",
          }),
        );
        heartbeatTimer = window.setInterval(() => {
          if (socket.readyState === WebSocket.OPEN)
            socket.send(JSON.stringify({ type: "ping" }));
        }, 25_000);
      });
      socket.addEventListener("message", (event) => {
        if (
          disposed ||
          !workspaceCacheIsCurrent() ||
          currentPageIdRef.current !== pageId
        )
          return;
        let message: ServerPageRealtimeEvent;
        try {
          message = JSON.parse(String(event.data)) as ServerPageRealtimeEvent;
        } catch {
          return;
        }
        if (
          (message.type === "page.snapshot" ||
            message.type === "page.updated") &&
          message.page
        ) {
          if (
            message.type !== "page.snapshot" &&
            (!message.mutationId ||
              !realtimeSentPatchesRef.current.has(message.mutationId))
          )
            flushRealtimeBlockPatch();
          applyServerPage(message.page, message);
          return;
        }
        if (message.type === "presence.updated") {
          setRealtimeParticipants(message.participants ?? []);
          return;
        }
        if (message.type === "page.error") {
          setLocalSaveState("error");
          setNotice(message.message || "실시간 변경을 저장하지 못했어요");
          return;
        }
        if (message.type === "database.updated" && message.database) {
          window.dispatchEvent(
            new CustomEvent(INLINE_DATABASE_REALTIME_EVENT, {
              detail: message.database,
            }),
          );
          return;
        }
        if (message.type === "permission.updated" && message.permission) {
          const current = pagesRef.current[pageId];
          if (!current || (current.permission ?? "owner") === "owner") return;
          const nextPage = { ...current, permission: message.permission };
          const nextPages = { ...pagesRef.current, [pageId]: nextPage };
          pagesRef.current = nextPages;
          serverPagesSnapshotRef.current = {
            ...serverPagesSnapshotRef.current,
            [pageId]: {
              ...(serverPagesSnapshotRef.current[pageId] ?? current),
              permission: message.permission,
            },
          };
          cacheServerPages(nextPages);
          setPages(nextPages);
          setNotice(
            message.permission === "edit"
              ? "이 페이지를 편집할 수 있어요"
              : "이 페이지가 보기 전용으로 변경되었습니다.",
          );
          return;
        }
        if (message.type === "access.revoked") {
          leaveUnavailablePage(
            message.message || "이 페이지의 공유 권한이 해제되었습니다.",
          );
          socket.close();
          return;
        }
        if (
          message.type === "page.archived" ||
          message.type === "page.deleted"
        ) {
          leaveUnavailablePage(
            message.type === "page.deleted"
              ? "공유 페이지가 삭제되었습니다."
              : "공유 페이지가 휴지통으로 이동되었습니다.",
          );
          socket.close();
        }
      });
      socket.addEventListener("close", () => {
        if (heartbeatTimer) window.clearInterval(heartbeatTimer);
        heartbeatTimer = null;
        if (realtimeSocketRef.current === socket) {
          realtimeConnectedPageIdRef.current = null;
          setRealtimeParticipants([]);
        }
        if (disposed || currentPageIdRef.current !== pageId) return;
        const delay = Math.min(8_000, 1_000 * 2 ** reconnectAttempt);
        reconnectAttempt += 1;
        realtimeReconnectTimerRef.current = window.setTimeout(connect, delay);
      });
    };

    connect();
    return () => {
      disposed = true;
      flushRealtimeBlockPatch();
      if (heartbeatTimer) window.clearInterval(heartbeatTimer);
      if (realtimeReconnectTimerRef.current)
        window.clearTimeout(realtimeReconnectTimerRef.current);
      realtimeReconnectTimerRef.current = null;
      realtimeSocketRef.current?.close();
      realtimeSocketRef.current = null;
      realtimeConnectedPageIdRef.current = null;
      realtimePresenceBlockRef.current = null;
      realtimePendingBlocksRef.current = null;
      realtimeSentPatchesRef.current.clear();
      realtimeProtectedBlockIdsRef.current.clear();
      realtimeProtectedDeletedBlockIdsRef.current.clear();
      setRealtimeParticipants([]);
    };
  }, [
    authUser?.id,
    currentPageId,
    editor,
    currentPageHasShares,
    publicPageId,
    workspaceSection,
  ]);

  return {
    realtimeParticipants,
    realtimeBlocksTimerRef,
    realtimePendingBlocksRef,
    realtimeSentPatchesRef,
    realtimeProtectedBlockIdsRef,
    realtimeProtectedDeletedBlockIdsRef,
    realtimeSocketIsReady,
    flushRealtimeBlockPatch,
    queueRealtimeBlockPatch,
    sendRealtimePresence,
  };
}
