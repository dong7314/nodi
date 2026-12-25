import type { SettingsTab } from "../page-settings/page-settings";
import type { Dispatch, RefObject, SetStateAction } from "react";
import type { AuthDialogMode } from "../../AuthDialog";
import type { LocalAuthUser } from "../../account-store";
import type { StoredPages } from "../../page-store";
import type { BlockSelectionActionMenu } from "../editor/selection-model";
import type { ContextMenuState } from "../editor/selection-model";
import type { SidebarContextMenuState } from "./sidebar-model";
import type { CollectionSection, WorkspaceSection } from "./workspace-model";

type WorkspacePanelActionsOptions = {
  authUser: LocalAuthUser | null;
  setAuthDialogMode: Dispatch<SetStateAction<AuthDialogMode | null>>;
  saveDocument: (options?: { notify?: boolean }) => void;
  resetPageSelection: () => void;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState | null>>;
  setSidebarContextMenu: Dispatch<
    SetStateAction<SidebarContextMenuState | null>
  >;
  setSidebarCreateMenuOpen: Dispatch<SetStateAction<boolean>>;
  setBlockSelectionActionMenu: Dispatch<
    SetStateAction<BlockSelectionActionMenu | null>
  >;
  setWorkspaceSearchOpen: Dispatch<SetStateAction<boolean>>;
  setWorkspaceSection: Dispatch<SetStateAction<WorkspaceSection>>;
  setInboxOpen: Dispatch<SetStateAction<boolean>>;
  setSettingsTab: Dispatch<SetStateAction<SettingsTab>>;
  setPageSettingsOpen: Dispatch<SetStateAction<boolean>>;
  setDrawerPageId: Dispatch<SetStateAction<string | null>>;
  setRightPanel: Dispatch<SetStateAction<"link" | "draft" | "share" | null>>;
  setActiveCommentBlockId: Dispatch<SetStateAction<string | null>>;
  editorStageRef: RefObject<HTMLElement | null>;
  serverMutationQueueRef: RefObject<Promise<void>>;
  refreshSharedPages: () => Promise<void>;
  publicPageId: string | null;
  pagesRef: RefObject<StoredPages>;
  currentPageIdRef: RefObject<string>;
  setNotice: Dispatch<SetStateAction<string | null>>;
};

export function createWorkspacePanelActions({
  authUser,
  setAuthDialogMode,
  saveDocument,
  resetPageSelection,
  setContextMenu,
  setSidebarContextMenu,
  setSidebarCreateMenuOpen,
  setBlockSelectionActionMenu,
  setWorkspaceSearchOpen,
  setWorkspaceSection,
  setInboxOpen,
  setSettingsTab,
  setPageSettingsOpen,
  setDrawerPageId,
  setRightPanel,
  setActiveCommentBlockId,
  editorStageRef,
  serverMutationQueueRef,
  refreshSharedPages,
  publicPageId,
  pagesRef,
  currentPageIdRef,
  setNotice,
}: WorkspacePanelActionsOptions) {
  const openWorkspaceSearch = () => {
    if (publicPageId) return;
    saveDocument();
    setContextMenu(null);
    setSidebarContextMenu(null);
    setSidebarCreateMenuOpen(false);
    setBlockSelectionActionMenu(null);
    setWorkspaceSearchOpen(true);
  };

  const openCollection = (section: CollectionSection) => {
    if (publicPageId) return;
    if (!authUser) {
      setAuthDialogMode("login");
      return;
    }
    saveDocument();
    resetPageSelection();
    setSidebarCreateMenuOpen(false);
    setWorkspaceSection(section);
    setInboxOpen(false);
    setPageSettingsOpen(false);
    setDrawerPageId(null);
    setRightPanel(null);
    setActiveCommentBlockId(null);
    setContextMenu(null);
    setSidebarContextMenu(null);
    editorStageRef.current?.scrollTo({ top: 0 });
    if (section === "shared")
      void serverMutationQueueRef.current.then(refreshSharedPages);
  };

  const openPageSettingsPanel = (section: SettingsTab = "general") => {
    if (!authUser) {
      setAuthDialogMode("login");
      return;
    }
    if (
      publicPageId ||
      pagesRef.current[currentPageIdRef.current]?.permission === "view"
    )
      return;
    setRightPanel(null);
    setActiveCommentBlockId(null);
    setDrawerPageId(null);
    setSettingsTab(section);
    setPageSettingsOpen(true);
  };

  const openSharePanel = () => {
    if (!authUser) {
      setAuthDialogMode("login");
      return;
    }
    if (
      (pagesRef.current[currentPageIdRef.current]?.permission ?? "owner") !==
      "owner"
    ) {
      setNotice("페이지 소유자만 공유 설정을 변경할 수 있어요");
      return;
    }
    setPageSettingsOpen(false);
    setActiveCommentBlockId(null);
    setRightPanel("share");
  };

  return {
    openWorkspaceSearch,
    openCollection,
    openSharedPages: () => openCollection("shared"),
    openTrash: () => openCollection("trash"),
    openPageSettingsPanel,
    openSharePanel,
  };
}
