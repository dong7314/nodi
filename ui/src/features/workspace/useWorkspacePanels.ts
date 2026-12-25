import type { SettingsTab } from "../page-settings/page-settings";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ContextMenuState } from "../editor/selection-model";
import type { WorkspaceSection } from "./workspace-model";

export function useWorkspacePanels() {
  const [workspaceSection, setWorkspaceSection] =
    useState<WorkspaceSection>("pages");
  const compactQuery = useMemo(
    () => window.matchMedia("(max-width: 850px)"),
    [],
  );
  const [compact, setCompact] = useState(compactQuery.matches);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  useEffect(() => {
    const resize = () => {
      setCompact(compactQuery.matches);
      setMobileSidebarOpen(false);
    };
    compactQuery.addEventListener("change", resize);
    return () => compactQuery.removeEventListener("change", resize);
  }, [compactQuery]);
  const sidebarOpen = compact ? mobileSidebarOpen : desktopSidebarOpen;
  const setSidebarOpen = compact ? setMobileSidebarOpen : setDesktopSidebarOpen;
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("general");
  const [pageSettingsOpen, setPageSettingsOpen] = useState(false);
  const closePageSettingsRef = useRef<(() => void) | null>(null);
  const [drawerPageId, setDrawerPageId] = useState<string | null>(null);
  const [rightPanel, setRightPanel] = useState<
    "draft" | "link" | "share" | null
  >(null);
  const [pendingPageDeletion, setPendingPageDeletion] = useState<string | null>(
    null,
  );
  const [pendingPermanentPageDeletion, setPendingPermanentPageDeletion] =
    useState<string | "all" | null>(null);
  const [trashBusyPageId, setTrashBusyPageId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [workspaceSearchOpen, setWorkspaceSearchOpen] = useState(false);
  const [workspaceSettingsOpen, setWorkspaceSettingsOpen] = useState(false);
  const [pendingBlockDeletion, setPendingBlockDeletion] = useState<
    string[] | null
  >(null);
  const [activeCommentBlockId, setActiveCommentBlockId] = useState<
    string | null
  >(null);
  // Replace the active side panel in one render, including when a page
  // finishes loading asynchronously or is created with /page.
  const openPagePreview = useCallback((pageId: string) => {
    setPageSettingsOpen(false);
    setActiveCommentBlockId(null);
    setRightPanel(null);
    setDrawerPageId(pageId);
  }, []);
  const [focusedBlockId, setFocusedBlockId] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const editorStageRef = useRef<HTMLElement>(null);
  const [formattingTarget, setFormattingTarget] =
    useState<HTMLDivElement | null>(null);
  const editorContextRef = useRef<HTMLDivElement>(null);

  return {
    workspaceSection,
    setWorkspaceSection,
    compact,
    sidebarOpen,
    setSidebarOpen,
    settingsTab,
    setSettingsTab,
    pageSettingsOpen,
    setPageSettingsOpen,
    closePageSettingsRef,
    openPagePreview,
    drawerPageId,
    setDrawerPageId,
    rightPanel,
    setRightPanel,
    pendingPageDeletion,
    setPendingPageDeletion,
    pendingPermanentPageDeletion,
    setPendingPermanentPageDeletion,
    trashBusyPageId,
    setTrashBusyPageId,
    contextMenu,
    setContextMenu,
    workspaceSearchOpen,
    setWorkspaceSearchOpen,
    workspaceSettingsOpen,
    setWorkspaceSettingsOpen,
    pendingBlockDeletion,
    setPendingBlockDeletion,
    activeCommentBlockId,
    setActiveCommentBlockId,
    focusedBlockId,
    setFocusedBlockId,
    titleInputRef,
    editorStageRef,
    editorContextRef,
    formattingTarget,
    setFormattingTarget,
  } as const;
}
