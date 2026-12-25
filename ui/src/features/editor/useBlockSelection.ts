import type { Dispatch, RefObject, SetStateAction } from "react";
import { useEffect, useRef, useState } from "react";
import type { LocalAuthUser } from "../../account-store";
import type { StoredBlockComments } from "../../comment-store";
import type { StoredPages } from "../../page-store";
import type { ServerRealtimeParticipant } from "../../server-api";
import { DATABASE_COLUMN_RESIZE_START_EVENT } from "../database/database-model";
import type { PageSettings } from "../page-settings/page-settings";
import type { ShowNotice } from "../workspace/useWorkspaceNotices";
import { createBlockClipboard } from "./block-clipboard";
import { createBlockContextActions } from "./block-context-actions";
import { createBlockDrag } from "./block-drag";
import { createBlockEditActions } from "./block-edit-actions";
import { createBlockFocus } from "./block-focus";
import { createBlockFormatActions } from "./block-format-actions";
import { createBlockKeyboard } from "./block-keyboard";
import { createBlockSelectionCore } from "./block-selection-core";
import type { NodiEditor } from "./editor-schema";
import type {
  BlockDragState,
  BlockDropIndicator,
  BlockSelectionActionMenu,
  BlockSelectionMarquee,
  ContextMenuState,
  MarginSelectionState,
  MarqueeSelectionState,
} from "./selection-model";
import { useBlockOverlayLayout } from "./useBlockOverlayLayout";
import { useMarqueeSelection } from "./useMarqueeSelection";

type BlockSelectionOptions = {
  editor: NodiEditor;
  setFocusedBlockId: Dispatch<SetStateAction<string | null>>;
  editorContextRef: RefObject<HTMLDivElement | null>;
  editorStageRef: RefObject<HTMLElement | null>;
  currentPageIsEditable: () => boolean;
  setNotice: ShowNotice;
  sendRealtimePresence: (activeBlockId: string | null) => void;
  pageSettings: PageSettings;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState | null>>;
  commitBlockComments: (
    updater: (current: StoredBlockComments) => StoredBlockComments,
  ) => void;
  currentPageIdRef: RefObject<string>;
  activeCommentBlockId: string | null;
  setActiveCommentBlockId: Dispatch<SetStateAction<string | null>>;
  setPendingBlockDeletion: Dispatch<SetStateAction<string[] | null>>;
  titleInputRef: RefObject<HTMLInputElement | null>;
  focusedBlockId: string | null;
  pages: StoredPages;
  currentPageId: string;
  realtimeParticipants: ServerRealtimeParticipant[];
  authUser: LocalAuthUser | null;
  blockComments: StoredBlockComments;
  setRightPanel: Dispatch<SetStateAction<"link" | "share" | "draft" | null>>;
  contextMenu: ContextMenuState | null;
  pendingBlockDeletion: string[] | null;
};

