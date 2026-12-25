import {
  CheckCircle2,
  CornerDownRight,
  MessageCircle,
  ArrowUp,
  MessagesSquare,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  commentBranchIds,
  groupCommentMessages,
  MAX_COMMENT_DEPTH,
  type BlockCommentMessage,
  type BlockCommentThread,
} from "./comment-store";
import { Button } from "./components/ui/button";
import { ConfirmDialog } from "./components/ui/confirm-dialog";
import { SidePanelHeader } from "./components/ui/side-panel-header";
import { Textarea } from "./components/ui/input";
import { shortcuts } from "./keyboard-shortcuts";
import { useSidePanelMotion } from "./features/documents/useSidePanelMotion";
import { isComposingKey } from "./ime";
import { NodiUserAvatar } from "./NodiUserAvatar";
import type { NodiUser } from "./sharing-store";

type BlockCommentPanelProps = {
  notice: ReactNode;
  blockId: string;
  onShare?: () => void;
  thread?: BlockCommentThread;
  currentUser: NodiUser;
  registeredUsers: NodiUser[];
  canComment: boolean;
  disabledReason: string;
  onAddComment: (body: string, parentId: string | null) => Promise<boolean>;
  onDeleteComment: (commentId: string) => void;
  onReopen: () => void;
  onClose: () => void;
};

const relativeTime = new Intl.RelativeTimeFormat("ko", { numeric: "auto" });

