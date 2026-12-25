import type {
  Dispatch,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  RefObject,
  SetStateAction,
} from "react";
import { useEffect } from "react";
import type { StoredFolders, StoredPages } from "../../page-store";
import type { SidebarFolderPointerDragState } from "./sidebar-model";
import {
  canPlaceFolderAtParent,
  getSidebarDropParent,
  getSidebarDropTargetFromPoint,
  sameSidebarDropTarget,
  type SidebarContextMenuState,
  type SidebarFolderDropTarget,
  type SidebarRenameState,
} from "./sidebar-model";

type SidebarFolderDragOptions = {
  sidebarFolderDropTargetRef: RefObject<SidebarFolderDropTarget | null>;
  setSidebarFolderDropTarget: Dispatch<
    SetStateAction<SidebarFolderDropTarget | null>
  >;
  sidebarDraggedPageIdRef: RefObject<string | null>;
  sidebarRename: SidebarRenameState | null;
  sidebarFolderPointerDragRef: RefObject<SidebarFolderPointerDragState | null>;
  sidebarDraggedFolderIdRef: RefObject<string | null>;
  setSidebarDraggedFolderId: Dispatch<SetStateAction<string | null>>;
  pagesRef: RefObject<StoredPages>;
  foldersRef: RefObject<StoredFolders>;
  folderContainsFolder: (
    ancestorFolderId: string,
    candidateFolderId: string | null,
  ) => boolean;
  setSidebarContextMenu: Dispatch<
    SetStateAction<SidebarContextMenuState | null>
  >;
  setSidebarCreateMenuOpen: Dispatch<SetStateAction<boolean>>;
  sidebarSuppressClickRef: RefObject<boolean>;
  moveSidebarFolder: (
    folderId: string,
    target: SidebarFolderDropTarget,
  ) => void;
  sidebarDraggedFolderId: string | null;
};

export function useSidebarFolderDrag({
  sidebarFolderDropTargetRef,
  setSidebarFolderDropTarget,
  sidebarDraggedPageIdRef,
  sidebarRename,
  sidebarFolderPointerDragRef,
  sidebarDraggedFolderIdRef,
  setSidebarDraggedFolderId,
  pagesRef,
  foldersRef,
  folderContainsFolder,
  setSidebarContextMenu,
  setSidebarCreateMenuOpen,
  sidebarSuppressClickRef,
  moveSidebarFolder,
  sidebarDraggedFolderId,
}: SidebarFolderDragOptions) {
  const setSidebarFolderTarget = (target: SidebarFolderDropTarget | null) => {
    const current = sidebarFolderDropTargetRef.current;
    if (sameSidebarDropTarget(current, target)) return;
    sidebarFolderDropTargetRef.current = target;
    setSidebarFolderDropTarget(target);
  };

  const beginSidebarFolderPointerDrag = (
    event: ReactPointerEvent<HTMLDivElement>,
    folderId: string,
  ) => {
    if (event.button !== 0 || sidebarDraggedPageIdRef.current || sidebarRename)
      return;
    sidebarFolderPointerDragRef.current = {
      pointerId: event.pointerId,
      folderId,
      startX: event.clientX,
      startY: event.clientY,
      dragging: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const finishSidebarFolderDrag = () => {
    sidebarFolderPointerDragRef.current = null;
    sidebarDraggedFolderIdRef.current = null;
    sidebarFolderDropTargetRef.current = null;
    setSidebarDraggedFolderId(null);
    setSidebarFolderDropTarget(null);
  };

  const updateSidebarFolderDropTargetFromPoint = (
    clientX: number,
    clientY: number,
    draggedFolderId: string,
  ) => {
    const target = getSidebarDropTargetFromPoint(clientX, clientY, {
      kind: "folder",
      id: draggedFolderId,
    });
    const draggedFolder = foldersRef.current[draggedFolderId];
    if (!target || !draggedFolder) return setSidebarFolderTarget(null);
    const parentId = getSidebarDropParent(
      pagesRef.current,
      foldersRef.current,
      target,
    );
    if (
      parentId === undefined ||
      folderContainsFolder(draggedFolderId, parentId) ||
      (draggedFolder.parentId !== parentId &&
        !canPlaceFolderAtParent(foldersRef.current, draggedFolderId, parentId))
    )
      return setSidebarFolderTarget(null);
    setSidebarFolderTarget(target);
  };

  const updateSidebarFolderPointerDrag = (
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    const dragState = sidebarFolderPointerDragRef.current;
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
      sidebarDraggedFolderIdRef.current = dragState.folderId;
      setSidebarDraggedFolderId(dragState.folderId);
      setSidebarContextMenu(null);
      setSidebarCreateMenuOpen(false);
    }
    updateSidebarFolderDropTargetFromPoint(
      event.clientX,
      event.clientY,
      dragState.folderId,
    );
  };

  const completeSidebarFolderPointerDrop = ({
    clientX,
    clientY,
  }: Pick<MouseEvent, "clientX" | "clientY">) => {
    const dragState = sidebarFolderPointerDragRef.current;
    if (!dragState) return;
    const dropTarget = sidebarFolderDropTargetRef.current;
    if (dragState.dragging) {
      sidebarSuppressClickRef.current = true;
      // Expanding or closing another section can move rows under a still pointer.
      if (
        dropTarget &&
        sameSidebarDropTarget(
          dropTarget,
          getSidebarDropTargetFromPoint(clientX, clientY, {
            kind: "folder",
            id: dragState.folderId,
          }),
        )
      )
        moveSidebarFolder(dragState.folderId, dropTarget);
      window.setTimeout(() => {
        sidebarSuppressClickRef.current = false;
      }, 0);
    }
    finishSidebarFolderDrag();
  };

  const finishSidebarFolderPointerDrag = (
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    const dragState = sidebarFolderPointerDragRef.current;
    if (!dragState || dragState.pointerId !== event.pointerId) return;
    // Browsers cancel the captured pointer when a touch becomes a scroll.
    if (event.type === "pointercancel") {
      finishSidebarFolderDrag();
      return;
    }
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (dragState.dragging) {
      event.preventDefault();
      event.stopPropagation();
    }
    completeSidebarFolderPointerDrop(event);
  };

  const finishSidebarFolderMouseDrag = (
    event: ReactMouseEvent<HTMLDivElement>,
  ) => {
    const dragState = sidebarFolderPointerDragRef.current;
    if (!dragState?.dragging) return;
    event.preventDefault();
    event.stopPropagation();
    completeSidebarFolderPointerDrop(event);
  };

  useEffect(() => {
    if (!sidebarDraggedFolderId) return;
    const updateFromWindow = (event: PointerEvent | MouseEvent) => {
      const dragState = sidebarFolderPointerDragRef.current;
      if (
        !dragState?.dragging ||
        ("pointerId" in event && event.pointerId !== dragState.pointerId)
      )
        return;
      updateSidebarFolderDropTargetFromPoint(
        event.clientX,
        event.clientY,
        dragState.folderId,
      );
    };
    const finishFromWindow = (event: PointerEvent | MouseEvent) => {
      const dragState = sidebarFolderPointerDragRef.current;
      if (
        !dragState?.dragging ||
        ("pointerId" in event && event.pointerId !== dragState.pointerId)
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      completeSidebarFolderPointerDrop(event);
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
  }, [sidebarDraggedFolderId]);

  return {
    beginSidebarFolderPointerDrag,
    updateSidebarFolderPointerDrag,
    finishSidebarFolderPointerDrag,
    finishSidebarFolderMouseDrag,
  };
}
