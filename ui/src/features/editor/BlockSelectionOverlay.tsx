import { MessageCircle } from "lucide-react";
import { NodiUserAvatar } from "../../NodiUserAvatar";
import type { LocalAuthUser } from "../../account-store";
import type { BlockCommentThread } from "../../comment-store";
import type { ServerRealtimeParticipant } from "../../server-api";
import type { NodiAvatarColor } from "../../sharing-store";
import type { BlockSelectionController } from "./useBlockSelection";

type BlockSelectionOverlayProps = {
  selection: Pick<
    BlockSelectionController,
    | "selectedBlockIds"
    | "blockSelectionOverlayRefs"
    | "blockCommentMarkerRefs"
    | "blockPresenceMarkerRefs"
    | "blockDropIndicator"
    | "blockSelectionMarquee"
    | "liveSelectedBlockIds"
  >;
  isAuthenticated: boolean;
  activeCommentBlockId: string | null;
  currentPageCommentThreads: BlockCommentThread[];
  openBlockComments: (blockId: string) => void;
  realtimeParticipants: ServerRealtimeParticipant[];
  authUser: LocalAuthUser | null;
};

export function BlockSelectionOverlay({
  selection,
  isAuthenticated,
  activeCommentBlockId,
  currentPageCommentThreads,
  openBlockComments,
  realtimeParticipants,
  authUser,
}: BlockSelectionOverlayProps) {
  const {
    selectedBlockIds,
    blockSelectionOverlayRefs,
    blockCommentMarkerRefs,
    blockPresenceMarkerRefs,
    blockDropIndicator,
    blockSelectionMarquee,
    liveSelectedBlockIds,
  } = selection;
  return (
    <>
      {selectedBlockIds.map((blockId) => (
        <div
          key={blockId}
          ref={(element) => {
            if (element)
              blockSelectionOverlayRefs.current.set(blockId, element);
            else blockSelectionOverlayRefs.current.delete(blockId);
          }}
          className="block-selected-overlay"
          aria-hidden="true"
        />
      ))}
      {isAuthenticated &&
        currentPageCommentThreads
          .filter((thread) => !thread.resolvedAt && thread.messages.length > 0)
          .map((thread) => (
            <button
              key={thread.blockId}
              ref={(element) => {
                if (element)
                  blockCommentMarkerRefs.current.set(thread.blockId, element);
                else blockCommentMarkerRefs.current.delete(thread.blockId);
              }}
              className="block-comment-marker"
              type="button"
              aria-label={`댓글 ${thread.messages.length}개 열기`}
              aria-expanded={thread.blockId === activeCommentBlockId}
              title={`댓글 ${thread.messages.length}개`}
              onPointerDown={(event) => {
                event.preventDefault();
                event.stopPropagation();
              }}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                openBlockComments(thread.blockId);
              }}
            >
              <MessageCircle size={13} />
              <span>{thread.messages.length}</span>
            </button>
          ))}
      {realtimeParticipants
        .filter(
          (participant) =>
            participant.activeBlockId && participant.user.id !== authUser?.id,
        )
        .map((participant) => (
          <span
            key={participant.user.id}
            ref={(element) => {
              if (element)
                blockPresenceMarkerRefs.current.set(
                  participant.user.id,
                  element,
                );
              else blockPresenceMarkerRefs.current.delete(participant.user.id);
            }}
            className="block-presence-marker"
            title={`${participant.user.name}님이 이 블록을 편집 중입니다`}
            aria-label={`${participant.user.name}님이 편집 중`}
          >
            <NodiUserAvatar
              user={{
                ...participant.user,
                avatarColor: participant.user.avatarColor as NodiAvatarColor,
              }}
            />
          </span>
        ))}
      {blockDropIndicator && (
        <div
          className="block-drop-indicator"
          aria-hidden="true"
          style={{
            left: blockDropIndicator.left,
            top: blockDropIndicator.top,
            width: blockDropIndicator.width,
          }}
        />
      )}
      {blockSelectionMarquee && (
        <div
          className="block-selection-marquee"
          aria-hidden="true"
          style={{
            left: blockSelectionMarquee.left,
            top: blockSelectionMarquee.top,
            width: blockSelectionMarquee.width,
            height: blockSelectionMarquee.height,
          }}
        >
          {liveSelectedBlockIds.length > 0 && (
            <span>{liveSelectedBlockIds.length}개 블록</span>
          )}
        </div>
      )}
    </>
  );
}
