import type { ReactNode } from "react";
import { BlockCommentPanel } from "../../BlockCommentPanel";
import { ROOT_PAGE_ID } from "../../page-store";
import type { createBlockCommentController } from "../comments/block-comment-controller";
import { PagePreviewDrawer } from "../documents/PagePreviewDrawer";
import { QuickActionPanel } from "../documents/QuickActionPanel";
import type { createPageActions } from "../documents/page-actions";
import type { createPageCreation } from "../documents/page-creation";
import type { createPageDraft } from "../documents/page-draft";
import type { usePageNavigation } from "../documents/usePageNavigation";
import { NodiContextMenu } from "../editor/NodiContextMenu";
import type { BlockSelectionController } from "../editor/useBlockSelection";
import type { useWorkspaceEditor } from "../editor/useWorkspaceEditor";
import { PageSharePanel } from "../sharing/PageSharePanel";
import type { createPageShareActions } from "../sharing/page-share-actions";
import type { useSharingDirectory } from "../sharing/useSharingDirectory";
import type { usePageRealtime } from "../sync/usePageRealtime";
import type { useSyncState } from "../sync/useSyncState";
import { SidebarItemContextMenu } from "./SidebarItemContextMenu";
import type { useSidebarNavigation } from "./useSidebarNavigation";
import type { useWorkspacePanels } from "./useWorkspacePanels";
import type { useWorkspaceState } from "./useWorkspaceState";
import type { useWorkspaceTheme } from "./useWorkspaceTheme";
import type { createWorkspacePanelActions } from "./workspace-panel-actions";

type WorkspaceFloatingPanelsProps = {
  notices: Partial<Record<"preview" | "comment", ReactNode>>;
  isAuthenticated: boolean;
  panels: ReturnType<typeof useWorkspacePanels>;
  documents: ReturnType<typeof useWorkspaceState>;
  comments: ReturnType<typeof createBlockCommentController>;
  directory: ReturnType<typeof useSharingDirectory>;
  canCommentOnCurrentPage: boolean;
  canManageCurrentPageShares: boolean;
  commentDisabledReason:
    | "Nodi 회원에게 페이지를 공유하면 댓글을 작성할 수 있어요."
    | "이 페이지에 초대된 Nodi 회원만 댓글을 작성할 수 있어요.";
  isHomePage: boolean;
  currentPageLink: string;
  sharing: ReturnType<typeof createPageShareActions>;
  pageActions: ReturnType<typeof createPageActions>;
  sidebar: ReturnType<typeof useSidebarNavigation>;
  navigation: ReturnType<typeof usePageNavigation>;
  creation: ReturnType<typeof createPageCreation>;
  theme: ReturnType<typeof useWorkspaceTheme>;
  syncState: ReturnType<typeof useSyncState>;
  draft: ReturnType<typeof createPageDraft>;
  editorLifecycle: ReturnType<typeof useWorkspaceEditor>;
  realtime: ReturnType<typeof usePageRealtime>;
  blockSelection: BlockSelectionController;
  panelActions: ReturnType<typeof createWorkspacePanelActions>;
};