function formatCommentTime(value: string) {
  const timestamp = new Date(value).getTime();
  const difference = timestamp - Date.now();
  const absoluteDifference = Math.abs(difference);
  if (absoluteDifference < 60_000) return "방금 전";
  if (absoluteDifference < 3_600_000)
    return relativeTime.format(Math.round(difference / 60_000), "minute");
  if (absoluteDifference < 86_400_000)
    return relativeTime.format(Math.round(difference / 3_600_000), "hour");
  if (absoluteDifference < 604_800_000)
    return relativeTime.format(Math.round(difference / 86_400_000), "day");
  return new Intl.DateTimeFormat("ko-KR", {
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(timestamp);
}

export function BlockCommentPanel({
  notice,
  blockId,
  onShare,
  thread,
  currentUser,
  registeredUsers,
  canComment,
  disabledReason,
  onAddComment,
  onDeleteComment,
  onReopen,
  onClose,
}: BlockCommentPanelProps) {
  const [draft, setDraft] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [replyTargetId, setReplyTargetId] = useState<string | null>(null);
  const [pendingDeleteCommentId, setPendingDeleteCommentId] = useState<
    string | null
  >(null);
  const panelRef = useRef<HTMLElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messageListRef = useRef<HTMLDivElement>(null);
  const previousCount = useRef(0);
  const followingLatest = useRef(true);
  const closeWithAnimation = useSidePanelMotion(
    panelRef,
    `[data-id="${CSS.escape(blockId)}"]`,
    onClose,
  );
  const isResolved = Boolean(thread?.resolvedAt);
  const messageCount = thread?.messages.length ?? 0;
  const messagesByParent = useMemo(
    () => groupCommentMessages(thread?.messages ?? []),
    [thread?.messages],
  );
  const pendingDeleteComment = pendingDeleteCommentId
    ? thread?.messages.find((message) => message.id === pendingDeleteCommentId)
    : undefined;
  const pendingDeleteReplyCount = pendingDeleteComment
    ? commentBranchIds(messagesByParent, pendingDeleteComment.id).size - 1
    : 0;
  const replyTarget = replyTargetId
    ? thread?.messages.find((message) => message.id === replyTargetId)
    : undefined;
  const canSubmit =
    canComment &&
    !isResolved &&
    !submitting &&
    (!replyTargetId || Boolean(replyTarget)) &&
    Boolean(draft.trim());
  const usersById = useMemo(
    () =>
      new Map([...registeredUsers, currentUser].map((user) => [user.id, user])),
    [currentUser, registeredUsers],
  );
  const usersByEmail = useMemo(
    () =>
      new Map(
        [...registeredUsers, currentUser].map((user) => [
          user.email.toLocaleLowerCase(),
          user,
        ]),
      ),
    [currentUser, registeredUsers],
  );
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isComposingKey(event)) return;
      if (
        event.key === "Escape" &&
        !event.defaultPrevented &&
        !pendingDeleteCommentId
      )
        closeWithAnimation();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [closeWithAnimation, pendingDeleteCommentId]);

  useEffect(() => {
    if (pendingDeleteCommentId) return;

    const handleOutsidePointerDown = (event: PointerEvent) => {
      if (
        (event.target instanceof Element &&
          event.target.closest(
            ".document-tabs, .child-page-block, .block-comment-marker[aria-expanded=false], .page-settings-trigger, .page-symbol",
          )) ||
        !(event.target instanceof Node) ||
        panelRef.current?.contains(event.target)
      ) {
        return;
      }
      closeWithAnimation();
    };

    document.addEventListener("pointerdown", handleOutsidePointerDown, true);
    return () =>
      document.removeEventListener(
        "pointerdown",
        handleOutsidePointerDown,
        true,
      );
  }, [closeWithAnimation, pendingDeleteCommentId]);

  useEffect(() => {
    // Keep the conversation visible without opening a touch keyboard on arrival.
    const target =
      canComment &&
      !isResolved &&
      !window.matchMedia("(pointer: coarse)").matches
        ? textareaRef.current
        : panelRef.current;
    target?.focus({ preventScroll: true });
  }, [canComment, isResolved]);

  useEffect(() => {
    const messageList = messageListRef.current;
    const latest = thread?.messages.at(-1);
    const before = previousCount.current;
    previousCount.current = messageCount;
    if (!messageList || !latest || messageCount <= before) return;
    // Keep the first author in view when the conversation almost fits.
    if (!before && messageList.scrollHeight - messageList.clientHeight < 96)
      return;
    if (latest.authorId !== currentUser.id && !followingLatest.current) return;
    if (latest.parentId && latest.authorId === currentUser.id) {
      const reply = messageList.querySelector<HTMLElement>(
        `[data-message-id="${CSS.escape(latest.id)}"]`,
      );
      if (reply) {
        reply.scrollIntoView({ block: "nearest" });
        return;
      }
    }
    messageList.scrollTop = messageList.scrollHeight;
  }, [messageCount, thread?.messages, currentUser.id]);

  useEffect(() => {
    if (pendingDeleteCommentId && !pendingDeleteComment)
      setPendingDeleteCommentId(null);
  }, [pendingDeleteCommentId, pendingDeleteComment]);

  const resolveMessageUser = (message: BlockCommentMessage): NodiUser =>
    usersById.get(message.authorId) ??
    usersByEmail.get(message.authorEmail.toLocaleLowerCase()) ?? {
      id: message.authorId,
      name: message.authorName,
      email: message.authorEmail,
      avatarColor: "gray",
    };

  const beginReply = (message: BlockCommentMessage) => {
    setReplyTargetId(message.id);
    window.requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const submitComment = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      if (await onAddComment(draft.trim(), replyTargetId)) {
        setDraft("");
        setReplyTargetId(null);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const renderBranch = (
    message: BlockCommentMessage,
    depth: number,
    isThreadAuthor = false,
  ): ReactNode => {
    const isOwnComment = message.authorId === currentUser.id;
    const author = resolveMessageUser(message);
    const canNest = depth < MAX_COMMENT_DEPTH;
    const replies = canNest ? messagesByParent.get(message.id) : undefined;
    return (
      <div
        key={message.id}
        className={
          depth === 1 ? "block-comment-thread" : "block-comment-branch"
        }
      >
        <article
          className={`block-comment-message ${depth > 1 ? "is-reply" : ""}`}
          data-message-id={message.id}
          data-depth={depth}
        >
          <NodiUserAvatar
            user={author}
            className={`block-comment-avatar ${isOwnComment ? "is-profile-avatar" : ""}`}
          />
          <div>
            <header>
              <strong title={message.authorName}>{message.authorName}</strong>
              {isThreadAuthor && <em>작성자</em>}
              <time
                dateTime={message.createdAt}
                title={new Date(message.createdAt).toLocaleString("ko-KR")}
              >
                {formatCommentTime(message.createdAt)}
              </time>
              {isOwnComment && (
                <button
                  type="button"
                  aria-label={message.parentId ? "답글 삭제" : "댓글 삭제"}
                  onClick={() => setPendingDeleteCommentId(message.id)}
                >
                  <Trash2 size={13} />
                </button>
              )}
            </header>
            <p>{message.body}</p>
            {canNest && !isResolved && canComment && (
              <button
                className="block-comment-reply-button"
                type="button"
                disabled={submitting}
                onClick={() => beginReply(message)}
              >
                답글
              </button>
            )}
          </div>
        </article>
        {replies && (
          <div className="block-comment-replies">
            {replies.map((reply) => renderBranch(reply, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      className="side-panel block-comment-panel"
      role="dialog"
      aria-label="블록 댓글"
    >
      <SidePanelHeader
        icon={<MessageCircle size={16} aria-hidden />}
        title="댓글"
        count={messageCount}
        closeLabel="댓글 닫기"
        onClose={() => closeWithAnimation()}
        actions={
          isResolved && (
            <span className="block-comment-resolved">
              <CheckCircle2 size={15} /> 해결됨
            </span>
          )
        }
      />

      <div
        ref={messageListRef}
        className="block-comment-messages"
        onScroll={({ currentTarget }) => {
          followingLatest.current =
            currentTarget.scrollHeight -
              currentTarget.scrollTop -
              currentTarget.clientHeight <
            32;
        }}
      >
        {messageCount > 0 ? (
          messagesByParent
            .get(null)
            ?.map((message, index) => renderBranch(message, 1, index === 0))
        ) : (
          <div className="block-comment-empty">
            <MessagesSquare size={30} strokeWidth={1.5} aria-hidden />
            <strong>아직 댓글이 없어요</strong>
          </div>
        )}
      </div>

      <footer className="block-comment-composer">
        {notice}
        {!canComment ? (
          <div className="block-comment-restricted">
            <span>{disabledReason}</span>
            {onShare && (
              <Button className="dialog-action" onClick={onShare}>
                공유 설정
              </Button>
            )}
          </div>
        ) : isResolved ? (
          <Button
            className="block-comment-reopen-action dialog-action"
            onClick={onReopen}
          >
            댓글 다시 열기
          </Button>
        ) : (
          <div className="block-comment-field">
            {replyTargetId && (
              <div className="block-comment-reply-target">
                <CornerDownRight size={14} aria-hidden />
                {replyTarget ? (
                  <span>
                    <strong>{replyTarget.authorName}</strong>님에게 답글
                  </span>
                ) : (
                  <span role="status">답글을 달 댓글이 삭제됐어요.</span>
                )}
                <button
                  type="button"
                  aria-label="답글 취소"
                  disabled={submitting}
                  onClick={() => {
                    setReplyTargetId(null);
                    textareaRef.current?.focus();
                  }}
                >
                  <X size={14} />
                </button>
              </div>
            )}
            <Textarea
              appearance="inline"
              ref={textareaRef}
              value={draft}
              readOnly={submitting}
              rows={2}
              maxLength={1000}
              placeholder={
                replyTargetId ? "답글을 입력하세요…" : "댓글을 입력하세요…"
              }
              aria-label={replyTargetId ? "답글 입력" : "댓글 입력"}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (isComposingKey(event.nativeEvent)) return;
                if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                  event.preventDefault();
                  submitComment();
                }
              }}
            />
            <div className="block-comment-send">
              <NodiUserAvatar
                user={currentUser}
                className="block-comment-avatar is-current"
              />
              <span>{currentUser.name}</span>
              {draft.length >= 900 ? (
                <small>{draft.length}/1000</small>
              ) : (
                <kbd>{shortcuts.sendComment}</kbd>
              )}
              <button
                type="button"
                disabled={!canSubmit}
                aria-label="댓글 보내기"
                aria-keyshortcuts="Meta+Enter Control+Enter"
                onClick={submitComment}
              >
                <ArrowUp size={18} strokeWidth={2.2} />
              </button>
            </div>
          </div>
        )}
      </footer>
      {pendingDeleteComment && (
        <ConfirmDialog
          ariaLabel={pendingDeleteComment.parentId ? "답글 삭제" : "댓글 삭제"}
          title={
            pendingDeleteComment.parentId
              ? "답글을 삭제할까요?"
              : "댓글을 삭제할까요?"
          }
          description={
            pendingDeleteReplyCount > 0
              ? `하위 답글 ${pendingDeleteReplyCount}개도 함께 삭제돼요. 삭제 후에는 복원할 수 없어요.`
              : pendingDeleteComment.parentId
                ? "삭제한 답글은 복원할 수 없어요."
                : "삭제한 댓글은 복원할 수 없어요."
          }
          confirmLabel="삭제"
          onCancel={() => setPendingDeleteCommentId(null)}
          onConfirm={() => {
            onDeleteComment(pendingDeleteComment.id);
            setPendingDeleteCommentId(null);
          }}
        />
      )}
    </aside>
  );
}
