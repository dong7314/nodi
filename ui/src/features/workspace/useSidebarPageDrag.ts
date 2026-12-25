import type {
  Dispatch,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  RefObject,
  SetStateAction,
} from "react";
import { useEffect } from "react";
import type { SidebarPagePointerDragState } from "./sidebar-model";
import {
  getSidebarDropTargetFromPoint,
  sameSidebarDropTarget,
  type SidebarContextMenuState,
  type SidebarPageDropTarget,
  type SidebarRenameState,
} from "./sidebar-model";
import type { PageNavigationOptions } from "./workspace-model";

type SidebarPageDragOptions = {
  sidebarPageDropTargetRef: RefObject<SidebarPageDropTarget | null>;
  setSidebarPageDropTarget: Dispatch<
    SetStateAction<SidebarPageDropTarget | null>
  >;
  sidebarDraggedFolderIdRef: RefObject<string | null>;
  sidebarRename: SidebarRenameState | null;
  sidebarPagePointerDragRef: RefObject<SidebarPagePointerDragState | null>;
  sidebarDraggedPageIdRef: RefObject<string | null>;
  setSidebarDraggedPageId: Dispatch<SetStateAction<string | null>>;
  setSidebarContextMenu: Dispatch<
    SetStateAction<SidebarContextMenuState | null>
  >;
  setSidebarCreateMenuOpen: Dispatch<SetStateAction<boolean>>;
  sidebarSuppressClickRef: RefObject<boolean>;
  moveSidebarPage: (pageId: string, target: SidebarPageDropTarget) => void;
  openPage: (pageId: string, options?: PageNavigationOptions) => void;
  sidebarDraggedPageId: string | null;
};

