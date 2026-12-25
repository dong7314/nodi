export const BLOCK_COMMENTS_STORAGE_KEY = "nodi:block-comments";
export const BLOCK_COMMENTS_CHANGED_EVENT = "nodi:block-comments-changed";

export type BlockCommentMessage = {
  id: string;
  parentId: string | null;
  authorId: string;
  authorName: string;
  authorEmail: string;
  body: string;
  createdAt: string;
};

export type BlockCommentThread = {
  id: string;
  pageId: string;
  blockId: string;
  blockPreview: string;
  messages: BlockCommentMessage[];
  resolvedAt: string | null;
  resolvedBy: string | null;
  updatedAt: string;
};

export type StoredBlockComments = Record<string, BlockCommentThread>;

// A top-level comment is level 1. A reply always points to its direct parent.
export const MAX_COMMENT_DEPTH = 3;

export function groupCommentMessages(messages: readonly BlockCommentMessage[]) {
  const grouped = new Map<string | null, BlockCommentMessage[]>();
  for (const message of messages) {
    const parentId = message.parentId ?? null;
    const siblings = grouped.get(parentId);
    if (siblings) siblings.push(message);
    else grouped.set(parentId, [message]);
  }
  return grouped;
}

export function commentBranchIds(
  grouped: ReadonlyMap<string | null, readonly BlockCommentMessage[]>,
  id: string,
) {
  const ids = new Set([id]);
  // Set iteration includes newly added descendants and visits each ID once.
  for (const parent of ids) {
    for (const child of grouped.get(parent) ?? []) ids.add(child.id);
  }
  return ids;
}

function indexComments(messages: readonly BlockCommentMessage[]) {
  const byId = new Map<string, BlockCommentMessage>();
  for (const message of messages) {
    if (typeof message?.id === "string" && message.id)
      byId.set(message.id, message);
  }
  return byId;
}

function commentDepth(
  byId: ReadonlyMap<string, BlockCommentMessage>,
  id: string,
) {
  let message = byId.get(id);
  for (let depth = 1; message && depth <= MAX_COMMENT_DEPTH; depth++) {
    if (message.parentId == null) return depth;
    message = byId.get(message.parentId);
  }
  // Orphaned, cyclic and over-depth chains cannot be displayed or replied to.
  return null;
}

export function validCommentMessages(messages: readonly BlockCommentMessage[]) {
  const byId = indexComments(messages);
  return Array.from(byId.values()).filter(
    (message) => commentDepth(byId, message.id) !== null,
  );
}

export function canReplyToComment(
  messages: readonly BlockCommentMessage[],
  id: string,
) {
  const depth = commentDepth(indexComments(messages), id);
  return depth !== null && depth < MAX_COMMENT_DEPTH;
}

export function readStoredBlockComments(): StoredBlockComments {
  try {
    const saved = window.localStorage.getItem(BLOCK_COMMENTS_STORAGE_KEY);
    if (!saved) return {};
    const parsed = JSON.parse(saved) as StoredBlockComments;
    return Object.fromEntries(
      Object.entries(parsed)
        .filter(
          ([, thread]) =>
            thread &&
            typeof thread.id === "string" &&
            typeof thread.pageId === "string" &&
            typeof thread.blockId === "string" &&
            Array.isArray(thread.messages),
        )
        .map(([key, thread]) => [
          key,
          { ...thread, messages: validCommentMessages(thread.messages) },
        ]),
    );
  } catch {
    return {};
  }
}

export function persistStoredBlockComments(comments: StoredBlockComments) {
  window.localStorage.setItem(
    BLOCK_COMMENTS_STORAGE_KEY,
    JSON.stringify(comments),
  );
  window.dispatchEvent(new CustomEvent(BLOCK_COMMENTS_CHANGED_EVENT));
}
