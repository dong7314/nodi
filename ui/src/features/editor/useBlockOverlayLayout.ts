import type { RefObject } from "react";
import { useLayoutEffect, useRef } from "react";
import type { LocalAuthUser } from "../../account-store";
import type { StoredBlockComments } from "../../comment-store";
import { ROOT_PAGE_ID } from "../../page-store";
import type { ServerRealtimeParticipant } from "../../server-api";

type BlockOverlayLayoutOptions = {
  editorContextRef: RefObject<HTMLDivElement | null>;
  selectedBlockIds: string[];
  currentPageId: string;
  editorStageRef: RefObject<HTMLElement | null>;
  realtimeParticipants: ServerRealtimeParticipant[];
  authUser: LocalAuthUser | null;
  blockComments: StoredBlockComments;
};

export function useBlockOverlayLayout({
  editorContextRef,
  selectedBlockIds,
  currentPageId,
  editorStageRef,
  realtimeParticipants,
  authUser,
  blockComments,
}: BlockOverlayLayoutOptions) {
  const blockSelectionOverlayRefs = useRef(new Map<string, HTMLDivElement>());
  const blockCommentMarkerRefs = useRef(new Map<string, HTMLButtonElement>());
  const blockPresenceMarkerRefs = useRef(new Map<string, HTMLSpanElement>());

  useLayoutEffect(() => {
    const root = editorContextRef.current;
    const editorRoot = root?.querySelector<HTMLElement>(".bn-editor");
    if (!root || !editorRoot || selectedBlockIds.length === 0) return;
    let frame = 0;
    const updateOverlays = () => {
      const rootRect = root.getBoundingClientRect();
      selectedBlockIds.forEach((blockId) => {
        const overlay = blockSelectionOverlayRefs.current.get(blockId);
        const element = root.querySelector<HTMLElement>(
          `[data-node-type='blockContainer'][data-id="${CSS.escape(blockId)}"]`,
        );
        if (!overlay || !element) {
          overlay?.removeAttribute("data-positioned");
          return;
        }
        const rect = element.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) {
          overlay.removeAttribute("data-positioned");
          return;
        }
        // Start at the heading row, below its section margin. Keep the
        // parent's bottom edge so selecting a parent includes its children.
        const heading = element.querySelector<HTMLElement>(
          ':scope > [data-content-type="heading"]',
        );
        const top = heading?.getBoundingClientRect().top ?? rect.top;
        const horizontalInset = currentPageId === ROOT_PAGE_ID ? 0 : 7;
        const verticalGap = Math.min(1, (rect.bottom - top) / 4);
        overlay.style.left = `${rect.left - rootRect.left - horizontalInset}px`;
        overlay.style.top = `${top - rootRect.top + verticalGap}px`;
        overlay.style.width = `${rect.width + horizontalInset * 2}px`;
        overlay.style.height = `${Math.max(2, rect.bottom - top - verticalGap * 2)}px`;
        overlay.dataset.positioned = "true";
      });
    };
    const schedule = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(updateOverlays);
    };
    schedule();
    const resizeObserver = new ResizeObserver(schedule);
    resizeObserver.observe(root);
    resizeObserver.observe(editorRoot);
    const mutationObserver = new MutationObserver(schedule);
    mutationObserver.observe(editorRoot, { subtree: true, childList: true });
    return () => {
      window.cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      mutationObserver.disconnect();
    };
  }, [currentPageId, selectedBlockIds]);

  useLayoutEffect(() => {
    const root = editorContextRef.current;
    if (!root) return;
    const editorRoot = root.querySelector<HTMLElement>(".bn-editor");
    const scrollArea = editorStageRef.current;
    let frame = 0;

    const activeRealtimeParticipants = realtimeParticipants.filter(
      (participant) =>
        participant.activeBlockId && participant.user.id !== authUser?.id,
    );
    const threads = Object.values(blockComments).filter(
      (thread) =>
        thread.pageId === currentPageId &&
        !thread.resolvedAt &&
        thread.messages.length > 0,
    );
    if (!threads.length && !activeRealtimeParticipants.length) return;
    const updatePosition = () => {
      threads.forEach((thread) => {
        const marker = blockCommentMarkerRefs.current.get(thread.blockId);
        const element = root.querySelector<HTMLElement>(
          `[data-node-type='blockContainer'][data-id="${CSS.escape(thread.blockId)}"]`,
        );
        const content =
          element?.querySelector<HTMLElement>(":scope > .bn-block-content") ??
          element?.querySelector<HTMLElement>(".bn-block-content");
        if (!marker || !content) {
          marker?.removeAttribute("data-positioned");
          return;
        }
        const rect = content.getBoundingClientRect();
        const scrollRect = scrollArea?.getBoundingClientRect();
        const topbarBottom =
          document
            .querySelector<HTMLElement>(".topbar")
            ?.getBoundingClientRect().bottom ?? 0;
        const visibleTop = Math.max(0, scrollRect?.top ?? 0, topbarBottom);
        const visibleBottom = Math.min(
          window.innerHeight,
          scrollRect?.bottom ?? window.innerHeight,
        );
        if (
          rect.width <= 0 ||
          rect.height <= 0 ||
          rect.bottom <= visibleTop ||
          rect.top >= visibleBottom
        ) {
          marker.removeAttribute("data-positioned");
          return;
        }
        const markerWidth = marker.offsetWidth || 36;
        const markerCenter = rect.top + Math.min(rect.height / 2, 18);
        const markerOffset = 13;
        const activeEditorCount = activeRealtimeParticipants.filter(
          (participant) => participant.activeBlockId === thread.blockId,
        ).length;
        const presenceWidth =
          activeEditorCount > 0 ? 26 + (activeEditorCount - 1) * 17 + 5 : 0;
        marker.style.left = `${Math.min((scrollRect?.right ?? window.innerWidth) - markerWidth - 10, rect.right + markerOffset + presenceWidth)}px`;
        marker.style.top = `${Math.max(visibleTop + 16, Math.min(visibleBottom - 16, markerCenter))}px`;
        marker.dataset.positioned = "true";
      });

      activeRealtimeParticipants.forEach((participant) => {
        const marker = blockPresenceMarkerRefs.current.get(participant.user.id);
        const blockId = participant.activeBlockId;
        const element = blockId
          ? root.querySelector<HTMLElement>(
              `[data-node-type='blockContainer'][data-id="${CSS.escape(blockId)}"]`,
            )
          : null;
        const content =
          element?.querySelector<HTMLElement>(":scope > .bn-block-content") ??
          element?.querySelector<HTMLElement>(".bn-block-content");
        if (!marker || !content) {
          marker?.removeAttribute("data-positioned");
          return;
        }
        const rect = content.getBoundingClientRect();
        const scrollRect = scrollArea?.getBoundingClientRect();
        const topbarBottom =
          document
            .querySelector<HTMLElement>(".topbar")
            ?.getBoundingClientRect().bottom ?? 0;
        const visibleTop = Math.max(0, scrollRect?.top ?? 0, topbarBottom);
        const visibleBottom = Math.min(
          window.innerHeight,
          scrollRect?.bottom ?? window.innerHeight,
        );
        if (
          rect.width <= 0 ||
          rect.height <= 0 ||
          rect.bottom <= visibleTop ||
          rect.top >= visibleBottom
        ) {
          marker.removeAttribute("data-positioned");
          return;
        }
        const sameBlock = activeRealtimeParticipants.filter(
          (candidate) => candidate.activeBlockId === blockId,
        );
        const participantIndex = Math.max(
          0,
          sameBlock.findIndex(
            (candidate) => candidate.user.id === participant.user.id,
          ),
        );
        const markerCenter = rect.top + Math.min(rect.height / 2, 18);
        marker.style.left = `${Math.min((scrollRect?.right ?? window.innerWidth) - 30, rect.right + 13 + participantIndex * 17)}px`;
        marker.style.top = `${Math.max(visibleTop + 16, Math.min(visibleBottom - 16, markerCenter))}px`;
        marker.style.zIndex = String(76 + sameBlock.length - participantIndex);
        marker.dataset.positioned = "true";
      });
    };

    const schedulePosition = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        updatePosition();
      });
    };
    const resizeObserver = new ResizeObserver(schedulePosition);
    const mutationObserver = new MutationObserver(schedulePosition);
    resizeObserver.observe(root);
    if (scrollArea) resizeObserver.observe(scrollArea);
    if (editorRoot)
      mutationObserver.observe(editorRoot, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    scrollArea?.addEventListener("scroll", updatePosition, { passive: true });
    window.addEventListener("resize", schedulePosition);
    updatePosition();
    return () => {
      window.cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      scrollArea?.removeEventListener("scroll", updatePosition);
      window.removeEventListener("resize", schedulePosition);
    };
  }, [authUser?.id, blockComments, currentPageId, realtimeParticipants]);

  return {
    blockSelectionOverlayRefs,
    blockCommentMarkerRefs,
    blockPresenceMarkerRefs,
  };
}
