import type { PartialBlock } from "@blocknote/core";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { useLayoutEffect } from "react";
import type { NodiEditor } from "../editor/editor-schema";
import type { BlockSelectionActionMenu } from "./selection-model";
import type { ContextMenuState } from "./selection-model";

type EditorPermissionsOptions = {
  editor: NodiEditor;
  canEditCurrentPage: boolean;
  realtimeBlocksTimerRef: RefObject<number | null>;
  realtimePendingBlocksRef: RefObject<{
    pageId: string;
    base: PartialBlock[];
    next: PartialBlock[];
  } | null>;
  realtimeSentPatchesRef: RefObject<
    Map<string, { changedBlockIds: string[]; deletedBlockIds: string[] }>
  >;
  realtimeProtectedBlockIdsRef: RefObject<Set<string>>;
  realtimeProtectedDeletedBlockIdsRef: RefObject<Set<string>>;
  clearBlockSelection: () => void;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState | null>>;
  setBlockSelectionActionMenu: Dispatch<
    SetStateAction<BlockSelectionActionMenu | null>
  >;
  setFocusedBlockId: Dispatch<SetStateAction<string | null>>;
  sendRealtimePresence: (activeBlockId: string | null) => void;
  currentPageId: string;
};

export function useEditorPermissions({
  editor,
  canEditCurrentPage,
  realtimeBlocksTimerRef,
  realtimePendingBlocksRef,
  realtimeSentPatchesRef,
  realtimeProtectedBlockIdsRef,
  realtimeProtectedDeletedBlockIdsRef,
  clearBlockSelection,
  setContextMenu,
  setBlockSelectionActionMenu,
  setFocusedBlockId,
  sendRealtimePresence,
  currentPageId,
}: EditorPermissionsOptions) {
  useLayoutEffect(() => {
    // BlockNoteView normally mirrors the `editable` prop into the editor, but
    // permission changes can arrive while the same editor instance is already
    // mounted. Apply it synchronously as well so a viewer never gets a brief
    // editable window before React remounts the contentEditable surface.
    editor.isEditable = canEditCurrentPage;
    if (canEditCurrentPage) return;
    if (realtimeBlocksTimerRef.current) {
      window.clearTimeout(realtimeBlocksTimerRef.current);
      realtimeBlocksTimerRef.current = null;
    }
    realtimePendingBlocksRef.current = null;
    realtimeSentPatchesRef.current.clear();
    realtimeProtectedBlockIdsRef.current.clear();
    realtimeProtectedDeletedBlockIdsRef.current.clear();
    clearBlockSelection();
    setContextMenu(null);
    setBlockSelectionActionMenu(null);
    setFocusedBlockId(null);
    sendRealtimePresence(null);
  }, [canEditCurrentPage, currentPageId, editor]);
}
