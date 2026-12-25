import type {
  Dispatch,
  PointerEvent as ReactPointerEvent,
  RefObject,
  SetStateAction,
} from "react";
import type { ShowNotice } from "../workspace/useWorkspaceNotices";
import type { NodiEditor } from "./editor-schema";
import type {
  BlockDragState,
  BlockDropIndicator,
  MarginSelectionState,
  MarqueeSelectionState,
} from "./selection-model";

type BlockDragOptions = {
  currentPageIsEditable: () => boolean;
  normalizeBlockIds: (blockIds: string[]) => string[];
  editor: NodiEditor;
  setBlockSelectionState: (blockIds: string[], anchorId?: string) => void;
  setFocusedBlockId: Dispatch<SetStateAction<string | null>>;
  setNotice: ShowNotice;
  blockDragRef: RefObject<BlockDragState | null>;
  setIsBlockDragging: Dispatch<SetStateAction<boolean>>;
  setBlockDropIndicator: Dispatch<SetStateAction<BlockDropIndicator | null>>;
  getEventBlockId: (
    target: EventTarget | null,
    clientX?: number,
    clientY?: number,
  ) => string | undefined;
  getLiveSelectedBlockIds: () => string[];
  suppressEditorClickRef: RefObject<boolean>;
  getBlockElementAtPoint: (
    clientX: number,
    clientY: number,
  ) => HTMLElement | null;
  beginMarqueeSelection: (
    event: ReactPointerEvent<HTMLDivElement>,
    clickedBlockId: string | null,
    preserveClick?: boolean,
  ) => void;
  blockSelectionModeRef: RefObject<boolean>;
  clearBlockSelection: () => void;
  isPointOverRenderedText: (
    container: HTMLElement,
    clientX: number,
    clientY: number,
  ) => boolean;
  marginSelectionRef: RefObject<MarginSelectionState | null>;
  selectSingleBlock: (blockId: string) => void;
  editorContextRef: RefObject<HTMLDivElement | null>;
  marqueeSelectionRef: RefObject<MarqueeSelectionState | null>;
  updateMarqueeSelection: (
    event: ReactPointerEvent<HTMLDivElement>,
    marqueeState: NonNullable<MarqueeSelectionState | null>,
  ) => void;
  selectBlockRange: (anchorId: string, targetId: string) => void;
  finishMarqueeSelection: (event: ReactPointerEvent<HTMLDivElement>) => boolean;
};

