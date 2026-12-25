import { PageSettingsPanel } from "../page-settings/PageSettingsDialog";
import { useFocusMode } from "./useFocusMode";
import { BlockSelectionToolbar } from "../editor/BlockSelectionToolbar";
import { WritingToolbar } from "../editor/WritingToolbar";
import { useEffect } from "react";
import { BlockNotePopoverScrollOverlays } from "../../BlockNotePopoverScrollOverlays";
import type { LocalAuthUser } from "../../account-store";
import { NodiTooltipLayer } from "../../components/ui/tooltip-layer";
import { DocumentEditor } from "../documents/DocumentEditor";
import { StarterPresetDock } from "../documents/StarterPresetDock";
import { TrashView } from "../documents/TrashView";
import { SharedPagesView } from "../sharing/SharedPagesView";
import { WorkspaceTools } from "./WorkspaceTools";
import { WorkspaceCacheFailure } from "./WorkspaceCacheFailure";
import { WorkspaceDialogs } from "./WorkspaceDialogs";
import { WorkspaceFloatingPanels } from "./WorkspaceFloatingPanels";
import { WorkspaceHeader } from "./WorkspaceHeader";
import { HomeLibrary } from "../home/HomeLibrary";
import { WorkspaceNotice } from "./WorkspaceNotice";
import { WorkspaceSidebar } from "./WorkspaceSidebar";
import { useWorkspaceController } from "./useWorkspaceController";
import { isCollectionSection } from "./workspace-model";

