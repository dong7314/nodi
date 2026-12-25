import type { Dispatch, SetStateAction } from "react";
import type { LocalAuthUser } from "../../account-store";
import {
  canReplyToComment,
  commentBranchIds,
  groupCommentMessages,
  type StoredBlockComments,
} from "../../comment-store";
import { workspaceApi } from "../../server-api";
import { makeId } from "../../types";
import type { NodiEditor } from "../editor/editor-schema";
import type { BlockSelectionActionMenu } from "../editor/selection-model";
import {
  getBlockPreview,
  type ContextMenuState,
} from "../editor/selection-model";
import { storedCommentFromServer } from "../sync/server-mappers";
import type { LocalSaveState } from "../workspace/workspace-model";

type BlockCommentControllerOptions = {
  blockComments: StoredBlockComments;
  currentPageId: string;
  activeCommentBlockId: string | null;
  editor: NodiEditor;
  setNotice: Dispatch<SetStateAction<string | null>>;
  setActiveCommentBlockId: Dispatch<SetStateAction<string | null>>;
  setDrawerPageId: Dispatch<SetStateAction<string | null>>;
  setRightPanel: Dispatch<SetStateAction<"link" | "draft" | "share" | null>>;
  setPageSettingsOpen: Dispatch<SetStateAction<boolean>>;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState | null>>;
  setBlockSelectionActionMenu: Dispatch<
    SetStateAction<BlockSelectionActionMenu | null>
  >;
  canCommentOnCurrentPage: boolean;
  commentDisabledReason: string;
  currentNodiUser: Pick<LocalAuthUser, "id" | "name" | "email">;
  commitBlockComments: (
    updater: (current: StoredBlockComments) => StoredBlockComments,
  ) => void;
  authUser: LocalAuthUser | null;
  setLocalSaveState: Dispatch<SetStateAction<LocalSaveState>>;
};