export function createBlockDrag({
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
}: BlockDragOptions) {
  const moveBlocksToDropTarget = (
    blockIds: string[],
    targetBlockId: string,
    placement: "before" | "after" | "nested",
  ) => {
    if (!currentPageIsEditable()) return;
    const selected = new Set(normalizeBlockIds(blockIds));
    if (selected.size === 0 || selected.has(targetBlockId)) return;

    type EditorBlock = NonNullable<ReturnType<typeof editor.getBlock>>;
    const movingBlocks: EditorBlock[] = [];
    const collectMovingBlocks = (blocks: readonly EditorBlock[]) => {
      blocks.forEach((block) => {
        if (selected.has(block.id)) movingBlocks.push(block);
        else collectMovingBlocks(block.children as readonly EditorBlock[]);
      });
    };
    collectMovingBlocks(editor.document as readonly EditorBlock[]);
    if (movingBlocks.length === 0) return;

    const removeSelected = (blocks: readonly EditorBlock[]): EditorBlock[] =>
      blocks
        .filter((block) => !selected.has(block.id))
        .map((block) => ({
          ...block,
          children: removeSelected(block.children as readonly EditorBlock[]),
        })) as EditorBlock[];
    let inserted = false;
    const insertAtTarget = (blocks: readonly EditorBlock[]): EditorBlock[] => {
      const next: EditorBlock[] = [];
      blocks.forEach((block) => {
        if (block.id === targetBlockId && placement === "before") {
          next.push(...movingBlocks);
          inserted = true;
        }
        const children = insertAtTarget(
          block.children as readonly EditorBlock[],
        );
        const nextBlock =
          block.id === targetBlockId && placement === "nested"
            ? ({
                ...block,
                children: [...children, ...movingBlocks],
              } as EditorBlock)
            : ({ ...block, children } as EditorBlock);
        if (block.id === targetBlockId && placement === "nested")
          inserted = true;
        next.push(nextBlock);
        if (block.id === targetBlockId && placement === "after") {
          next.push(...movingBlocks);
          inserted = true;
        }
      });
      return next;
    };
    const nextDocument = insertAtTarget(
      removeSelected(editor.document as readonly EditorBlock[]),
    );
    if (!inserted) return;
    const nextIds = movingBlocks.map((block) => block.id);

    editor.replaceBlocks(editor.document, nextDocument as never);
    setBlockSelectionState(nextIds, nextIds[0]);
    setFocusedBlockId(nextIds[0]);
    setNotice(`블록 ${nextIds.length}개를 이동했어요`);
  };

  const finishBlockDrag = () => {
    blockDragRef.current = null;
    setIsBlockDragging(false);
    setBlockDropIndicator(null);
  };

  const handleEditorPointerDown = (
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    if (!event.currentTarget.contains(event.target as Node)) return;
    if (!currentPageIsEditable() || event.button !== 0) return;
    const target = event.target as HTMLElement;
    const dragHandle = target.closest<HTMLElement>(
      ".bn-side-menu button[draggable='true']",
    );
    if (dragHandle) {
      const blockId = getEventBlockId(
        event.target,
        event.clientX,
        event.clientY,
      );
      if (!blockId) return;
      const liveSelection = getLiveSelectedBlockIds();
      const blockIds = liveSelection.includes(blockId)
        ? liveSelection
        : [blockId];
      event.preventDefault();
      event.stopPropagation();
      suppressEditorClickRef.current = true;
      blockDragRef.current = {
        pointerId: event.pointerId,
        blockIds,
        startX: event.clientX,
        startY: event.clientY,
        dragging: false,
        dropTarget: null,
      };
      event.currentTarget.setPointerCapture(event.pointerId);
      event.currentTarget.focus({ preventScroll: true });
      setBlockSelectionState(blockIds, blockId);
      setFocusedBlockId(blockId);
      return;
    }
    if (
      target.closest(
        "[data-nodi-block-selection-ignore='true'], [data-content-type='table'], .database-block, .bn-side-menu, button, input, textarea, select, [role='button'], [role='menu'], .database-scrollbar",
      )
    )
      return;
    const blockElement = getBlockElementAtPoint(event.clientX, event.clientY);
    const blockId = blockElement?.dataset.id;
    if (!blockId || !blockElement) {
      if (
        target.matches(
          ".block-editor-context-target, .block-selection-gutter, .bn-container, .bn-editor, .bn-block-group",
        )
      ) {
        beginMarqueeSelection(event, null);
      }
      return;
    }
    const contentElement =
      blockElement?.querySelector<HTMLElement>(":scope > .bn-block-content") ??
      blockElement?.querySelector<HTMLElement>(".bn-block-content");
    if (!contentElement) return;
    const contentRect = contentElement.getBoundingClientRect();
    const isBlockMargin =
      event.clientX < contentRect.left - 6 ||
      event.clientX > contentRect.right + 6;
    const inlineTextContent = target.closest<HTMLElement>(".bn-inline-content");
    const startsInsideWrittenText = Boolean(
      !isBlockMargin &&
        inlineTextContent &&
        !target.closest("[contenteditable='false']") &&
        inlineTextContent.textContent?.trim(),
    );
    if (startsInsideWrittenText) {
      // 여러 줄의 텍스트를 선택하는 동안 세로 이동이 커지더라도
      // 블록 marquee 선택으로 전환하지 않고 네이티브 텍스트 선택을 유지한다.
      if (blockSelectionModeRef.current) clearBlockSelection();
      return;
    }
    const isInlineWhitespace =
      !isBlockMargin &&
      !target.closest(".database-block, [contenteditable='false']") &&
      !isPointOverRenderedText(contentElement, event.clientX, event.clientY);
    if (!isBlockMargin && !isInlineWhitespace) return;

    if (!event.shiftKey) {
      beginMarqueeSelection(
        event,
        isBlockMargin ? null : blockId,
        isInlineWhitespace,
      );
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    suppressEditorClickRef.current = true;
    marginSelectionRef.current = {
      pointerId: event.pointerId,
      anchorId: blockId,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    selectSingleBlock(blockId);
  };

  const handleEditorStagePointerDown = (
    event: ReactPointerEvent<HTMLElement>,
  ) => {
    if (!blockSelectionModeRef.current || event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (editorContextRef.current?.contains(target)) return;
    if (
      target.closest(
        "button, input, textarea, select, [role='button'], [role='menu'], [role='dialog']",
      )
    )
      return;
    clearBlockSelection();
    setFocusedBlockId(null);
  };

  const handleEditorPointerMove = (
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    const marqueeState = marqueeSelectionRef.current;
    if (marqueeState && marqueeState.pointerId === event.pointerId) {
      updateMarqueeSelection(event, marqueeState);
      return;
    }

    const dragState = blockDragRef.current;
    if (dragState && dragState.pointerId === event.pointerId) {
      const dragDistance = Math.hypot(
        event.clientX - dragState.startX,
        event.clientY - dragState.startY,
      );
      if (!dragState.dragging && dragDistance < 4) return;
      event.preventDefault();
      event.stopPropagation();
      if (!dragState.dragging) {
        dragState.dragging = true;
        setIsBlockDragging(true);
      }

      const targetElement = getBlockElementAtPoint(
        event.clientX,
        event.clientY,
      );
      const targetBlockId = targetElement?.dataset.id;
      if (!targetBlockId || dragState.blockIds.includes(targetBlockId)) {
        dragState.dropTarget = null;
        setBlockDropIndicator(null);
        return;
      }
      const targetContent =
        targetElement.querySelector<HTMLElement>(
          ":scope > .bn-block-content",
        ) ?? targetElement.querySelector<HTMLElement>(".bn-block-content");
      const targetRect = (
        targetContent ?? targetElement
      ).getBoundingClientRect();
      const targetBlock = editor.getBlock(targetBlockId);
      const canNest =
        targetBlock?.type === "toggleListItem" ||
        (targetBlock?.type === "heading" &&
          Boolean(
            (targetBlock.props as { isToggleable?: boolean }).isToggleable,
          ));
      const placement: "before" | "after" | "nested" =
        canNest &&
        event.clientX > targetRect.left + 28 &&
        event.clientY >= targetRect.top + targetRect.height * 0.38
          ? "nested"
          : event.clientY < targetRect.top + targetRect.height / 2
            ? "before"
            : "after";
      const nextTarget = { blockId: targetBlockId, placement };
      dragState.dropTarget = nextTarget;
      const horizontalPadding = 7;
      const nestedIndent = placement === "nested" ? 26 : 0;
      const nextIndicator = {
        left: targetRect.left - horizontalPadding + nestedIndent,
        top: placement === "before" ? targetRect.top : targetRect.bottom,
        width: Math.max(
          40,
          targetRect.width + horizontalPadding * 2 - nestedIndent,
        ),
        nested: placement === "nested",
      };
      setBlockDropIndicator((current) =>
        current &&
        current.left === nextIndicator.left &&
        current.top === nextIndicator.top &&
        current.width === nextIndicator.width &&
        current.nested === nextIndicator.nested
          ? current
          : nextIndicator,
      );
      return;
    }

    const selection = marginSelectionRef.current;
    if (!selection || selection.pointerId !== event.pointerId) return;
    event.preventDefault();
    const blockId = getBlockElementAtPoint(event.clientX, event.clientY)
      ?.dataset.id;
    if (blockId) selectBlockRange(selection.anchorId, blockId);
  };

  const finishEditorPointerInteraction = (
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    if (finishMarqueeSelection(event)) return;

    const dragState = blockDragRef.current;
    if (dragState && dragState.pointerId === event.pointerId) {
      event.preventDefault();
      event.stopPropagation();
      if (
        event.type === "pointerup" &&
        dragState.dragging &&
        dragState.dropTarget
      ) {
        moveBlocksToDropTarget(
          dragState.blockIds,
          dragState.dropTarget.blockId,
          dragState.dropTarget.placement,
        );
      }
      finishBlockDrag();
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      return;
    }

    const selection = marginSelectionRef.current;
    if (!selection || selection.pointerId !== event.pointerId) return;
    marginSelectionRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  return {
    moveBlocksToDropTarget,
    handleEditorPointerDown,
    handleEditorStagePointerDown,
    handleEditorPointerMove,
    finishEditorPointerInteraction,
  };
}
