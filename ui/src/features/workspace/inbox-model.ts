import type { NodiUser } from "../../sharing-store";

export type InboxNotification = {
  id: string;
  kind: "share" | "comment" | "mention";
  title: string;
  description: string;
  time: string;
  unread: boolean;
  pageId?: string | null;
  actor?: Pick<NodiUser, "name" | "email" | "avatarColor" | "avatarIcon">;
};