export function Workspace({
  initialAuthUser,
}: {
  initialAuthUser: LocalAuthUser | null;
}) {
  const controller = useWorkspaceController({ initialAuthUser });
  const {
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
    canManageCurrentPageShares,
    commentDisabledReason,
    comments,
    isHomePage,
    overview,
    selectedCommentCount,
    startHomeMemo,
    openHomeTask,
    saveStarterPresets,
  } = controller;
  const { focused, toggleFocus } = useFocusMode(
    documents.currentPageId,
    panels,
  );
  const { compact, setSidebarOpen, workspaceSection } = panels;
  useEffect(() => {
    if (compact || documents.publicPageId) setSidebarOpen(false);
  }, [
    compact,
    documents.currentPageId,
    documents.publicPageId,
    workspaceSection,
    setSidebarOpen,
  ]);

  const drawerOpen =
    compact && panels.sidebarOpen && !documents.publicPageId && !focused;
  // Popovers such as sharing use the editor's existing live region.
  function noticeTarget() {
    if (isAuthenticated && panels.pageSettingsOpen) return "settings";
    if (panels.drawerPageId && documents.pages[panels.drawerPageId])
      return "preview";
    if (isAuthenticated && panels.activeCommentBlockId) return "comment";
    return drawerOpen ? "drawer" : "editor";
  }
  const target = noticeTarget();
  const notice = <WorkspaceNotice {...notices} />;
  const writing = !isCollectionSection(workspaceSection);
  const selecting =
    blockSelection.isBlockSelectionMode &&
    blockSelection.liveSelectedBlockIds.length > 0;
  const dragging =
    blockSelection.isBlockDragging || !!blockSelection.blockSelectionMarquee;
  if (documents.workspaceCacheError)
    return <WorkspaceCacheFailure message={documents.workspaceCacheError} />;

  return (
    <div
      className={`app-shell desk${focused ? " is-focused" : ""}${documents.publicPageId ? " is-public" : ""}`}
      data-theme={theme.appTheme}
      inert={account.authenticating || undefined}
    >
      {!documents.publicPageId && (
        <WorkspaceSidebar
          panels={panels}
          documents={documents}
          account={account}
          navigation={navigation}
          directory={directory}
          inbox={inbox}
          sidebar={sidebar}
          theme={theme}
          panelActions={panelActions}
          creation={creation}
          overview={overview}
          isAuthenticated={isAuthenticated}
        />
      )}
      {drawerOpen && (
        <div
          aria-hidden="true"
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <main
        inert={drawerOpen || undefined}
        className="main-area"
        onPasteCapture={
          writing ? blockSelection.handleWorkspacePasteCapture : undefined
        }
      >
        <WorkspaceHeader
          {...controller}
          focused={focused}
          toggleFocus={toggleFocus}
        />
        <div className="editor-scroll-area">
          {account.authUser && !documents.publicPageId && (
            <WorkspaceTools
              key={account.authUser.id}
              userId={account.authUser.id}
              controller={controller}
            />
          )}
          {workspaceSection === "shared" ? (
            <SharedPagesView
              showCovers={theme.showCovers}
              pages={documents.pages}
              pageShares={documents.pageShares}
              registeredUsers={directory.registeredNodiUsers}
              currentUser={directory.currentNodiUser}
              commentCounts={comments.pageCommentCounts}
              onOpenPage={navigation.openPage}
              onManageShare={(pageId) => {
                navigation.openPage(pageId);
                panelActions.openSharePanel();
              }}
            />
          ) : workspaceSection === "trash" ? (
            <TrashView
              pages={documents.pages}
              folders={documents.folders}
              busyPageId={panels.trashBusyPageId}
              onRestore={(pageId) => void trashActions.restoreTrashPage(pageId)}
              onDeletePermanently={(pageId) =>
                panels.setPendingPermanentPageDeletion(pageId)
              }
              onEmptyTrash={() => panels.setPendingPermanentPageDeletion("all")}
            />
          ) : (
            writing && (
              <DocumentEditor
                panels={panels}
                isHomePage={isHomePage}
                documents={documents}
                blockSelection={blockSelection}
                pageActions={pageActions}
                canEditCurrentPage={canEditCurrentPage}
                metadata={metadata}
                creation={creation}
                startHomeMemo={startHomeMemo}
                homeLibrary={
                  isHomePage &&
                  account.authUser &&
                  !documents.publicPageId &&
                  !focused ? (
                    <HomeLibrary
                      home={currentPage}
                      onOpenTask={openHomeTask}
                      recent={overview.homeRecentPages}
                      favorites={overview.favoritePages}
                      pages={documents.pages}
                      shares={documents.pageShares}
                      userId={account.authUser.id}
                      notifications={inbox.inboxNotifications}
                      onOpenNotification={inbox.openInboxNotification}
                      onOpen={navigation.openPage}
                      onShared={panelActions.openSharedPages}
                      onSearch={panelActions.openWorkspaceSearch}
                    />
                  ) : null
                }
                breadcrumbPages={overview.breadcrumbPages}
                openPage={navigation.openPage}
                openShared={panelActions.openSharedPages}
                onChangeIcon={() => panelActions.openPageSettingsPanel("icon")}
                isAuthenticated={isAuthenticated}
                presetActions={presetActions}
                currentPage={currentPage}
                starter={starter}
                syncState={syncState}
                persistence={persistence}
                editorLifecycle={editorLifecycle}
                comments={comments}
                realtime={realtime}
                account={account}
                draft={draft}
                theme={theme}
              />
            )
          )}
          {target === "editor" && notice}
        </div>
        {writing &&
          canEditCurrentPage &&
          (!focused || (selecting && !dragging)) && (
            <footer className="desk-footer">
              {selecting ? (
                !dragging && (
                  <BlockSelectionToolbar
                    key={currentPage.id}
                    selection={blockSelection}
                    editorContext={panels.editorContextRef.current}
                    onDelete={panels.setPendingBlockDeletion}
                    onComment={
                      isAuthenticated ? comments.openBlockComments : undefined
                    }
                    canComment={canCommentOnCurrentPage}
                    commentCount={selectedCommentCount}
                  />
                )
              ) : (
                <>
                  <div
                    ref={panels.setFormattingTarget}
                    className={`text-tools bn-root bn-mantine ${theme.appTheme}`}
                    data-color-scheme={theme.appTheme}
                    data-mantine-color-scheme={theme.appTheme}
                  />
                  <WritingToolbar
                    key={currentPage.id}
                    editor={editorLifecycle.editor}
                    onSelectBlock={blockSelection.selectCurrentBlock}
                  />
                </>
              )}
            </footer>
          )}
      </main>

      {isAuthenticated && panels.pageSettingsOpen && (
        <PageSettingsPanel
          key={documents.currentPageId}
          closeRef={panels.closePageSettingsRef}
          focused={focused}
          compact={panels.compact}
          notice={target === "settings" && notice}
          onTabChange={panels.setSettingsTab}
          tab={panels.settingsTab}
          title={documents.title}
          canLock={(currentPage.permission ?? "owner") === "owner"}
          showCovers={theme.showCovers}
          onShowCoversChange={theme.changeCoverVisibility}
          coverMotion={theme.coverMotion}
          onCoverMotionChange={theme.changeCoverMotion}
          settings={documents.pageSettings}
          tagOptions={starter.tagOptions}
          onChange={documents.setPageSettings}
          onClose={() => panels.setPageSettingsOpen(false)}
        />
      )}
      <WorkspaceFloatingPanels
        notices={{ [target]: notice }}
        isAuthenticated={isAuthenticated}
        panels={panels}
        documents={documents}
        comments={comments}
        directory={directory}
        canCommentOnCurrentPage={canCommentOnCurrentPage}
        canManageCurrentPageShares={canManageCurrentPageShares}
        commentDisabledReason={commentDisabledReason}
        isHomePage={isHomePage}
        currentPageLink={currentPageLink}
        sharing={sharing}
        pageActions={pageActions}
        sidebar={sidebar}
        navigation={navigation}
        creation={creation}
        theme={theme}
        syncState={syncState}
        draft={draft}
        editorLifecycle={editorLifecycle}
        realtime={realtime}
        blockSelection={blockSelection}
        panelActions={panelActions}
      />

      {!focused &&
        !selecting &&
        isAuthenticated &&
        panels.workspaceSection === "pages" &&
        !isHomePage &&
        starter.starterDockPageId === documents.currentPageId &&
        starter.starterPresets.length > 0 && (
          <StarterPresetDock
            presets={starter.starterPresets}
            selectedId={starter.selectedStarterPreset}
            onSelect={starter.setSelectedStarterPreset}
            onApply={presetActions.startWithSelectedPreset}
          />
        )}

      <BlockNotePopoverScrollOverlays />
      {target === "drawer" && notice}
      <NodiTooltipLayer />
      <WorkspaceDialogs
        isAuthenticated={isAuthenticated}
        panels={panels}
        documents={documents}
        navigation={navigation}
        starter={starter}
        directory={directory}
        theme={theme}
        saveStarterPresets={saveStarterPresets}
        accountActions={accountActions}
        account={account}
        trashActions={trashActions}
        overview={overview}
        blockSelection={blockSelection}
      />
    </div>
  );
}
