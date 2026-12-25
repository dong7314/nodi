import type { PartialBlock } from "@blocknote/core";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { useEffect } from "react";
import type { LocalAuthUser } from "../../account-store";
import {
  persistStoredBlockComments,
  type StoredBlockComments,
} from "../../comment-store";
import {
  pageWithLocalOrder,
  persistStoredFolders,
  persistStoredPages,
  readStoredPages,
  ROOT_PAGE_ID,
  type StoredFolders,
  type StoredPages,
} from "../../page-store";
import {
  mergePageDraft,
  readPageDraft,
  rememberPageDraft,
  restorePageDraft,
  type PageConflict,
} from "../../page-sync";
import { authApi, workspaceApi } from "../../server-api";
import {
  persistStoredPageShares,
  type StoredPageShares,
} from "../../sharing-store";
import {
  persistStarterPresets,
  readStarterPresets,
  type StarterPreset,
} from "../../starter-presets";
import { DEFAULT_TAG_OPTIONS, makeId, type TagOption } from "../../types";
import {
  defaultBlocks,
  legacyStarterBlocks,
} from "../documents/page-bootstrap";
import { folderDepth, pageDepth } from "../documents/page-hierarchy";
import type { PageSettings } from "../page-settings/page-settings";
import type { InboxNotification } from "../workspace/inbox-model";
import type {
  LocalSaveState,
  WorkspaceSection,
} from "../workspace/workspace-model";
import type {
  AppTheme,
  NodiPreferences,
} from "../workspace/workspace-preferences";
import { sameServerValue } from "./page-patch";
import type { PresetSnapshot } from "./useSyncState";
import {
  inboxNotificationFromServer,
  storedCommentFromServer,
  storedFolderFromServer,
  storedHomeFromServer,
  storedPageFromServer,
  storedShareFromServer,
} from "./server-mappers";

type WorkspaceBootstrapOptions = {
  authUser: LocalAuthUser | null;
  publicPageId: string | null;
  serverWorkspaceReadyRef: RefObject<boolean>;
  setInboxNotifications: Dispatch<SetStateAction<InboxNotification[]>>;
  pagesRef: RefObject<StoredPages>;
  currentPageIdRef: RefObject<string>;
  workspaceCacheIsCurrent: () => boolean;
  setPageShares: Dispatch<SetStateAction<StoredPageShares>>;
  foldersRef: RefObject<StoredFolders>;
  serverPagesSnapshotRef: RefObject<StoredPages>;
  editorMetadataRef: RefObject<{
    pageId: string;
    title: string;
    settings: PageSettings;
    archived: boolean;
  }>;
  pageConflictsRef: RefObject<Record<string, PageConflict>>;
  setPageConflicts: Dispatch<SetStateAction<Record<string, PageConflict>>>;
  serverFoldersSnapshotRef: RefObject<StoredFolders>;
  setPages: Dispatch<SetStateAction<StoredPages>>;
  setFolders: Dispatch<SetStateAction<StoredFolders>>;
  setBlockComments: Dispatch<SetStateAction<StoredBlockComments>>;
  setServerDirectoryUsers: Dispatch<SetStateAction<LocalAuthUser[]>>;
  serverPresetsSnapshotRef: RefObject<PresetSnapshot>;
  setStarterPresets: Dispatch<SetStateAction<StarterPreset[]>>;
  setTagOptions: Dispatch<SetStateAction<TagOption[]>>;
  serverPreferencesRef: RefObject<NodiPreferences>;
  serverPreferencesRevisionRef: RefObject<number | undefined>;
  serverThemeSnapshotRef: RefObject<AppTheme | null>;
  setAppTheme: Dispatch<SetStateAction<AppTheme>>;
  appTheme: AppTheme;
  serverPreferencesReadyRef: RefObject<boolean>;
  linkedPageId: string | null;
  setCurrentPageId: Dispatch<SetStateAction<string>>;
  setWorkspaceSection: Dispatch<SetStateAction<WorkspaceSection>>;
  setTitle: Dispatch<SetStateAction<string>>;
  setPageSettings: Dispatch<SetStateAction<PageSettings>>;
  setIsArchived: Dispatch<SetStateAction<boolean>>;
  loadEditorPage: (
    pageId: string,
    blocks: PartialBlock[],
    options?: { focusTitle?: boolean; resetView?: boolean },
  ) => void;
  setLocalSaveState: Dispatch<SetStateAction<LocalSaveState>>;
  setNotice: Dispatch<SetStateAction<string | null>>;
};

