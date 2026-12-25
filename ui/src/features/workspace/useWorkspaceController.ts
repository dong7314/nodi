import { useEffect, useLayoutEffect } from "react";
import { isCollectionSection } from "./workspace-model";
import type { LocalAuthUser } from "../../account-store";
import { ROOT_PAGE_ID } from "../../page-store";
import { createAccountActions } from "../account/account-actions";
import { useAccountState } from "../account/useAccountState";
import { useAccountSynchronization } from "../account/useAccountSynchronization";
import { createBlockCommentController } from "../comments/block-comment-controller";
import { createPageActions } from "../documents/page-actions";
import { createPageCreation } from "../documents/page-creation";
import { createPageDraft } from "../documents/page-draft";
import { getPageLink } from "../documents/page-hierarchy";
import { createStarterPresetActions } from "../documents/starter-preset-actions";
import { createStarterPresetPersistence } from "../documents/starter-preset-persistence";
import { createTrashActions } from "../documents/trash-actions";
import { usePageMetadata } from "../documents/usePageMetadata";
import { usePageNavigation } from "../documents/usePageNavigation";
import { usePagePreviewNavigation } from "../documents/usePagePreviewNavigation";
import { useStarterPresets } from "../documents/useStarterPresets";
import { connectEditorUploadCompletion } from "../editor/editor-upload-completion";
import { useBlockSelection } from "../editor/useBlockSelection";
import { useEditorPermissions } from "../editor/useEditorPermissions";
import { useWorkspaceEditor } from "../editor/useWorkspaceEditor";
import { startWriting, type HomeWritingAction } from "../home/home-writing";
import { revealTask, type HomeTask } from "../home/home-tasks";
import { createPageShareActions } from "../sharing/page-share-actions";
import { createSharedPageRefresh } from "../sharing/shared-page-refresh";
import { useSharingDirectory } from "../sharing/useSharingDirectory";
import { createPagePersistence } from "../sync/page-persistence";
import { useFolderAutosave } from "../sync/useFolderAutosave";
import { usePageAutosave } from "../sync/usePageAutosave";
import { usePageRealtime } from "../sync/usePageRealtime";
import { usePageRevalidation } from "../sync/usePageRevalidation";
import { usePreferenceSync } from "../sync/usePreferenceSync";
import { usePublicPage } from "../sync/usePublicPage";
import { useSyncState } from "../sync/useSyncState";
import { useWorkspaceBootstrap } from "../sync/useWorkspaceBootstrap";
import { useInbox } from "./useInbox";
import { useSidebarNavigation } from "./useSidebarNavigation";
import { useWorkspaceDismissal } from "./useWorkspaceDismissal";
import { useWorkspaceNotices } from "./useWorkspaceNotices";
import { useWorkspaceOverview } from "./useWorkspaceOverview";
import { useWorkspacePanels } from "./useWorkspacePanels";
import { useWorkspaceShortcuts } from "./useWorkspaceShortcuts";
import { useWorkspaceState } from "./useWorkspaceState";
import { useWorkspaceTheme } from "./useWorkspaceTheme";
import { createWorkspaceCacheController } from "./workspace-cache-controller";
import { createWorkspacePanelActions } from "./workspace-panel-actions";

type WorkspaceControllerOptions = {
  initialAuthUser: LocalAuthUser | null;
};