export function createBlockCommentController({
  blockComments,
  currentPageId,
  activeCommentBlockId,
  editor,
  setNotice,
  setActiveCommentBlockId,
  setDrawerPageId,
  setRightPanel,
  setPageSettingsOpen,
  setContextMenu,
  setBlockSelectionActionMenu,
  canCommentOnCurrentPage,
  commentDisabledReason,
  currentNodiUser,
  commitBlockComments,
  authUser,
  setLocalSaveState,
}: BlockCommentControllerOptions) {
  const currentPageCommentThreads = Object.values(blockComments).filter(
    (thread) => thread.pageId === currentPageId,
  );
  const pageCommentCounts = Object.values(blockComments).reduce<
    Record<string, number>
  >((counts, thread) => {
    if (thread.resolvedAt) return counts;
    counts[thread.pageId] =
      (counts[thread.pageId] ?? 0) + thread.messages.length;
    return counts;
  }, {});
  const activeCommentThread = activeCommentBlockId
    ? currentPageCommentThreads.find(
        (thread) => thread.blockId === activeCommentBlockId,
      )
    : undefined;

  const openBlockComments = (blockId: string) => {
    if (!editor.getBlock(blockId)) {
      setNotice("댓글을 연결할 블록을 찾을 수 없어요");
      return;
    }
    setActiveCommentBlockId(blockId);
    setDrawerPageId(null);
    setRightPanel(null);
    setPageSettingsOpen(false);
    setContextMenu(null);
    setBlockSelectionActionMenu(null);
  };

  const addBlockComment = async (
    blockId: string,
    body: string,
    parentId: string | null,
  ): Promise<boolean> => {
    if (!canCommentOnCurrentPage) {
      setNotice(commentDisabledReason);
      return false;
    }
    const block = editor.getBlock(blockId);
    if (!block) {
      setActiveCommentBlockId(null);
      setNotice("댓글을 연결한 블록이 삭제되었어요");
      return false;
    }
    const now = new Date().toISOString();
    const previous = Object.values(blockComments).find(
      (thread) => thread.pageId === currentPageId && thread.blockId === blockId,
    );
    if (
      parentId !== null &&
      (!previous || !canReplyToComment(previous.messages, parentId))
    ) {
      setNotice("이 댓글에는 답글을 달 수 없어요");
      return false;
    }
    const messageId = makeId("comment");
    const threadId = previous?.id ?? makeId("comment-thread");
    const message = {
      id: messageId,
      parentId,
      authorId: currentNodiUser.id,
      authorName: currentNodiUser.name,
      authorEmail: currentNodiUser.email,
      body,
      createdAt: now,
    };
    const commitLocalComment = () =>
      commitBlockComments((current) => {
        if (previous) {
          return {
            ...current,
            [previous.id]: {
              ...previous,
              blockPreview: getBlockPreview(block),
              messages: [...previous.messages, message],
              resolvedAt: null,
              resolvedBy: null,
              updatedAt: now,
            },
          };
        }
        return {
          ...current,
          [threadId]: {
            id: threadId,
            pageId: currentPageId,
            blockId,
            blockPreview: getBlockPreview(block),
            messages: [message],
            resolvedAt: null,
            resolvedBy: null,
            updatedAt: now,
          },
        };
      });
    if (authUser) {
      try {
        const serverThread = previous
          ? await workspaceApi.addCommentMessage(threadId, {
              id: messageId,
              parentId,
              body,
            })
          : await workspaceApi.createComment(currentPageId, {
              id: threadId,
              blockId,
              blockPreview: getBlockPreview(block),
              body,
            });
        commitBlockComments((current) => ({
          ...current,
          [serverThread.id]: storedCommentFromServer(serverThread),
        }));
        setLocalSaveState("saved");
      } catch (error) {
        setLocalSaveState("error");
        setNotice(
          error instanceof Error
            ? error.message
            : "댓글을 서버에 저장하지 못했어요",
        );
        return false;
      }
    } else {
      commitLocalComment();
    }
    setNotice("블록에 댓글을 남겼어요");
    return true;
  };

  const deleteBlockComment = (threadId: string, commentId: string) => {
    const thread = blockComments[threadId];
    const targetComment = thread?.messages.find(
      (message) => message.id === commentId,
    );
    if (
      !thread ||
      !targetComment ||
      targetComment.authorId !== currentNodiUser.id
    )
      return;
    const commitLocalDelete = () =>
      commitBlockComments((current) => {
        const thread = current[threadId];
        if (!thread) return current;
        const targetComment = thread.messages.find(
          (message) => message.id === commentId,
        );
        if (!targetComment || targetComment.authorId !== currentNodiUser.id)
          return current;
        const deleted = commentBranchIds(
          groupCommentMessages(thread.messages),
          commentId,
        );
        const messages = thread.messages.filter(
          (message) => !deleted.has(message.id),
        );
        if (messages.length === 0) {
          const next = { ...current };
          delete next[threadId];
          return next;
        }
        return {
          ...current,
          [threadId]: {
            ...thread,
            messages,
            updatedAt: new Date().toISOString(),
          },
        };
      });
    if (authUser) {
      void (async () => {
        try {
          await workspaceApi.deleteCommentMessage(threadId, commentId);
          commitLocalDelete();
          setLocalSaveState("saved");
          setNotice("댓글을 삭제했어요");
        } catch (error) {
          setLocalSaveState("error");
          setNotice(
            error instanceof Error ? error.message : "댓글을 삭제하지 못했어요",
          );
        }
      })();
    } else {
      commitLocalDelete();
      setNotice("댓글을 삭제했어요");
    }
  };

  const setBlockCommentResolved = (threadId: string, resolved: boolean) => {
    if (authUser) {
      void workspaceApi
        .resolveComment(threadId, resolved)
        .then((serverThread) => {
          commitBlockComments((current) => ({
            ...current,
            [threadId]: storedCommentFromServer(serverThread),
          }));
          setLocalSaveState("saved");
          setNotice(
            resolved ? "댓글을 해결로 표시했어요" : "댓글을 다시 열었어요",
          );
        })
        .catch((error: unknown) => {
          setLocalSaveState("error");
          setNotice(
            error instanceof Error
              ? error.message
              : "댓글 상태를 저장하지 못했어요",
          );
        });
      return;
    }
    commitBlockComments((current) => {
      const thread = current[threadId];
      if (!thread) return current;
      return {
        ...current,
        [threadId]: {
          ...thread,
          resolvedAt: resolved ? new Date().toISOString() : null,
          resolvedBy: resolved ? currentNodiUser.id : null,
          updatedAt: new Date().toISOString(),
        },
      };
    });
    setNotice(resolved ? "댓글을 해결로 표시했어요" : "댓글을 다시 열었어요");
  };

  return {
    currentPageCommentThreads,
    pageCommentCounts,
    activeCommentThread,
    openBlockComments,
    addBlockComment,
    deleteBlockComment,
    setBlockCommentResolved,
  };
}
