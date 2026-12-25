import type { PartialBlock } from "@blocknote/core";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { useEffect } from "react";
import { ROOT_PAGE_ID, type StoredPages } from "../../page-store";
import type { ContextMenuState } from "../editor/selection-model";
import type { PageSettings } from "../page-settings/page-settings";
import type { WorkspaceSection } from "../workspace/workspace-model";
import type { PageNavigationOptions } from "../workspace/workspace-model";

type PageNavigationDependencies = {
  setStarterDockPageId: Dispatch<SetStateAction<string | null>>;
  setSelectedStarterPreset: Dispatch<SetStateAction<string | null>>;
  currentPageIdRef: RefObject<string>;
  pagesRef: RefObject<StoredPages>;
  workspaceSection: WorkspaceSection;
  setWorkspaceSection: Dispatch<SetStateAction<WorkspaceSection>>;
  setInboxOpen: Dispatch<SetStateAction<boolean>>;
  setRightPanel: Dispatch<SetStateAction<"link" | "draft" | "share" | null>>;
  setActiveCommentBlockId: Dispatch<SetStateAction<string | null>>;
  editorStageRef: RefObject<HTMLElement | null>;
  saveDocument: (options?: { notify?: boolean }) => void;
  flushRealtimeBlockPatch: () => boolean;
  setNotice: Dispatch<SetStateAction<string | null>>;
  loadingPageRef: RefObject<boolean>;
  publicPageId: string | null;
  setCurrentPageId: Dispatch<SetStateAction<string>>;
  setTitle: Dispatch<SetStateAction<string>>;
  setPageSettings: Dispatch<SetStateAction<PageSettings>>;
  setIsArchived: Dispatch<SetStateAction<boolean>>;
  setPageSettingsOpen: Dispatch<SetStateAction<boolean>>;
  setDrawerPageId: Dispatch<SetStateAction<string | null>>;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState | null>>;
  resetPageSelection: () => void;
  loadEditorPage: (
    pageId: string,
    blocks: PartialBlock[],
    options?: { focusTitle?: boolean; resetView?: boolean },
  ) => void;
  openPageRef: RefObject<
    (pageId: string, options?: PageNavigationOptions) => void
  >;
};

export function usePageNavigation({
  setStarterDockPageId,
  setSelectedStarterPreset,
  currentPageIdRef,
  pagesRef,
  workspaceSection,
  setWorkspaceSection,
  setInboxOpen,
  setRightPanel,
  setActiveCommentBlockId,
  editorStageRef,
  saveDocument,
  flushRealtimeBlockPatch,
  setNotice,
  loadingPageRef,
  publicPageId,
  setCurrentPageId,
  setTitle,
  setPageSettings,
  setIsArchived,
  setPageSettingsOpen,
  setDrawerPageId,
  setContextMenu,
  resetPageSelection,
  loadEditorPage,
  openPageRef,
}: PageNavigationDependencies) {
  const openPage = (pageId: string, options: PageNavigationOptions = {}) => {
    setStarterDockPageId(null);
    setSelectedStarterPreset(null);
    const isCurrentPage = pageId === currentPageIdRef.current;
    const existingPage = pagesRef.current[pageId];
    const targetSection: WorkspaceSection =
      pageId !== ROOT_PAGE_ID &&
      (existingPage?.permission ?? "owner") !== "owner"
        ? "shared-page"
        : "pages";
    if (isCurrentPage && workspaceSection === targetSection) {
      setWorkspaceSection(targetSection);
      setPageSettingsOpen(false);
      setDrawerPageId(null);
      setInboxOpen(false);
      setRightPanel(null);
      setActiveCommentBlockId(null);
      editorStageRef.current?.scrollTo({ top: 0 });
      return;
    }

    // When returning from the shared-pages workspace, `refreshSharedPages`
    // may already hold a newer server copy of the currently selected page.
    // Saving the stale editor again here would overwrite that remote change.
    if (!isCurrentPage && !options.skipCurrentPageSave) saveDocument();
    // Flush while the socket and document still belong to the page we leave.
    flushRealtimeBlockPatch();

    const targetPage = pagesRef.current[pageId];
    if (!targetPage) {
      setNotice("페이지를 찾을 수 없어요");
      return;
    }

    loadingPageRef.current = true;
    const historyMode = options.historyMode ?? "push";
    if (!publicPageId && historyMode !== "none") {
      const url = new URL(window.location.href);
      url.searchParams.delete("publicPage");
      if (pageId === ROOT_PAGE_ID) url.searchParams.delete("page");
      else url.searchParams.set("page", pageId);
      const previousState = window.history.state;
      const nextState = {
        ...(previousState && typeof previousState === "object"
          ? previousState
          : {}),
        nodiPageId: pageId,
      };
      if (historyMode === "replace")
        window.history.replaceState(nextState, "", url);
      else window.history.pushState(nextState, "", url);
    }
    currentPageIdRef.current = pageId;
    setWorkspaceSection(targetSection);
    setCurrentPageId(pageId);
    setTitle(targetPage.title);
    setPageSettings(targetPage.settings);
    setIsArchived(targetPage.archived);
    setPageSettingsOpen(false);
    setDrawerPageId(null);
    setRightPanel(null);
    setActiveCommentBlockId(null);
    setContextMenu(null);
    resetPageSelection();
    loadEditorPage(pageId, targetPage.blocks, {
      focusTitle: options.focusTitle ?? true,
      resetView: true,
    });
    editorStageRef.current?.scrollTo({ top: 0 });
  };
  openPageRef.current = openPage;

  useEffect(() => {
    if (publicPageId) return;

    const currentState = window.history.state;
    window.history.replaceState(
      {
        ...(currentState && typeof currentState === "object"
          ? currentState
          : {}),
        nodiPageId: currentPageIdRef.current,
      },
      "",
      window.location.href,
    );

    const handleHistoryNavigation = () => {
      const requestedPageId =
        new URLSearchParams(window.location.search).get("page") ?? ROOT_PAGE_ID;
      if (requestedPageId === currentPageIdRef.current) return;

      if (!pagesRef.current[requestedPageId]) {
        const currentUrl = new URL(window.location.href);
        if (currentPageIdRef.current === ROOT_PAGE_ID)
          currentUrl.searchParams.delete("page");
        else currentUrl.searchParams.set("page", currentPageIdRef.current);
        window.history.replaceState(
          { nodiPageId: currentPageIdRef.current },
          "",
          currentUrl,
        );
        setNotice("이동하려는 페이지를 찾을 수 없어요");
        return;
      }

      openPageRef.current(requestedPageId, { historyMode: "none" });
    };

    window.addEventListener("popstate", handleHistoryNavigation);
    return () =>
      window.removeEventListener("popstate", handleHistoryNavigation);
  }, [publicPageId]);

  return {
    openPage,
  };
}