export function useWorkspaceBootstrap({
  authUser,
  publicPageId,
  serverWorkspaceReadyRef,
  setInboxNotifications,
  pagesRef,
  currentPageIdRef,
  workspaceCacheIsCurrent,
  setPageShares,
  foldersRef,
  serverPagesSnapshotRef,
  editorMetadataRef,
  pageConflictsRef,
  setPageConflicts,
  serverFoldersSnapshotRef,
  setPages,
  setFolders,
  setBlockComments,
  setServerDirectoryUsers,
  serverPresetsSnapshotRef,
  setStarterPresets,
  setTagOptions,
  serverPreferencesRef,
  serverPreferencesRevisionRef,
  serverThemeSnapshotRef,
  setAppTheme,
  appTheme,
  serverPreferencesReadyRef,
  linkedPageId,
  setCurrentPageId,
  setWorkspaceSection,
  setTitle,
  setPageSettings,
  setIsArchived,
  loadEditorPage,
  setLocalSaveState,
  setNotice,
}: WorkspaceBootstrapOptions) {
  useEffect(() => {
    if (!authUser || publicPageId) {
      serverWorkspaceReadyRef.current = false;
      setInboxNotifications([]);
      return;
    }
    let active = true;
    const bootstrapPages = pagesRef.current;
    const bootstrapPageId = currentPageIdRef.current;
    serverWorkspaceReadyRef.current = false;
    setInboxNotifications([]);

    // The sidebar share badge should not wait for the rest of the workspace
    // bootstrap (guest migration, presets, tags, directory, and comments).
    // Reuse this request in the full bootstrap below so signing in does not
    // issue a duplicate /shares request.
    const serverSharesPromise = workspaceApi.listAllShares();
    void serverSharesPromise
      .then((serverShares) => {
        if (!active || !workspaceCacheIsCurrent()) return;
        const nextPageShares = Object.fromEntries(
          serverShares.map((share) => [
            share.pageId,
            storedShareFromServer(share),
          ]),
        ) as StoredPageShares;
        persistStoredPageShares(nextPageShares);
        setPageShares(nextPageShares);
      })
      .catch(() => {
        // The full bootstrap reports the request failure through its existing
        // error path. Keep the cached badge visible in the meantime.
      });

    void (async () => {
      try {
        const migrationKey = `nodi:guest-workspace-migrated:${authUser.id}:v1`;
        if (!window.localStorage.getItem(migrationKey)) {
          const localPages = pagesRef.current;
          const localFolders = foldersRef.current;
          const guestPages = Object.values(localPages).filter(
            (page) => page.id !== ROOT_PAGE_ID && !page.ownerId,
          );
          const requiredFolderIds = new Set<string>();
          guestPages.forEach((page) => {
            let folderId = page.folderId;
            while (
              folderId &&
              localFolders[folderId] &&
              !requiredFolderIds.has(folderId)
            ) {
              requiredFolderIds.add(folderId);
              folderId = localFolders[folderId].parentId;
            }
          });
          const folderIdMap = new Map(
            Array.from(requiredFolderIds).map((folderId) => [
              folderId,
              makeId("folder-import"),
            ]),
          );
          const pageIdMap = new Map(
            guestPages.map((page) => [page.id, makeId("page-import")]),
          );
          const foldersToImport = Array.from(requiredFolderIds)
            .map((folderId) => localFolders[folderId])
            .filter(Boolean)
            .sort(
              (left, right) =>
                folderDepth(localFolders, left) -
                folderDepth(localFolders, right),
            );
          for (const folder of foldersToImport) {
            await workspaceApi.createFolder({
              ...folder,
              id: folderIdMap.get(folder.id)!,
              parentId: folder.parentId
                ? (folderIdMap.get(folder.parentId) ?? null)
                : null,
            });
          }
          const pagesToImport = [...guestPages].sort(
            (left, right) =>
              pageDepth(localPages, left) - pageDepth(localPages, right),
          );
          for (const page of pagesToImport) {
            await workspaceApi.createPage({
              ...page,
              id: pageIdMap.get(page.id)!,
              parentId: page.parentId
                ? (pageIdMap.get(page.parentId) ?? null)
                : null,
              folderId: page.folderId
                ? (folderIdMap.get(page.folderId) ?? null)
                : null,
              title: page.title || "가져온 게스트 페이지",
              archived: false,
              favoritedAt: null,
              ownerId: undefined,
              permission: undefined,
              revision: undefined,
            });
          }
          const guestHome = localPages[ROOT_PAGE_ID];
          if (
            guestHome &&
            !guestHome.ownerId &&
            !sameServerValue(guestHome.blocks, defaultBlocks) &&
            !sameServerValue(guestHome.blocks, legacyStarterBlocks)
          ) {
            await workspaceApi.createPage({
              ...guestHome,
              id: makeId("page-import"),
              parentId: null,
              folderId: null,
              order: Math.max(0, ...guestPages.map((page) => page.order)) + 1,
              title: "가져온 게스트 메모",
              settings: { ...guestHome.settings, publicAccess: false },
              archived: false,
              favoritedAt: null,
              ownerId: undefined,
              permission: undefined,
              revision: undefined,
            });
          }
          window.localStorage.setItem(migrationKey, new Date().toISOString());
        }

        const [
          home,
          details,
          serverFolders,
          directoryUsers,
          serverNotifications,
          serverPreferences,
          existingServerPresets,
          existingServerTags,
          serverShares,
          serverComments,
        ] = await Promise.all([
          workspaceApi.getHome(),
          workspaceApi.listPages(true, true),
          workspaceApi.listFolders(),
          authApi.searchUsers(""),
          workspaceApi.notifications(),
          workspaceApi.getPreferences<NodiPreferences>(),
          workspaceApi.listPresets(),
          workspaceApi.listTags(),
          serverSharesPromise,
          workspaceApi.listAllComments(),
        ]);
        const serverPresets =
          existingServerPresets.length > 0
            ? existingServerPresets
            : await Promise.all(
                readStarterPresets().map((preset, index) =>
                  workspaceApi.createPreset(preset, index),
                ),
              );
        const serverTags =
          existingServerTags.length > 0
            ? existingServerTags
            : await Promise.all(
                DEFAULT_TAG_OPTIONS.map((tag, index) =>
                  workspaceApi.createTag(tag, index),
                ),
              );
        if (!active || !workspaceCacheIsCurrent()) return;

        let cacheWriteFailed = false;
        const cache = (write: () => void) => {
          try {
            write();
          } catch {
            cacheWriteFailed = true;
          }
        };
        const backupKey = `nodi:local-workspace-backup:${authUser.id}`;
        if (!window.localStorage.getItem(backupKey)) {
          cache(() =>
            window.localStorage.setItem(
              backupKey,
              JSON.stringify({
                pages: pagesRef.current,
                folders: foldersRef.current,
                savedAt: new Date().toISOString(),
              }),
            ),
          );
        }

        const nextPages: StoredPages = {
          [ROOT_PAGE_ID]: storedHomeFromServer(home),
        };
        details.forEach((page) => {
          nextPages[page.id] = storedPageFromServer(page);
        });
        // The websocket can complete a save while this initial list is in
        // flight. Never replace an already observed newer server revision.
        for (const [id, received] of Object.entries(nextPages)) {
          const observed = serverPagesSnapshotRef.current[id];
          if ((observed?.revision ?? 0) > (received.revision ?? 0))
            nextPages[id] = observed;
        }
        const serverPages = { ...nextPages };
        const conflicts: Record<string, PageConflict> = {};
        const persistedPages = readStoredPages();
        for (const [id, remote] of Object.entries(serverPages)) {
          const draft = readPageDraft(id);
          const initial = bootstrapPages[id];
          const cached = pagesRef.current[id];
          if (!cached || (!initial && !draft)) continue;
          const metadata = editorMetadataRef.current;
          const orderedCached = pageWithLocalOrder(cached);
          let local =
            metadata.pageId === id
              ? {
                  ...orderedCached,
                  title: metadata.title,
                  settings: metadata.settings,
                  archived: metadata.archived,
                }
              : orderedCached;
          // Another tab may have saved a newer draft while this list request
          // was pending. Read its contents as well as its merge base before
          // replacing either the journal or the aggregate cache.
          const recovered = restorePageDraft(
            persistedPages?.[id] ?? orderedCached,
          );
          if (
            initial &&
            (!recovered.ownerId || recovered.ownerId === remote.ownerId) &&
            (recovered.localWriteOrder ?? 0) > (initial.localWriteOrder ?? 0)
          ) {
            const localIsNewer =
              (local.localWriteOrder ?? 0) > (recovered.localWriteOrder ?? 0);
            const newer = localIsNewer ? local : recovered;
            const older = localIsNewer ? recovered : local;
            // Local snapshots use write order for overlapping fields, while
            // independent edits made in either tab are retained.
            local = {
              ...mergePageDraft(initial, newer, older).page,
              localWriteOrder: newer.localWriteOrder,
            };
          }
          const base = draft?.base ?? initial;
          const merged = mergePageDraft(base, local, remote);
          nextPages[id] = merged.page;
          if (merged.conflicts.length) conflicts[id] = { base, remote };
          rememberPageDraft(
            merged.page,
            merged.conflicts.length ? base : remote,
          );
        }
        for (const local of Object.values(pagesRef.current)) {
          // Reload may happen before a new page's first debounced POST. A
          // missing unacknowledged creation is still a draft, not a deletion.
          const pendingCreation =
            local.id !== ROOT_PAGE_ID &&
            local.revision === undefined &&
            (local.ownerId === authUser.id || local.permission === "edit");
          if (
            (!bootstrapPages[local.id] || pendingCreation) &&
            !nextPages[local.id]
          )
            nextPages[local.id] = local;
        }
        pageConflictsRef.current = conflicts;
        setPageConflicts(conflicts);
        const nextFolders = Object.fromEntries(
          serverFolders.map((folder) => [
            folder.id,
            storedFolderFromServer(folder),
          ]),
        ) as StoredFolders;

        const displayedPage = pagesRef.current[currentPageIdRef.current];
        serverPagesSnapshotRef.current = serverPages;
        serverFoldersSnapshotRef.current = nextFolders;
        pagesRef.current = nextPages;
        foldersRef.current = nextFolders;
        // Disk failure cannot leave refs at the new server revision while the
        // editor still displays the old version. Complete the in-memory load
        // and permit server saves independently of this optional cache copy.
        cache(() => persistStoredPages(nextPages));
        cache(() => persistStoredFolders(nextFolders));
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
        cache(() => persistStoredPageShares(nextPageShares));
        cache(() => persistStoredBlockComments(nextBlockComments));
        setPages(nextPages);
        setFolders(nextFolders);
        setPageShares(nextPageShares);
        setBlockComments(nextBlockComments);
        setServerDirectoryUsers([
          ...new Map(
            [
              ...directoryUsers,
              ...serverShares.flatMap((share) => [
                share.owner,
                ...share.members.map((member) => member.user),
              ]),
            ].map((user) => [user.id, user]),
          ).values(),
        ]);
        setInboxNotifications(
          serverNotifications.map(inboxNotificationFromServer),
        );
        const nextPresets = serverPresets.map(
          ({ id, name, icon, pageTitle, blocks, sourceFileName }) => ({
            id,
            name,
            icon,
            pageTitle,
            blocks,
            sourceFileName,
          }),
        );
        serverPresetsSnapshotRef.current = new Map(
          nextPresets.map((preset, index) => [
            preset.id,
            { preset, orderIndex: serverPresets[index].orderIndex ?? index },
          ]),
        );
        setStarterPresets(nextPresets);
        cache(() => persistStarterPresets(nextPresets));
        setTagOptions(
          serverTags.map(({ id, name, color }) => ({ id, name, color })),
        );
        serverPreferencesRef.current = serverPreferences.preferences;
        serverPreferencesRevisionRef.current = serverPreferences.revision;
        const preferredTheme = serverPreferences.preferences.theme;
        if (preferredTheme === "light" || preferredTheme === "dark") {
          serverThemeSnapshotRef.current = preferredTheme;
          setAppTheme(preferredTheme);
        } else {
          serverThemeSnapshotRef.current = appTheme;
        }
        serverPreferencesReadyRef.current = true;

        const requestedPageId =
          currentPageIdRef.current !== bootstrapPageId
            ? currentPageIdRef.current
            : (linkedPageId ?? currentPageIdRef.current);
        const nextPageId = nextPages[requestedPageId]
          ? requestedPageId
          : ROOT_PAGE_ID;
        const nextPage = nextPages[nextPageId];
        const replaceDocument =
          currentPageIdRef.current !== nextPageId ||
          !sameServerValue(displayedPage?.blocks, nextPage.blocks);
        currentPageIdRef.current = nextPageId;
        setCurrentPageId(nextPageId);
        // A user may have opened a collection while the initial fetch ran.
        setWorkspaceSection((current) =>
          current === "assistant" || current === "presets"
            ? current
            : nextPageId !== ROOT_PAGE_ID &&
                (nextPage.permission ?? "owner") !== "owner"
              ? "shared-page"
              : "pages",
        );
        setTitle(nextPage.title);
        setPageSettings(nextPage.settings);
        setIsArchived(nextPage.archived);
        if (replaceDocument) loadEditorPage(nextPageId, nextPage.blocks);
        serverWorkspaceReadyRef.current = true;
        setLocalSaveState(
          cacheWriteFailed || Object.keys(conflicts).length ? "error" : "saved",
        );
        if (cacheWriteFailed)
          setNotice(
            "로컬 저장 공간이 부족하거나 사용할 수 없어요. 최신 서버 내용은 불러왔어요.",
          );
      } catch (error) {
        if (!active) return;
        serverWorkspaceReadyRef.current = false;
        serverPreferencesReadyRef.current = false;
        setNotice(
          error instanceof Error
            ? error.message
            : "서버 작업 공간을 불러오지 못했어요",
        );
      }
    })();

    return () => {
      active = false;
      serverWorkspaceReadyRef.current = false;
      serverPreferencesReadyRef.current = false;
    };
  }, [authUser?.id, linkedPageId, publicPageId]);
}