export function useWorkspaceController({
  initialAuthUser,
}: WorkspaceControllerOptions) {
  const documents = useWorkspaceState({
    initialAuthUser,
  });

  const account = useAccountState({
    initialAuthUser,
  });

  const syncState = useSyncState({
    ...documents,
  });

  const panels = useWorkspacePanels();

  const theme = useWorkspaceTheme();

  const notices = useWorkspaceNotices();

  const starter = useStarterPresets();
  const { presetApplyVersionRef } = starter;
  useLayoutEffect(() => {
    return () => {
      presetApplyVersionRef.current += 1;
    };
  }, [panels.workspaceSection, presetApplyVersionRef]);

  const editorLifecycle = useWorkspaceEditor({
    ...documents,
    ...syncState,
    currentPageIsEditable: (...args) => currentPageIsEditable(...args),
    titleInputRef: panels.titleInputRef,
  });

  useEffect(
    () => () => {
      if (syncState.localSaveStateTimerRef.current)
        window.clearTimeout(syncState.localSaveStateTimerRef.current);
      if (realtime.realtimeBlocksTimerRef.current)
        window.clearTimeout(realtime.realtimeBlocksTimerRef.current);
    },
    [],
  );

  useAccountSynchronization({
    ...account,
    ...documents,
    initialAuthUser,
    updatePage: (...args) => draft.updatePage(...args),
    serverWorkspaceReadyRef: syncState.serverWorkspaceReadyRef,
  });

  usePublicPage({
    ...documents,
    ...syncState,
    ...panels,
    ...editorLifecycle,
    setNotice: notices.setNotice,
  });

  const cache = createWorkspaceCacheController({
    ...documents,
    ...syncState,
    authUser: account.authUser,
    setNotice: notices.setNotice,
  });

  const persistence = createPagePersistence({
    ...syncState,
    ...documents,
    ...cache,
    ...editorLifecycle,
    realtimeSocketIsReady: (...args) => realtime.realtimeSocketIsReady(...args),
    flushRealtimeBlockPatch: (...args) =>
      realtime.flushRealtimeBlockPatch(...args),
    setNotice: notices.setNotice,
    authUser: account.authUser,
  });

  const currentPageIsEditable = () => {
    const page = documents.pagesRef.current[documents.currentPageIdRef.current];
    return Boolean(
      page &&
        page.permission !== "view" &&
        !page.settings.lockPage &&
        !documents.publicPageId &&
        documents.workspaceCacheIsCurrent() &&
        !account.loggingOutRef.current &&
        !account.authenticatingRef.current &&
        !documents.workspaceCacheError,
    );
  };

  useWorkspaceBootstrap({
    ...account,
    ...documents,
    ...syncState,
    ...starter,
    ...theme,
    setInboxNotifications: (...args) => inbox.setInboxNotifications(...args),
    setWorkspaceSection: panels.setWorkspaceSection,
    loadEditorPage: editorLifecycle.loadEditorPage,
    setNotice: notices.setNotice,
  });

  const inbox = useInbox({
    ...documents,
    openPage: (pageId, options) =>
      syncState.openPageRef.current(pageId, options),
    authUser: account.authUser,
    setNotice: notices.setNotice,
    serverPagesSnapshotRef: syncState.serverPagesSnapshotRef,
  });

  usePreferenceSync({
    ...syncState,
    authUser: account.authUser,
    appTheme: theme.appTheme,
    enqueueServerMutation: persistence.enqueueServerMutation,
  });

  useFolderAutosave({
    ...syncState,
    authUser: account.authUser,
    folders: documents.folders,
    enqueueServerMutation: persistence.enqueueServerMutation,
  });

  usePageAutosave({
    ...syncState,
    ...persistence,
    ...documents,
    authUser: account.authUser,
  });

  const draft = createPageDraft({
    ...documents,
    ...syncState,
    commitPages: cache.commitPages,
    authUser: account.authUser,
    editor: editorLifecycle.editor,
    syncPageImmediately: persistence.syncPageImmediately,
  });

  connectEditorUploadCompletion({
    ...syncState,
    ...documents,
    editor: editorLifecycle.editor,
    updatePage: draft.updatePage,
  });

  const accountActions = createAccountActions({
    ...account,
    ...documents,
    ...syncState,
    ...draft,
    flushRealtimeBlockPatch: (...args) =>
      realtime.flushRealtimeBlockPatch(...args),
    setNotice: notices.setNotice,
    currentPageDraft: persistence.currentPageDraft,
    editor: editorLifecycle.editor,
    presetApplyVersionRef: starter.presetApplyVersionRef,
  });

  // Collection views unmount the editor. Its old draft may now be older
  // than the copy in the workspace, especially after a shared-page refresh.
  const saveVisibleDocument: typeof draft.saveDocument = (options) => {
    if (!isCollectionSection(panels.workspaceSection))
      draft.saveDocument(options);
  };
  const panelActions = createWorkspacePanelActions({
    ...account,
    ...panels,
    ...documents,
    setSidebarContextMenu: (...args) => sidebar.setSidebarContextMenu(...args),
    setSidebarCreateMenuOpen: (...args) =>
      sidebar.setSidebarCreateMenuOpen(...args),
    setBlockSelectionActionMenu: (...args) =>
      blockSelection.setBlockSelectionActionMenu(...args),
    refreshSharedPages: (...args) => sharedRefresh.refreshSharedPages(...args),
    resetPageSelection: () => resetPageSelection(),
    saveDocument: saveVisibleDocument,
    setInboxOpen: inbox.setInboxOpen,
    serverMutationQueueRef: syncState.serverMutationQueueRef,
    setNotice: notices.setNotice,
  });

  const metadata = usePageMetadata({
    ...documents,
    editorPageIdRef: syncState.editorPageIdRef,
    updatePage: draft.updatePage,
  });

  const navigation = usePageNavigation({
    ...starter,
    ...documents,
    ...panels,
    ...syncState,
    flushRealtimeBlockPatch: (...args) =>
      realtime.flushRealtimeBlockPatch(...args),
    resetPageSelection: (...args) => resetPageSelection(...args),
    setInboxOpen: inbox.setInboxOpen,
    saveDocument: saveVisibleDocument,
    setNotice: notices.setNotice,
    loadEditorPage: editorLifecycle.loadEditorPage,
  });

  usePageRevalidation({
    ...documents,
    ...syncState,
    ...editorLifecycle,
    authUser: account.authUser,
    currentPageDraft: persistence.currentPageDraft,
    cacheServerPages: cache.cacheServerPages,
    setNotice: notices.setNotice,
  });

  const realtime = usePageRealtime({
    ...documents,
    ...syncState,
    ...panels,
    ...persistence,
    ...editorLifecycle,
    currentPageIsEditable,
    authUser: account.authUser,
    cacheServerPages: cache.cacheServerPages,
    setNotice: notices.setNotice,
  });

  const sharedRefresh = createSharedPageRefresh({
    ...syncState,
    ...documents,
    ...editorLifecycle,
    authUser: account.authUser,
    currentPageDraft: persistence.currentPageDraft,
    cacheServerPages: cache.cacheServerPages,
    setNotice: notices.setNotice,
  });

  const trashActions = createTrashActions({
    ...documents,
    ...panels,
    ...syncState,
    ...cache,
    setSidebarContextMenu: (...args) => sidebar.setSidebarContextMenu(...args),
    authUser: account.authUser,
    setNotice: notices.setNotice,
    editor: editorLifecycle.editor,
    openPage: navigation.openPage,
  });

  const creation = createPageCreation({
    ...documents,
    ...cache,
    ...panels,
    ...starter,
    loggingOutRef: account.loggingOutRef,
    authenticatingRef: account.authenticatingRef,
    setSidebarCreateMenuOpen: (...args) =>
      sidebar.setSidebarCreateMenuOpen(...args),
    setNotice: notices.setNotice,
    editor: editorLifecycle.editor,
    authUser: account.authUser,
    openPage: navigation.openPage,
  });

  usePagePreviewNavigation({
    ...documents,
    ...panels,
    authUser: account.authUser,
    serverPagesSnapshotRef: syncState.serverPagesSnapshotRef,
    cacheServerPages: cache.cacheServerPages,
    refreshInbox: inbox.refreshInbox,
    setNotice: notices.setNotice,
  });

  useWorkspaceShortcuts({
    openWorkspaceSearch: panelActions.openWorkspaceSearch,
    setSidebarOpen: panels.setSidebarOpen,
    saveDocument: saveVisibleDocument,
  });

  useWorkspaceDismissal({
    ...panels,
    ...inbox,
  });

  const presetActions = createStarterPresetActions({
    ...starter,
    ...documents,
    currentPageIsEditable,
    editorLoadVersionRef: syncState.editorLoadVersionRef,
    editor: editorLifecycle.editor,
    titleInputRef: panels.titleInputRef,
    authUser: account.authUser,
    setNotice: notices.setNotice,
  });

  const pageActions = createPageActions({
    ...documents,
    ...account,
    editor: editorLifecycle.editor,
    setNotice: notices.setNotice,
    setRightPanel: panels.setRightPanel,
    commitPages: cache.commitPages,
  });

  const sidebar = useSidebarNavigation({
    accountId: account.authUser?.id ?? null,
    ...documents,
    ...cache,
    setNotice: notices.setNotice,
    updatePage: draft.updatePage,
    openPage: navigation.openPage,
    setContextMenu: panels.setContextMenu,
  });

  const blockSelection = useBlockSelection({
    ...panels,
    ...realtime,
    ...documents,
    currentPageIsEditable,
    editor: editorLifecycle.editor,
    setNotice: notices.setNotice,
    commitBlockComments: cache.commitBlockComments,
    authUser: account.authUser,
  });

  const resetPageSelection = () => {
    blockSelection.blockSelectionModeRef.current = false;
    blockSelection.blockSelectionAnchorRef.current = null;
    blockSelection.selectedBlockIdsRef.current = [];
    blockSelection.setIsBlockSelectionMode(false);
    blockSelection.setSelectedBlockIds([]);
    blockSelection.setBlockSelectionActionMenu(null);
    blockSelection.setBlockSelectionMarquee(null);
  };

  const currentPage =
    documents.pages[documents.currentPageId] ?? documents.rootPage;
  const canEditCurrentPage =
    currentPage.permission !== "view" &&
    !documents.pageSettings.lockPage &&
    !documents.publicPageId &&
    !account.loggingOut &&
    !account.authenticating &&
    !documents.workspaceCacheError;

  useEditorPermissions({
    ...realtime,
    ...blockSelection,
    ...panels,
    canEditCurrentPage,
    editor: editorLifecycle.editor,
    currentPageId: documents.currentPageId,
  });

  const currentPageLink = getPageLink(
    documents.currentPageId,
    Boolean(documents.pageSettings.publicAccess),
  );
  const isAuthenticated = Boolean(account.authUser);

  const directory = useSharingDirectory({
    ...account,
  });

  const sharing = createPageShareActions({
    ...account,
    setRightPanel: panels.setRightPanel,
    setNotice: notices.setNotice,
    registeredNodiUsers: directory.registeredNodiUsers,
    pagesRef: documents.pagesRef,
    commitPageShares: cache.commitPageShares,
    refreshInbox: inbox.refreshInbox,
    setLocalSaveState: syncState.setLocalSaveState,
  });
  const currentPageShare = documents.pageShares[documents.currentPageId];
  const isCurrentPageOwner =
    !currentPageShare ||
    currentPageShare.ownerId === directory.currentNodiUser.id;
  const isInvitedNodiMember = Boolean(
    currentPageShare?.members.some(
      (member) => member.userId === directory.currentNodiUser.id,
    ),
  );
  const isSharedWithNodiMember = Boolean(currentPageShare?.members.length);
  const canCommentOnCurrentPage = Boolean(
    isAuthenticated &&
      currentPageShare &&
      ((isCurrentPageOwner && isSharedWithNodiMember) || isInvitedNodiMember),
  );
  const commentDisabledReason = isCurrentPageOwner
    ? "Nodi 회원에게 페이지를 공유하면 댓글을 작성할 수 있어요."
    : "이 페이지에 초대된 Nodi 회원만 댓글을 작성할 수 있어요.";

  const comments = createBlockCommentController({
    ...documents,
    ...panels,
    canCommentOnCurrentPage,
    commentDisabledReason,
    editor: editorLifecycle.editor,
    setNotice: notices.setNotice,
    setBlockSelectionActionMenu: blockSelection.setBlockSelectionActionMenu,
    currentNodiUser: directory.currentNodiUser,
    commitBlockComments: cache.commitBlockComments,
    authUser: account.authUser,
    setLocalSaveState: syncState.setLocalSaveState,
  });

  const isHomePage =
    isAuthenticated && documents.currentPageId === ROOT_PAGE_ID;
  const isFavorite = !isHomePage && Boolean(currentPage.favoritedAt);
  const canManageCurrentPageShares =
    !isHomePage && (currentPage.permission ?? "owner") === "owner";

  const overview = useWorkspaceOverview({
    ...documents,
    currentPage,
    currentNodiUser: directory.currentNodiUser,
  });
  const selectedCommentThread =
    blockSelection.liveSelectedBlockIds.length === 1
      ? comments.currentPageCommentThreads.find(
          (thread) => thread.blockId === blockSelection.liveSelectedBlockIds[0],
        )
      : undefined;
  const selectedCommentCount = selectedCommentThread?.messages.length ?? 0;
  const startHomeMemo = (action: HomeWritingAction = "write") => {
    if (
      documents.currentPageIdRef.current !== ROOT_PAGE_ID ||
      syncState.editorPageIdRef.current !== ROOT_PAGE_ID ||
      syncState.loadingPageRef.current ||
      !currentPageIsEditable()
    )
      return;
    blockSelection.clearBlockSelection();
    startWriting(editorLifecycle.editor, action);
  };

  const openHomeTask = (task: HomeTask) => {
    if (task.pageId !== ROOT_PAGE_ID)
      navigation.openPage(task.pageId, { focusTitle: false });
    const version = syncState.editorLoadVersionRef.current;
    window.requestAnimationFrame(() => {
      const container = panels.editorContextRef.current;
      if (
        container &&
        version === syncState.editorLoadVersionRef.current &&
        task.pageId === documents.currentPageIdRef.current &&
        task.pageId === syncState.editorPageIdRef.current
      )
        revealTask(container, task);
    });
  };

  const { saveStarterPresets } = createStarterPresetPersistence({
    starter,
    account,
    persistence,
    syncState,
    notices,
  });

  return {
    documents,
    account,
    syncState,
    panels,
    theme,
    notices,
    starter,
    editorLifecycle,
    persistence,
    inbox,
    draft,
    accountActions,
    panelActions,
    metadata,
    navigation,
    realtime,
    trashActions,
    creation,
    presetActions,
    pageActions,
    sidebar,
    blockSelection,
    currentPage,
    canEditCurrentPage,
    currentPageLink,
    isAuthenticated,
    directory,
    sharing,
    canCommentOnCurrentPage,
    commentDisabledReason,
    comments,
    isHomePage,
    isFavorite,
    canManageCurrentPageShares,
    overview,
    selectedCommentCount,
    startHomeMemo,
    openHomeTask,
    saveStarterPresets,
  } as const;
}
