import type {
  Dispatch,
  FocusEvent as ReactFocusEvent,
  MouseEvent as ReactMouseEvent,
  RefObject,
  SetStateAction,
} from "react";
import type { NodiEditor } from "./editor-schema";

type BlockFocusOptions = {
  setFocusedBlockId: Dispatch<SetStateAction<string | null>>;
  sendRealtimePresence: (activeBlockId: string | null) => void;
  blockSelectionModeRef: RefObject<boolean>;
  blockSelectionAnchorRef: RefObject<string | null>;
  editorContextRef: RefObject<HTMLDivElement | null>;
  suppressEditorClickRef: RefObject<boolean>;
  getEventBlockId: (
    target: EventTarget | null,
    clientX?: number,
    clientY?: number,
  ) => string | undefined;
  getLiveSelectedBlockIds: () => string[];
  getOrderedBlockIds: () => string[];
  setBlockSelectionState: (blockIds: string[], anchorId?: string) => void;
  clearBlockSelection: () => void;
  selectBlockRange: (anchorId: string, targetId: string) => void;
  selectedBlockIds: string[];
  editor: NodiEditor;
  selectedBlockIdsRef: RefObject<string[]>;
  setSelectedBlockIds: Dispatch<SetStateAction<string[]>>;
  setIsBlockSelectionMode: Dispatch<SetStateAction<boolean>>;
};

export function createBlockFocus({
  setFocusedBlockId,
  sendRealtimePresence,
  blockSelectionModeRef,
  blockSelectionAnchorRef,
  editorContextRef,
  suppressEditorClickRef,
  getEventBlockId,
  getLiveSelectedBlockIds,
  getOrderedBlockIds,
  setBlockSelectionState,
  clearBlockSelection,
  selectBlockRange,
  selectedBlockIds,
  editor,
  selectedBlockIdsRef,
  setSelectedBlockIds,
  setIsBlockSelectionMode,
}: BlockFocusOptions) {
  const handleEditorFocus = (event: ReactFocusEvent<HTMLDivElement>) => {
    const blockId = (event.target as HTMLElement).closest<HTMLElement>(
      "[data-node-type='blockContainer']",
    )?.dataset.id;
    if (blockId) {
      setFocusedBlockId(blockId);
      sendRealtimePresence(blockId);
      if (!blockSelectionModeRef.current)
        blockSelectionAnchorRef.current = blockId;
    }
  };

  const handleEditorBlur = () => {
    window.requestAnimationFrame(() => {
      if (!editorContextRef.current?.contains(document.activeElement)) {
        sendRealtimePresence(null);
      }
    });
  };

  const handleEditorClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.target as Node)) return;
    if (suppressEditorClickRef.current) {
      suppressEditorClickRef.current = false;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const target = event.target as HTMLElement;
    if (target.closest(".block-comment-marker, .text-tools")) return;
    const blockId = getEventBlockId(event.target, event.clientX, event.clientY);
    if (!blockId) return;
    const isToggleBlockClick =
      event.shiftKey && (event.metaKey || event.altKey);
    if (isToggleBlockClick) {
      event.preventDefault();
      event.stopPropagation();
      const nextSelection = new Set(getLiveSelectedBlockIds());
      if (nextSelection.has(blockId)) nextSelection.delete(blockId);
      else nextSelection.add(blockId);
      const orderedIds = getOrderedBlockIds();
      const nextIds = [...nextSelection].sort(
        (first, second) =>
          orderedIds.indexOf(first) - orderedIds.indexOf(second),
      );
      if (nextIds.length > 0) {
        setBlockSelectionState(
          nextIds,
          blockSelectionAnchorRef.current ?? blockId,
        );
        setFocusedBlockId(blockId);
      } else {
        clearBlockSelection();
      }
      return;
    }
    if (event.shiftKey && blockSelectionModeRef.current) {
      event.preventDefault();
      selectBlockRange(
        blockSelectionAnchorRef.current ?? selectedBlockIds[0] ?? blockId,
        blockId,
      );
      return;
    }
    clearBlockSelection();
    setFocusedBlockId(blockId);
    blockSelectionAnchorRef.current = blockId;
  };

  const syncEditorSelection = () => {
    let cursorBlockId: string | null = null;
    try {
      cursorBlockId = editor.getTextCursorPosition().block.id;
    } catch {
      cursorBlockId = null;
    }
    if (cursorBlockId) {
      setFocusedBlockId(cursorBlockId);
      sendRealtimePresence(cursorBlockId);
    }

    const selection = editor.getSelection();
    const selectionType =
      editor.prosemirrorView.state.selection.constructor.name;
    const isNodeSelection =
      selectionType === "NodeSelection" ||
      selectionType === "MultipleNodeSelection";
    // Marquee/handle selection is managed independently from ProseMirror's transient
    // pointer selection. Syncing that transient selection here collapses a multi-block
    // marquee back to the single block below the pointer on pointer-up.
    if (blockSelectionModeRef.current) return;
    if (isNodeSelection) {
      const ids =
        selection?.blocks.map((block) => block.id) ??
        (cursorBlockId ? [cursorBlockId] : []);
      if (ids.length > 0) {
        setBlockSelectionState(ids, blockSelectionAnchorRef.current ?? ids[0]);
      }
    } else {
      selectedBlockIdsRef.current = [];
      setSelectedBlockIds([]);
      setIsBlockSelectionMode(false);
    }
  };

  return {
    handleEditorFocus,
    handleEditorBlur,
    handleEditorClick,
    syncEditorSelection,
  };
}
