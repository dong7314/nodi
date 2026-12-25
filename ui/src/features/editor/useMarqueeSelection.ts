import type {
  Dispatch,
  PointerEvent as ReactPointerEvent,
  RefObject,
  SetStateAction,
} from "react";
import { useEffect } from "react";
import type {
  BlockSelectionMarquee,
  MarqueeSelectionState,
} from "./selection-model";

type MarqueeSelectionOptions = {
  getLiveSelectedBlockIds: () => string[];
  editorStageRef: RefObject<HTMLElement | null>;
  editorContextRef: RefObject<HTMLDivElement | null>;
  marqueeSelectionRef: RefObject<MarqueeSelectionState | null>;
  suppressEditorClickRef: RefObject<boolean>;
  clearBlockSelection: () => void;
  setBlockSelectionMarquee: Dispatch<
    SetStateAction<BlockSelectionMarquee | null>
  >;
  getOrderedBlockIds: () => string[];
  setBlockSelectionState: (blockIds: string[], anchorId?: string) => void;
  setFocusedBlockId: Dispatch<SetStateAction<string | null>>;
  marqueeApplyFrameRef: RefObject<number | null>;
  marqueeAutoScrollFrameRef: RefObject<number | null>;
  refreshMarqueeSelectionRef: RefObject<(() => void) | null>;
  getBlockElementAtPoint: (
    clientX: number,
    clientY: number,
  ) => HTMLElement | null;
  selectSingleBlock: (blockId: string) => void;
};