export function useSidebarPageDrag({
  sidebarPageDropTargetRef,
  setSidebarPageDropTarget,
  sidebarDraggedFolderIdRef,
  sidebarRename,
  sidebarPagePointerDragRef,
  sidebarDraggedPageIdRef,
  setSidebarDraggedPageId,
  setSidebarContextMenu,
  setSidebarCreateMenuOpen,
  sidebarSuppressClickRef,
  moveSidebarPage,
  openPage,
  sidebarDraggedPageId,
}: SidebarPageDragOptions) {
  const setSidebarDropTarget = (target: SidebarPageDropTarget | null) => {
    const current = sidebarPageDropTargetRef.current;
    if (sameSidebarDropTarget(current, target)) return;
    sidebarPageDropTargetRef.current = target;
    setSidebarPageDropTarget(target);
  };

  const beginSidebarPagePointerDrag = (
    event: ReactPointerEvent<HTMLButtonElement>,
    pageId: string,
  ) => {
    if (event.button !== 0) return;
    if (sidebarDraggedFolderIdRef.current) return;
    if (sidebarRename) {
      event.preventDefault();
      return;
    }
    sidebarPagePointerDragRef.current = {
      pointerId: event.pointerId,
      pageId,
      startX: event.clientX,
      startY: event.clientY,
      dragging: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const finishSidebarPageDrag = () => {
    sidebarPagePointerDragRef.current = null;
    sidebarDraggedPageIdRef.current = null;
    sidebarPageDropTargetRef.current = null;
    setSidebarDraggedPageId(null);
    setSidebarPageDropTarget(null);
  };

  const updateSidebarPageDropTargetFromPoint = (
    clientX: number,
    clientY: number,
    draggedPageId: string,
  ) => {
    setSidebarDropTarget(
      getSidebarDropTargetFromPoint(clientX, clientY, {
        kind: "page",
        id: draggedPageId,
      }),
    );
  };

  const updateSidebarPagePointerDrag = (
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => {
    const dragState = sidebarPagePointerDragRef.current;
    if (!dragState || dragState.pointerId !== event.pointerId) return;
    const distance = Math.hypot(
      event.clientX - dragState.startX,
      event.clientY - dragState.startY,
    );
    if (!dragState.dragging && distance < 5) return;
    event.preventDefault();
    event.stopPropagation();
    if (!dragState.dragging) {
      dragState.dragging = true;
      sidebarDraggedPageIdRef.current = dragState.pageId;
      setSidebarDraggedPageId(dragState.pageId);
      setSidebarContextMenu(null);
      setSidebarCreateMenuOpen(false);
    }
    updateSidebarPageDropTargetFromPoint(
      event.clientX,
      event.clientY,
      dragState.pageId,
    );
  };

  const completeSidebarPagePointerDrop = ({
    clientX,
    clientY,
  }: Pick<MouseEvent, "clientX" | "clientY">) => {
    const dragState = sidebarPagePointerDragRef.current;
    if (!dragState) return;
    const dropTarget = sidebarPageDropTargetRef.current;
    if (dragState.dragging) {
      sidebarSuppressClickRef.current = true;
      // Expanding or closing another section can move rows under a still pointer.
      if (
        dropTarget &&
        sameSidebarDropTarget(
          dropTarget,
          getSidebarDropTargetFromPoint(clientX, clientY, {
            kind: "page",
            id: dragState.pageId,
          }),
        )
      )
        moveSidebarPage(dragState.pageId, dropTarget);
      window.setTimeout(() => {
        sidebarSuppressClickRef.current = false;
      }, 0);
    }
    finishSidebarPageDrag();
  };

  const finishSidebarPagePointerDrag = (
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => {
    const dragState = sidebarPagePointerDragRef.current;
    if (!dragState || dragState.pointerId !== event.pointerId) return;
    // Browsers cancel the captured pointer when a touch becomes a scroll.
    if (event.type === "pointercancel") {
      finishSidebarPageDrag();
      return;
    }
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (dragState.dragging) {
      event.preventDefault();
      event.stopPropagation();
    }
    completeSidebarPagePointerDrop(event);
  };

  const finishSidebarPageMouseDrag = (
    event: ReactMouseEvent<HTMLButtonElement>,
  ) => {
    const dragState = sidebarPagePointerDragRef.current;
    if (!dragState?.dragging) return;
    event.preventDefault();
    event.stopPropagation();
    completeSidebarPagePointerDrop(event);
  };

  const openSidebarPage = (pageId: string) => {
    if (sidebarSuppressClickRef.current) {
      sidebarSuppressClickRef.current = false;
      return;
    }
    openPage(pageId);
  };

  useEffect(() => {
    if (!sidebarDraggedPageId) return;
    const updateFromWindow = (event: PointerEvent | MouseEvent) => {
      const dragState = sidebarPagePointerDragRef.current;
      if (
        !dragState?.dragging ||
        ("pointerId" in event && event.pointerId !== dragState.pointerId)
      )
        return;
      updateSidebarPageDropTargetFromPoint(
        event.clientX,
        event.clientY,
        dragState.pageId,
      );
    };
    const finishFromWindow = (event: PointerEvent | MouseEvent) => {
      const dragState = sidebarPagePointerDragRef.current;
      if (
        !dragState?.dragging ||
        ("pointerId" in event && event.pointerId !== dragState.pointerId)
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      completeSidebarPagePointerDrop(event);
    };
    window.addEventListener("pointermove", updateFromWindow, true);
    window.addEventListener("mousemove", updateFromWindow, true);
    window.addEventListener("pointerup", finishFromWindow, true);
    window.addEventListener("mouseup", finishFromWindow, true);
    return () => {
      window.removeEventListener("pointermove", updateFromWindow, true);
      window.removeEventListener("mousemove", updateFromWindow, true);
      window.removeEventListener("pointerup", finishFromWindow, true);
      window.removeEventListener("mouseup", finishFromWindow, true);
    };
  }, [sidebarDraggedPageId]);

  return {
    beginSidebarPagePointerDrag,
    updateSidebarPagePointerDrag,
    finishSidebarPagePointerDrag,
    finishSidebarPageMouseDrag,
    openSidebarPage,
  };
}
