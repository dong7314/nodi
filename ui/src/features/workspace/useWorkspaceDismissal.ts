import type { Dispatch, SetStateAction } from "react";
import { useEffect } from "react";
import { isComposingKey } from "../../ime";
import type { ContextMenuState } from "../editor/selection-model";

type WorkspaceDismissalOptions = {
  sidebarOpen: boolean;
  setInboxOpen: Dispatch<SetStateAction<boolean>>;
  rightPanel: "link" | "draft" | "share" | null;
  pageSettingsOpen: boolean;
  drawerPageId: string | null;
  setActiveCommentBlockId: Dispatch<SetStateAction<string | null>>;
  contextMenu: ContextMenuState | null;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState | null>>;
  inboxOpen: boolean;
};

export function useWorkspaceDismissal({
  sidebarOpen,
  setInboxOpen,
  rightPanel,
  pageSettingsOpen,
  drawerPageId,
  setActiveCommentBlockId,
  contextMenu,
  setContextMenu,
  inboxOpen,
}: WorkspaceDismissalOptions) {
  useEffect(() => {
    if (!sidebarOpen) setInboxOpen(false);
  }, [sidebarOpen]);

  useEffect(() => {
    if (rightPanel || pageSettingsOpen || drawerPageId)
      setActiveCommentBlockId(null);
  }, [rightPanel, pageSettingsOpen, drawerPageId]);

  useEffect(() => {
    if (!contextMenu) return;
    const closeOnPointerDown = (event: MouseEvent) => {
      if (
        event.target instanceof Element &&
        event.target.closest(".nodi-context-menu")
      )
        return;
      setContextMenu(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (isComposingKey(event)) return;
      if (event.key === "Escape") setContextMenu(null);
    };
    window.addEventListener("mousedown", closeOnPointerDown);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("mousedown", closeOnPointerDown);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [contextMenu]);

  useEffect(() => {
    if (!inboxOpen) return;
    const closeInbox = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest(".sidebar-inbox-wrap")) return;
      setInboxOpen(false);
    };
    const closeInboxOnEscape = (event: KeyboardEvent) => {
      if (isComposingKey(event)) return;
      if (event.key === "Escape") setInboxOpen(false);
    };
    document.addEventListener("pointerdown", closeInbox, true);
    window.addEventListener("keydown", closeInboxOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeInbox, true);
      window.removeEventListener("keydown", closeInboxOnEscape);
    };
  }, [inboxOpen]);
}
