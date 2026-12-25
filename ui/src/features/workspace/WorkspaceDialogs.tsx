import { AuthDialog } from "../../AuthDialog";
import { ConfirmDialog } from "../../components/ui/confirm-dialog";
import type { SaveStarterPresets } from "../documents/starter-preset-persistence";
import { ROOT_PAGE_ID } from "../../page-store";
import { WorkspaceSettingsDialog } from "../account/WorkspaceSettingsDialog";
import type { createAccountActions } from "../account/account-actions";
import type { useAccountState } from "../account/useAccountState";
import {
  BlockDeleteConfirm,
  PageDeleteConfirm,
} from "../documents/DocumentDeleteDialogs";
import type { createTrashActions } from "../documents/trash-actions";
import type { usePageNavigation } from "../documents/usePageNavigation";
import type { useStarterPresets } from "../documents/useStarterPresets";
import type { BlockSelectionController } from "../editor/useBlockSelection";
import { WorkspaceSearchDialog } from "../search/WorkspaceSearchDialog";
import type { useSharingDirectory } from "../sharing/useSharingDirectory";
import type { useWorkspaceOverview } from "./useWorkspaceOverview";
import type { useWorkspacePanels } from "./useWorkspacePanels";
import type { useWorkspaceState } from "./useWorkspaceState";
import type { useWorkspaceTheme } from "./useWorkspaceTheme";

type WorkspaceDialogsProps = {
  isAuthenticated: boolean;
  panels: ReturnType<typeof useWorkspacePanels>;
  documents: ReturnType<typeof useWorkspaceState>;
  navigation: ReturnType<typeof usePageNavigation>;
  starter: ReturnType<typeof useStarterPresets>;
  directory: ReturnType<typeof useSharingDirectory>;
  theme: ReturnType<typeof useWorkspaceTheme>;
  saveStarterPresets: SaveStarterPresets;
  accountActions: ReturnType<typeof createAccountActions>;
  account: ReturnType<typeof useAccountState>;
  trashActions: ReturnType<typeof createTrashActions>;
  overview: ReturnType<typeof useWorkspaceOverview>;
  blockSelection: BlockSelectionController;
};

export function WorkspaceDialogs({
  isAuthenticated,
  panels,
  documents,
  navigation,
  starter,
  directory,
  theme,
  saveStarterPresets,
  accountActions,
  account,
  trashActions,
  overview,
  blockSelection,
}: WorkspaceDialogsProps) {
  const {
    pendingPageDeletion,
    pendingPermanentPageDeletion,
    pendingBlockDeletion,
  } = panels;

  return (
    <>
      {!documents.publicPageId && panels.workspaceSearchOpen && (
        <WorkspaceSearchDialog
          pages={documents.pages}
          folders={documents.folders}
          currentPageId={documents.currentPageId}
          onClose={() => panels.setWorkspaceSearchOpen(false)}
          onOpenPage={(pageId) => {
            if (panels.compact) panels.setSidebarOpen(false);
            panels.setWorkspaceSearchOpen(false);
            navigation.openPage(pageId);
          }}
        />
      )}
      {isAuthenticated && panels.workspaceSettingsOpen && (
        <WorkspaceSettingsDialog
          user={directory.currentNodiUser}
          theme={theme.appTheme}
          starterPresets={starter.starterPresets}
          onThemeChange={theme.setAppTheme}
          onStarterPresetsChange={saveStarterPresets}
          onProfileChange={accountActions.updateUserProfile}
          onLogout={accountActions.logout}
          onClose={() => panels.setWorkspaceSettingsOpen(false)}
        />
      )}
      {account.authDialogMode && (
        <AuthDialog
          initialMode={account.authDialogMode}
          onPrepareAuthentication={accountActions.prepareAuthentication}
          onAuthenticationFinished={accountActions.finishAuthentication}
          onAuthenticated={() => window.location.reload()}
          onClose={() => account.setAuthDialogMode(null)}
        />
      )}
      {pendingPageDeletion && documents.pages[pendingPageDeletion] && (
        <PageDeleteConfirm
          title={documents.pages[pendingPageDeletion].title}
          isHome={pendingPageDeletion === ROOT_PAGE_ID}
          canRestore={
            isAuthenticated &&
            (documents.pages[pendingPageDeletion].permission ?? "owner") ===
              "owner"
          }
          hasChildren={Object.values(documents.pages).some(
            (page) => page.parentId === pendingPageDeletion && !page.archived,
          )}
          onCancel={() => panels.setPendingPageDeletion(null)}
          onConfirm={() => trashActions.deletePage(pendingPageDeletion)}
        />
      )}
      {pendingPermanentPageDeletion &&
        (pendingPermanentPageDeletion === "all" ||
          documents.pages[pendingPermanentPageDeletion]) && (
          <ConfirmDialog
            ariaLabel={
              pendingPermanentPageDeletion === "all"
                ? "휴지통 비우기"
                : "페이지 영구 삭제"
            }
            title={
              pendingPermanentPageDeletion === "all"
                ? "휴지통을 비울까요?"
                : "페이지를 영구 삭제할까요?"
            }
            description={
              pendingPermanentPageDeletion === "all"
                ? `페이지 ${overview.trashPageCount}개를 영구 삭제해요. 다른 페이지에서 쓰지 않는 첨부 파일도 함께 삭제되며 복원할 수 없어요.`
                : `“${documents.pages[pendingPermanentPageDeletion].title || "제목 없음"}” 페이지와 여기에만 첨부된 파일은 삭제 후 복원할 수 없어요.`
            }
            confirmLabel={
              pendingPermanentPageDeletion === "all"
                ? "휴지통 비우기"
                : "영구 삭제"
            }
            onCancel={() => panels.setPendingPermanentPageDeletion(null)}
            onConfirm={() =>
              void trashActions.permanentlyDeleteTrashPages(
                pendingPermanentPageDeletion,
              )
            }
          />
        )}
      {pendingBlockDeletion && (
        <BlockDeleteConfirm
          count={pendingBlockDeletion.length}
          hasComments={Object.values(documents.blockComments).some(
            (thread) =>
              thread.pageId === documents.currentPageId &&
              thread.messages.length > 0 &&
              pendingBlockDeletion.includes(thread.blockId),
          )}
          onCancel={() => panels.setPendingBlockDeletion(null)}
          onConfirm={blockSelection.deleteBlock}
        />
      )}
    </>
  );
}