export function WorkspaceFloatingPanels({
  notices,
  isAuthenticated,
  panels,
  documents,
  comments,
  directory,
  canCommentOnCurrentPage,
  canManageCurrentPageShares,
  commentDisabledReason,
  isHomePage,
  currentPageLink,
  sharing,
  pageActions,
  sidebar,
  navigation,
  creation,
  theme,
  syncState,
  draft,
  editorLifecycle,
  realtime,
  blockSelection,
  panelActions,
}: WorkspaceFloatingPanelsProps) {
  const { activeCommentBlockId, drawerPageId, contextMenu } = panels;
  const { sidebarContextMenu } = sidebar;
  const copyCurrentLink = () => pageActions.copyPageLink(currentPageLink);

  return (
    <>
      {isAuthenticated && activeCommentBlockId && !drawerPageId && (
        <BlockCommentPanel
          key={`${documents.currentPageId}:${activeCommentBlockId}`}
          blockId={activeCommentBlockId}
          notice={notices.comment}
          onShare={
            canManageCurrentPageShares ? panelActions.openSharePanel : undefined
          }
          thread={comments.activeCommentThread}
          currentUser={directory.currentNodiUser}
          registeredUsers={directory.registeredNodiUsers}
          canComment={canCommentOnCurrentPage}
          disabledReason={commentDisabledReason}
          onAddComment={(body, parentId) =>
            comments.addBlockComment(activeCommentBlockId, body, parentId)
          }
          onDeleteComment={(commentId) => {
            if (comments.activeCommentThread)
              comments.deleteBlockComment(
                comments.activeCommentThread.id,
                commentId,
              );
          }}
          onReopen={() => {
            if (comments.activeCommentThread)
              comments.setBlockCommentResolved(
                comments.activeCommentThread.id,
                false,
              );
          }}
          onClose={() => panels.setActiveCommentBlockId(null)}
        />
      )}
      {isAuthenticated &&
        (panels.rightPanel === "share" ? (
          canManageCurrentPageShares ? (
            <PageSharePanel
              key={documents.currentPageId}
              owner={directory.currentNodiUser}
              pageIcon={documents.pageSettings.icon}
              pageTitle={documents.title}
              pageLink={currentPageLink}
              isPublic={documents.pageSettings.publicAccess}
              members={
                documents.pageShares[documents.currentPageId]?.members ?? []
              }
              registeredUsers={directory.registeredNodiUsers}
              onSearchUsers={directory.searchRegisteredNodiUsers}
              onPublicChange={(publicAccess) =>
                documents.setPageSettings({
                  ...documents.pageSettings,
                  publicAccess,
                })
              }
              onShare={(userId, permission) =>
                sharing.sharePageWithMember(
                  documents.currentPageId,
                  userId,
                  permission,
                )
              }
              onPermissionChange={(userId, permission) =>
                sharing.updatePageSharePermission(
                  documents.currentPageId,
                  userId,
                  permission,
                )
              }
              onRemoveMember={(userId) =>
                sharing.removePageShareMember(documents.currentPageId, userId)
              }
              onClose={() => panels.setRightPanel(null)}
              onOpenInheritedPage={(pageId) => {
                navigation.openPage(pageId);
                panelActions.openSharePanel();
              }}
              onCopy={copyCurrentLink}
            />
          ) : null
        ) : panels.rightPanel ? (
          <QuickActionPanel
            type={panels.rightPanel}
            pageLink={currentPageLink}
            onClose={() => panels.setRightPanel(null)}
            onCopy={copyCurrentLink}
            onDraft={pageActions.addDraft}
          />
        ) : null)}
      <SidebarItemContextMenu
        menu={sidebarContextMenu}
        pages={documents.pages}
        folders={documents.folders}
        onClose={() => sidebar.setSidebarContextMenu(null)}
        onOpenPage={(pageId) => {
          sidebar.setSidebarContextMenu(null);
          navigation.openPage(pageId);
        }}
        onPreviewPage={(pageId) => {
          sidebar.setSidebarContextMenu(null);
          panels.openPagePreview(pageId);
        }}
        onRename={(rename) => {
          sidebar.setSidebarContextMenu(null);
          sidebar.setSidebarRename(rename);
        }}
        onReorderPage={sidebar.reorderPage}
        onReorderFolder={sidebar.reorderFolder}
        onMovePage={sidebar.movePageToFolder}
        expanded={
          sidebarContextMenu?.kind === "folder" &&
          sidebar.openFolders.has(sidebarContextMenu.folderId)
        }
        onToggleFolder={(id) => {
          sidebar.setSidebarContextMenu(null);
          sidebar.toggleFolder(id);
        }}
        onCreatePage={(folderId) => {
          sidebar.openFolder(folderId);
          if (panels.compact) panels.setSidebarOpen(false);
          creation.createPage("sidebar", folderId);
        }}
        onCreateFolder={(parentId) => sidebar.createFolder(parentId)}
        onDeleteFolder={sidebar.removeFolder}
        onDeletePage={(pageId) => {
          sidebar.setSidebarContextMenu(null);
          panels.setPendingPageDeletion(pageId);
        }}
      />
      {drawerPageId && documents.pages[drawerPageId] && (
        <PagePreviewDrawer
          notice={notices.preview}
          showCovers={theme.showCovers}
          coverMotion={theme.coverMotion}
          key={drawerPageId}
          page={documents.pages[drawerPageId]}
          parentPage={
            documents.pages[documents.pages[drawerPageId].parentId || ""]
          }
          parentIsCurrent={
            documents.pages[drawerPageId].parentId === documents.currentPageId
          }
          onShowParent={panels.setDrawerPageId}
          theme={theme.appTheme}
          serverEnabled={isAuthenticated}
          onAttachmentComplete={(blockId, url) =>
            syncState.finishDetachedUploadRef.current(
              drawerPageId,
              blockId,
              url,
            )
          }
          onClose={() => panels.setDrawerPageId(null)}
          onOpenPage={() => navigation.openPage(drawerPageId)}
          onChange={(patch) => {
            draft.updatePage(drawerPageId, patch);
            if (drawerPageId !== documents.currentPageIdRef.current) return;
            // Two editor surfaces can show the same document. Keep the main
            // surface current before any shortcut or navigation saves it.
            if (patch.title !== undefined) documents.setTitle(patch.title);
            if (patch.blocks) {
              editorLifecycle.loadEditorPage(drawerPageId, patch.blocks);
              realtime.queueRealtimeBlockPatch(patch.blocks);
            }
          }}
        />
      )}

      {contextMenu && (
        <NodiContextMenu
          menu={contextMenu}
          isHome={documents.currentPageId === ROOT_PAGE_ID}
          archived={documents.isArchived}
          locked={documents.pageSettings.lockPage}
          selectedBlockCount={
            contextMenu.kind === "block" &&
            blockSelection.selectedBlockIds.includes(contextMenu.blockId)
              ? blockSelection.selectedBlockIds.length
              : 1
          }
          commentCount={
            contextMenu.kind === "block"
              ? (comments.currentPageCommentThreads.find(
                  (thread) => thread.blockId === contextMenu.blockId,
                )?.messages.length ?? 0)
              : 0
          }
          commentsAvailable={
            isAuthenticated &&
            contextMenu.kind === "block" &&
            (!blockSelection.selectedBlockIds.includes(contextMenu.blockId) ||
              blockSelection.selectedBlockIds.length === 1)
          }
          memberFeaturesAvailable={isAuthenticated}
          onAddBlock={blockSelection.addBlockAfter}
          onMoveBlock={blockSelection.moveContextBlock}
          onDuplicateBlock={blockSelection.duplicateBlock}
          onDeleteBlock={blockSelection.requestBlockDeletion}
          onComment={() => {
            if (contextMenu.kind === "block")
              comments.openBlockComments(contextMenu.blockId);
          }}
          shareAvailable={isAuthenticated && !isHomePage}
          onOpenSettings={() => {
            panels.setContextMenu(null);
            panelActions.openPageSettingsPanel();
          }}
          onCopyLink={() => {
            panels.setContextMenu(null);
            void copyCurrentLink();
          }}
          onToggleArchive={() => {
            panels.setContextMenu(null);
            pageActions.toggleArchive();
          }}
          onExport={() => {
            panels.setContextMenu(null);
            pageActions.exportJson();
          }}
          onDeletePage={() => {
            panels.setContextMenu(null);
            panels.setPendingPageDeletion(documents.currentPageId);
          }}
        />
      )}
    </>
  );
}
