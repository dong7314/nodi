import type { InboxNotification } from "../workspace/inbox-model";

import type { PartialBlock } from "@blocknote/core";
import {
  validCommentMessages,
  type BlockCommentThread,
} from "../../comment-store";
import {
  ROOT_PAGE_ID,
  type StoredFolder,
  type StoredPage,
} from "../../page-store";
import type {
  ServerCommentThread,
  ServerFolder,
  ServerHome,
  ServerNotification,
  ServerPage,
  ServerShare,
} from "../../server-api";
import type { PageShareRecord } from "../../sharing-store";
import { defaultPageSettings } from "../page-settings/page-settings";

export function hydratePublicResourceBlocks(
  blocks: PartialBlock[],
  childPageTitles: Record<string, string>,
): PartialBlock[] {
  return blocks.map((typedBlock) => {
    const block = typedBlock as unknown as {
      type?: string;
      props?: Record<string, unknown>;
      children?: PartialBlock[];
      [key: string]: unknown;
    };
    const props =
      block.type === "childPage" &&
      typeof block.props?.pageId === "string" &&
      childPageTitles[block.props.pageId]
        ? { ...block.props, title: childPageTitles[block.props.pageId] }
        : block.props;
    return {
      ...block,
      props,
      children: block.children
        ? hydratePublicResourceBlocks(block.children, childPageTitles)
        : block.children,
    } as unknown as PartialBlock;
  });
}

export function storedPageFromServer(page: ServerPage): StoredPage {
  return {
    id: page.id,
    parentId: page.parentId,
    folderId: page.folderId,
    order: page.order,
    title: page.title,
    settings: { ...defaultPageSettings, ...page.settings },
    blocks: page.blocks?.length
      ? page.blocks
      : [{ type: "paragraph", content: "" }],
    archived: page.archived,
    favoritedAt: page.favoritedAt,
    createdAt: page.createdAt,
    updatedAt: page.updatedAt,
    ownerId: page.ownerId,
    permission: page.permission,
    revision: page.revision,
  };
}

export function storedHomeFromServer(home: ServerHome): StoredPage {
  return {
    id: ROOT_PAGE_ID,
    parentId: null,
    folderId: null,
    order: 0,
    title: home.title,
    settings: { ...defaultPageSettings, ...home.settings, publicAccess: false },
    blocks: home.blocks?.length
      ? home.blocks
      : [{ type: "paragraph", content: "" }],
    archived: false,
    favoritedAt: null,
    createdAt: home.createdAt,
    updatedAt: home.updatedAt,
    ownerId: home.ownerId,
    permission: "owner",
    revision: home.revision,
  };
}

export function storedFolderFromServer(folder: ServerFolder): StoredFolder {
  return {
    id: folder.id,
    parentId: folder.parentId,
    title: folder.title,
    order: folder.order,
    collapsed: folder.collapsed,
    createdAt: folder.createdAt,
    updatedAt: folder.updatedAt,
  };
}

export function storedShareFromServer(share: ServerShare): PageShareRecord {
  return {
    pageId: share.pageId,
    ownerId: share.owner.id,
    ownerName: share.owner.name,
    members: share.members.map((member) => ({
      userId: member.user.id,
      permission: member.permission,
      sharedAt: member.sharedAt,
      inheritedFromPageId: member.inheritedFromPageId,
      inheritedFromTitle: member.inheritedFromTitle,
      directPermission: member.directPermission,
    })),
    updatedAt: share.updatedAt,
  };
}

export function storedCommentFromServer(
  thread: ServerCommentThread,
): BlockCommentThread {
  return {
    id: thread.id,
    pageId: thread.pageId,
    blockId: thread.blockId,
    blockPreview: thread.blockPreview,
    resolvedAt: thread.resolvedAt,
    resolvedBy: thread.resolvedBy,
    updatedAt: thread.updatedAt,
    messages: validCommentMessages(thread.messages).map((message) => ({
      id: message.id,
      parentId: message.parentId,
      authorId: message.authorId,
      authorName: message.authorName,
      authorEmail: message.authorEmail,
      body: message.body,
      createdAt: message.createdAt,
    })),
  };
}

function notificationTimeLabel(createdAt: string) {
  const elapsed = Math.max(0, Date.now() - new Date(createdAt).getTime());
  const minutes = Math.floor(elapsed / 60_000);
  if (minutes < 1) return "방금 전";
  if (minutes < 60) return `${minutes}분 전`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}시간 전`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}일 전`;
  return new Intl.DateTimeFormat("ko-KR", {
    month: "short",
    day: "numeric",
  }).format(new Date(createdAt));
}

export function inboxNotificationFromServer(
  notification: ServerNotification,
): InboxNotification {
  return {
    id: notification.id,
    kind: notification.kind,
    title: notification.title,
    description: notification.description,
    time: notificationTimeLabel(notification.createdAt),
    unread: notification.readAt === null,
    pageId: notification.pageId,
    actor: notification.actorName
      ? {
          name: notification.actorName,
          email: notification.actorEmail ?? "",
          avatarColor: notification.avatarColor ?? "gray",
          avatarIcon: notification.avatarIcon,
        }
      : undefined,
  };
}