export function useBlockSelection({
  editor,
  setFocusedBlockId,
  editorContextRef,
  editorStageRef,
  currentPageIsEditable,
  setNotice,
  sendRealtimePresence,
  pageSettings,
  setContextMenu,
  commitBlockComments,
  currentPageIdRef,
  activeCommentBlockId,
  setActiveCommentBlockId,
  setPendingBlockDeletion,
  titleInputRef,
  focusedBlockId,
  pages,
  currentPageId,
  realtimeParticipants,
  authUser,
  blockComments,
  setRightPanel,
  contextMenu,
  pendingBlockDeletion,
}: BlockSelectionOptions) {
  const [selectedBlockIds, setSelectedBlockIds] = useState<string[]>([]);
  const selectedBlockIdsRef = useRef<string[]>([]);
  const [isBlockSelectionMode, setIsBlockSelectionMode] = useState(false);
  const [blockSelectionActionMenu, setBlockSelectionActionMenu] =
    useState<BlockSelectionActionMenu | null>(null);
  const [isBlockDragging, setIsBlockDragging] = useState(false);
  const [blockDropIndicator, setBlockDropIndicator] =
    useState<BlockDropIndicator | null>(null);
  const [blockSelectionMarquee, setBlockSelectionMarquee] =
    useState<BlockSelectionMarquee | null>(null);
  const blockSelectionModeRef = useRef(false);
  const blockSelectionAnchorRef = useRef<string | null>(null);
  const marginSelectionRef = useRef<MarginSelectionState | null>(null);
  const marqueeSelectionRef = useRef<MarqueeSelectionState | null>(null);
  const refreshMarqueeSelectionRef = useRef<(() => void) | null>(null);
  const marqueeAutoScrollFrameRef = useRef<number | null>(null);
  const marqueeApplyFrameRef = useRef<number | null>(null);
  const blockDragRef = useRef<BlockDragState | null>(null);
  const suppressEditorClickRef = useRef(false);

  const {
    blockSelectionOverlayRefs,
    blockCommentMarkerRefs,
    blockPresenceMarkerRefs,
  } = useBlockOverlayLayout({
    editorContextRef,
    selectedBlockIds,
    currentPageId,
    editorStageRef,
    realtimeParticipants,
    authUser,
    blockComments,
  });

  useEffect(
    () => () => {
      if (marqueeApplyFrameRef.current !== null) {
        window.cancelAnimationFrame(marqueeApplyFrameRef.current);
      }
      if (marqueeAutoScrollFrameRef.current !== null) {
        window.cancelAnimationFrame(marqueeAutoScrollFrameRef.current);
      }
    },
    [],
  );

  const {
    getOrderedBlockIds,
    normalizeBlockIds,
    setBlockSelectionState,
    clearBlockSelection,
    dismissBlockSelection,
    selectCurrentBlock,
    selectBlockRange,
    selectSingleBlock,
    getBlockElementAtPoint,
    getLiveSelectedBlockIds,
    getEventBlockId,
    isPointOverRenderedText,
  } = createBlockSelectionCore({
    editor,
    blockSelectionModeRef,
    setIsBlockSelectionMode,
    selectedBlockIdsRef,
    setSelectedBlockIds,
    blockSelectionAnchorRef,
    setBlockSelectionActionMenu,
    setFocusedBlockId,
    editorContextRef,
    selectedBlockIds,
  });

  useEffect(() => {
    const cancelSelectionForColumnResize = () => {
      marqueeSelectionRef.current = null;
      marginSelectionRef.current = null;
      if (marqueeApplyFrameRef.current !== null) {
        window.cancelAnimationFrame(marqueeApplyFrameRef.current);
        marqueeApplyFrameRef.current = null;
      }
      if (marqueeAutoScrollFrameRef.current !== null) {
        window.cancelAnimationFrame(marqueeAutoScrollFrameRef.current);
        marqueeAutoScrollFrameRef.current = null;
      }
      setBlockSelectionMarquee(null);
      clearBlockSelection();
    };
    window.addEventListener(
      DATABASE_COLUMN_RESIZE_START_EVENT,
      cancelSelectionForColumnResize,
    );
    return () =>
      window.removeEventListener(
        DATABASE_COLUMN_RESIZE_START_EVENT,
        cancelSelectionForColumnResize,
      );
  }, []);

  const {
    beginMarqueeSelection,
    updateMarqueeSelection,
    finishMarqueeSelection,
  } = useMarqueeSelection({
    getLiveSelectedBlockIds,
    editorStageRef,
    editorContextRef,
    marqueeSelectionRef,
    suppressEditorClickRef,
    clearBlockSelection,
    setBlockSelectionMarquee,
    getOrderedBlockIds,
    setBlockSelectionState,
    setFocusedBlockId,
    marqueeApplyFrameRef,
    marqueeAutoScrollFrameRef,
    refreshMarqueeSelectionRef,
    getBlockElementAtPoint,
    selectSingleBlock,
  });

  const {
    moveBlocksToDropTarget,
    handleEditorPointerDown,
    handleEditorStagePointerDown,
    handleEditorPointerMove,
    finishEditorPointerInteraction,
  } = createBlockDrag({
    currentPageIsEditable,
    normalizeBlockIds,
    editor,
    setBlockSelectionState,
    setFocusedBlockId,
    setNotice,
    blockDragRef,
    setIsBlockDragging,
    setBlockDropIndicator,
    getEventBlockId,
    getLiveSelectedBlockIds,
    suppressEditorClickRef,
    getBlockElementAtPoint,
    beginMarqueeSelection,
    blockSelectionModeRef,
    clearBlockSelection,
    isPointOverRenderedText,
    marginSelectionRef,
    selectSingleBlock,
    editorContextRef,
    marqueeSelectionRef,
    updateMarqueeSelection,
    selectBlockRange,
    finishMarqueeSelection,
  });

  const {
    handleEditorFocus,
    handleEditorBlur,
    handleEditorClick,
    syncEditorSelection,
  } = createBlockFocus({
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
  });

  const { moveBlocksByIds, moveSelectedBlocks, duplicateBlocks, removeBlocks } =
    createBlockEditActions({
      pageSettings,
      editor,
      normalizeBlockIds,
      clearBlockSelection,
      setNotice,
      moveBlocksToDropTarget,
      selectedBlockIds,
      setBlockSelectionState,
      setFocusedBlockId,
      setContextMenu,
      commitBlockComments,
      currentPageIdRef,
      activeCommentBlockId,
      setActiveCommentBlockId,
    });

  const {
    copySelectedBlocks,
    handleEditorCopy,
    handleWorkspacePasteCapture,
    handleEditorCut,
  } = createBlockClipboard({
    blockSelectionModeRef,
    selectedBlockIdsRef,
    editorContextRef,
    setNotice,
    editor,
    normalizeBlockIds,
    currentPageIsEditable,
    titleInputRef,
    clearBlockSelection,
    pageSettings,
    removeBlocks,
  });

  const { handleEditorKeyDown } = createBlockKeyboard({
    currentPageIsEditable,
    pageSettings,
    blockSelectionModeRef,
    editor,
    getEventBlockId,
    focusedBlockId,
    clearBlockSelection,
    dismissBlockSelection,
    selectSingleBlock,
    getOrderedBlockIds,
    editorContextRef,
    setBlockSelectionState,
    setFocusedBlockId,
    selectedBlockIds,
    removeBlocks,
    duplicateBlocks,
    moveSelectedBlocks,
    selectBlockRange,
    blockSelectionAnchorRef,
  });

  useEffect(() => {
    if (selectedBlockIds.length === 0) return;
    const liveBlockIds = getLiveSelectedBlockIds();
    if (liveBlockIds.length === selectedBlockIds.length) return;
    if (liveBlockIds.length > 0) {
      setBlockSelectionState(liveBlockIds, liveBlockIds[0]);
    } else {
      clearBlockSelection();
    }
  }, [pages, selectedBlockIds]);

  useEffect(() => {
    document.documentElement.classList.toggle(
      "is-nodi-block-dragging",
      isBlockDragging,
    );
    return () =>
      document.documentElement.classList.remove("is-nodi-block-dragging");
  }, [isBlockDragging]);

  useEffect(() => {
    clearBlockSelection();
    setFocusedBlockId(null);
    setPendingBlockDeletion(null);
  }, [currentPageId]);

  // A collaborator can remove the selection or revoke edit access while
  // the prompt is open. Never confirm against a different set of blocks.
  const canDeletePendingBlocks = (ids: string[]) =>
    currentPageId === currentPageIdRef.current &&
    currentPageIsEditable() &&
    !pageSettings.lockPage &&
    ids.every((id) => editor.getBlock(id));

  useEffect(() => {
    if (pendingBlockDeletion && !canDeletePendingBlocks(pendingBlockDeletion))
      setPendingBlockDeletion(null);
  }, [pages, pageSettings.lockPage, pendingBlockDeletion]);

  const deleteBlock = () => {
    setPendingBlockDeletion(null);
    if (pendingBlockDeletion && canDeletePendingBlocks(pendingBlockDeletion))
      removeBlocks(pendingBlockDeletion);
  };

  const {
    openContextMenu,
    openEditorContextMenu,
    addBlockAfter,
    duplicateBlock,
    moveContextBlock,
    requestBlockDeletion,
  } = createBlockContextActions({
    setRightPanel,
    setContextMenu,
    setBlockSelectionActionMenu,
    blockSelectionModeRef,
    selectedBlockIds,
    selectSingleBlock,
    setFocusedBlockId,
    contextMenu,
    pageSettings,
    editor,
    setNotice,
    duplicateBlocks,
    moveBlocksByIds,
    setPendingBlockDeletion,
  });

  const {
    liveSelectedBlockIds,
    canTransformSelectedBlocks,
    canColorSelectedBlocks,
    selectedTransformKey,
    selectedTextColor,
    selectedBackgroundColor,
    transformSelectedBlocks,
    colorSelectedBlocks,
  } = createBlockFormatActions({
    getLiveSelectedBlockIds,
    editor,
    pageSettings,
    setNotice,
    setBlockSelectionActionMenu,
    setBlockSelectionState,
  });

  return {
    selectedBlockIds,
    setSelectedBlockIds,
    selectedBlockIdsRef,
    isBlockSelectionMode,
    setIsBlockSelectionMode,
    blockSelectionActionMenu,
    setBlockSelectionActionMenu,
    isBlockDragging,
    blockDropIndicator,
    blockSelectionMarquee,
    setBlockSelectionMarquee,
    blockSelectionOverlayRefs,
    blockCommentMarkerRefs,
    blockPresenceMarkerRefs,
    blockSelectionModeRef,
    blockSelectionAnchorRef,
    marqueeAutoScrollFrameRef,
    marqueeApplyFrameRef,
    clearBlockSelection,
    dismissBlockSelection,
    selectCurrentBlock,
    handleEditorPointerDown,
    handleEditorStagePointerDown,
    handleEditorPointerMove,
    finishEditorPointerInteraction,
    handleEditorFocus,
    handleEditorBlur,
    handleEditorClick,
    syncEditorSelection,
    moveSelectedBlocks,
    duplicateBlocks,
    copySelectedBlocks,
    handleEditorCopy,
    handleWorkspacePasteCapture,
    handleEditorCut,
    handleEditorKeyDown,
    openContextMenu,
    openEditorContextMenu,
    addBlockAfter,
    duplicateBlock,
    moveContextBlock,
    requestBlockDeletion,
    deleteBlock,
    liveSelectedBlockIds,
    canTransformSelectedBlocks,
    canColorSelectedBlocks,
    selectedTransformKey,
    selectedTextColor,
    selectedBackgroundColor,
    transformSelectedBlocks,
    colorSelectedBlocks,
  };
}

export type BlockSelectionController = ReturnType<typeof useBlockSelection>;