export function useMarqueeSelection({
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
}: MarqueeSelectionOptions) {
  const beginMarqueeSelection = (
    event: ReactPointerEvent<HTMLDivElement>,
    clickedBlockId: string | null,
    preserveClick = false,
  ) => {
    const isAdditiveSelection = event.metaKey || event.ctrlKey;
    const initialBlockIds = isAdditiveSelection
      ? getLiveSelectedBlockIds()
      : [];
    const scrollArea = editorStageRef.current;
    const scrollRect = scrollArea?.getBoundingClientRect();
    const editorRect = editorContextRef.current?.getBoundingClientRect();
    const eventTarget = event.target as HTMLElement;
    const spansEditorWidth = Boolean(
      eventTarget.closest(".block-selection-gutter") ||
        (editorRect &&
          (event.clientX < editorRect.left ||
            event.clientX > editorRect.right)),
    );
    marqueeSelectionRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startContentY:
        scrollArea && scrollRect
          ? event.clientY - scrollRect.top + scrollArea.scrollTop
          : event.clientY,
      lastClientX: event.clientX,
      lastClientY: event.clientY,
      dragging: false,
      clickedBlockId,
      initialBlockIds,
      additiveSelection: isAdditiveSelection,
      preserveClick,
      spansEditorWidth,
    };
    if (!preserveClick) {
      event.preventDefault();
      event.stopPropagation();
      event.currentTarget.focus({ preventScroll: true });
      suppressEditorClickRef.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      if (!isAdditiveSelection) clearBlockSelection();
    }
  };

  const applyMarqueeSelection = (
    marqueeState: NonNullable<typeof marqueeSelectionRef.current>,
    clientX: number,
    clientY: number,
  ) => {
    marqueeState.lastClientX = clientX;
    marqueeState.lastClientY = clientY;

    const scrollArea = editorStageRef.current;
    const scrollRect = scrollArea?.getBoundingClientRect();
    const anchoredStartY =
      scrollArea && scrollRect
        ? scrollRect.top + marqueeState.startContentY - scrollArea.scrollTop
        : marqueeState.startY;
    const editorRect = editorContextRef.current?.getBoundingClientRect();
    const marqueeLeft = Math.min(marqueeState.startX, clientX);
    const marqueeRight = Math.max(marqueeState.startX, clientX);
    const hitLeft =
      marqueeState.spansEditorWidth && editorRect
        ? editorRect.left
        : marqueeLeft;
    const top = Math.min(anchoredStartY, clientY);
    const hitRight =
      marqueeState.spansEditorWidth && editorRect
        ? editorRect.right
        : marqueeRight;
    const bottom = Math.max(anchoredStartY, clientY);
    const marquee = {
      left: marqueeLeft,
      top,
      width: marqueeRight - marqueeLeft,
      height: bottom - top,
    };
    setBlockSelectionMarquee((current) =>
      current &&
      current.left === marquee.left &&
      current.top === marquee.top &&
      current.width === marquee.width &&
      current.height === marquee.height
        ? current
        : marquee,
    );

    const root = editorContextRef.current;
    if (!root) return;
    const hitIds = [
      ...root.querySelectorAll<HTMLElement>(
        "[data-node-type='blockContainer']",
      ),
    ]
      .filter((element) => {
        const content =
          element.querySelector<HTMLElement>(":scope > .bn-block-content") ??
          element.querySelector<HTMLElement>(".bn-block-content");
        if (!content) return false;
        const rect = content.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return false;
        return (
          hitLeft <= rect.right &&
          hitRight >= rect.left &&
          top <= rect.bottom &&
          bottom >= rect.top
        );
      })
      .map((element) => element.dataset.id)
      .filter((blockId): blockId is string => Boolean(blockId));
    const nextSelection = [
      ...new Set([...marqueeState.initialBlockIds, ...hitIds]),
    ];
    const orderedIds = getOrderedBlockIds();
    const orderIndex = new Map(
      orderedIds.map((blockId, index) => [blockId, index]),
    );
    nextSelection.sort(
      (first, second) =>
        (orderIndex.get(first) ?? Number.MAX_SAFE_INTEGER) -
        (orderIndex.get(second) ?? Number.MAX_SAFE_INTEGER),
    );
    if (nextSelection.length > 0) {
      setBlockSelectionState(nextSelection, nextSelection[0]);
      setFocusedBlockId(nextSelection.at(-1) ?? nextSelection[0]);
    } else {
      clearBlockSelection();
    }
  };

  const scheduleMarqueeSelection = (
    marqueeState: NonNullable<typeof marqueeSelectionRef.current>,
    clientX: number,
    clientY: number,
  ) => {
    marqueeState.lastClientX = clientX;
    marqueeState.lastClientY = clientY;
    if (marqueeApplyFrameRef.current !== null) return;
    marqueeApplyFrameRef.current = window.requestAnimationFrame(() => {
      marqueeApplyFrameRef.current = null;
      const current = marqueeSelectionRef.current;
      if (!current?.dragging) return;
      applyMarqueeSelection(current, current.lastClientX, current.lastClientY);
    });
  };

  const stopMarqueeAutoScroll = () => {
    if (marqueeAutoScrollFrameRef.current !== null) {
      window.cancelAnimationFrame(marqueeAutoScrollFrameRef.current);
      marqueeAutoScrollFrameRef.current = null;
    }
  };

  const startMarqueeAutoScroll = () => {
    if (marqueeAutoScrollFrameRef.current !== null) return;
    const step = () => {
      marqueeAutoScrollFrameRef.current = null;
      const marqueeState = marqueeSelectionRef.current;
      const scrollArea = editorStageRef.current;
      if (!marqueeState?.dragging || !scrollArea) return;
      const scrollRect = scrollArea.getBoundingClientRect();
      const edgeSize = 64;
      const topDistance = marqueeState.lastClientY - scrollRect.top;
      const bottomDistance = scrollRect.bottom - marqueeState.lastClientY;
      const speed =
        topDistance < edgeSize
          ? -Math.ceil((edgeSize - Math.max(0, topDistance)) / 3)
          : bottomDistance < edgeSize
            ? Math.ceil((edgeSize - Math.max(0, bottomDistance)) / 3)
            : 0;
      if (speed !== 0) {
        const previousScrollTop = scrollArea.scrollTop;
        scrollArea.scrollTop += speed;
        if (scrollArea.scrollTop !== previousScrollTop) {
          scheduleMarqueeSelection(
            marqueeState,
            marqueeState.lastClientX,
            marqueeState.lastClientY,
          );
          marqueeAutoScrollFrameRef.current =
            window.requestAnimationFrame(step);
        }
      }
    };
    marqueeAutoScrollFrameRef.current = window.requestAnimationFrame(step);
  };

  refreshMarqueeSelectionRef.current = () => {
    const marqueeState = marqueeSelectionRef.current;
    if (!marqueeState?.dragging) return;
    scheduleMarqueeSelection(
      marqueeState,
      marqueeState.lastClientX,
      marqueeState.lastClientY,
    );
  };

  useEffect(() => {
    const scrollArea = editorStageRef.current;
    if (!scrollArea) return;
    let frame = 0;
    const handleScroll = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        refreshMarqueeSelectionRef.current?.();
      });
    };
    scrollArea.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.cancelAnimationFrame(frame);
      scrollArea.removeEventListener("scroll", handleScroll);
    };
  }, []);

  const updateMarqueeSelection = (
    event: ReactPointerEvent<HTMLDivElement>,
    marqueeState: NonNullable<typeof marqueeSelectionRef.current>,
  ) => {
    marqueeState.lastClientX = event.clientX;
    marqueeState.lastClientY = event.clientY;
    const deltaX = event.clientX - marqueeState.startX;
    const deltaY = event.clientY - marqueeState.startY;
    const dragDistance = Math.hypot(deltaX, deltaY);
    if (!marqueeState.dragging && dragDistance < 4) return;
    if (!marqueeState.dragging && marqueeState.preserveClick) {
      const currentBlockId = getBlockElementAtPoint(
        event.clientX,
        event.clientY,
      )?.dataset.id;
      const staysOnTextLine =
        currentBlockId === marqueeState.clickedBlockId && Math.abs(deltaY) < 8;
      if (staysOnTextLine) return;
    }

    event.preventDefault();
    event.stopPropagation();
    if (!marqueeState.dragging) {
      marqueeState.dragging = true;
      if (marqueeState.preserveClick) {
        event.currentTarget.focus({ preventScroll: true });
        suppressEditorClickRef.current = true;
        window.getSelection()?.removeAllRanges();
        event.currentTarget.setPointerCapture(event.pointerId);
        if (!marqueeState.additiveSelection) clearBlockSelection();
      }
    }

    scheduleMarqueeSelection(marqueeState, event.clientX, event.clientY);
    startMarqueeAutoScroll();
  };

  const finishMarqueeSelection = (event: ReactPointerEvent<HTMLDivElement>) => {
    const marqueeState = marqueeSelectionRef.current;
    if (!marqueeState || marqueeState.pointerId !== event.pointerId)
      return false;
    if (marqueeState.dragging || !marqueeState.preserveClick) {
      event.preventDefault();
      event.stopPropagation();
    }
    if (
      event.type === "pointerup" &&
      !marqueeState.dragging &&
      !marqueeState.preserveClick
    ) {
      if (marqueeState.clickedBlockId)
        selectSingleBlock(marqueeState.clickedBlockId);
      else clearBlockSelection();
    }
    if (marqueeApplyFrameRef.current !== null) {
      window.cancelAnimationFrame(marqueeApplyFrameRef.current);
      marqueeApplyFrameRef.current = null;
      if (marqueeState.dragging) {
        applyMarqueeSelection(
          marqueeState,
          marqueeState.lastClientX,
          marqueeState.lastClientY,
        );
      }
    }
    marqueeSelectionRef.current = null;
    stopMarqueeAutoScroll();
    setBlockSelectionMarquee(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    return true;
  };

  return {
    beginMarqueeSelection,
    updateMarqueeSelection,
    finishMarqueeSelection,
  };
}
