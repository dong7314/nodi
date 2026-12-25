import { AtSign, Inbox, MessageCircle, UserPlus } from "lucide-react";
import { Button } from "../../components/ui/button";
import { DialogCloseButton } from "../../components/ui/dialog-close-button";
import type { InboxNotification } from "./inbox-model";

type InboxPanelProps = {
  unreadInboxCount: number;
  markAllInboxNotificationsRead: () => void;
  inboxNotifications: InboxNotification[];
  openInboxNotification: (notification: InboxNotification) => void;
  onClose: () => void;
};
export function InboxPanel({
  unreadInboxCount,
  markAllInboxNotificationsRead,
  inboxNotifications,
  openInboxNotification,
  onClose,
}: InboxPanelProps) {
  return (
    <section
      id="sidebar-inbox-popover"
      className="sidebar-inbox-popover"
      role="dialog"
      aria-label="받은 편지함 알림"
    >
      <header>
        <div>
          <strong>받은 편지함</strong>
          {unreadInboxCount > 0 && (
            <span aria-label={`읽지 않은 알림 ${unreadInboxCount}개`}>
              {unreadInboxCount}
            </span>
          )}
        </div>
        {unreadInboxCount > 0 && (
          <Button
            variant="ghost"
            className="dialog-action"
            onClick={markAllInboxNotificationsRead}
          >
            모두 읽음
          </Button>
        )}
        <DialogCloseButton label="받은 편지함 닫기" onClick={onClose} />
      </header>
      <ul className="sidebar-inbox-list">
        {inboxNotifications.length === 0 ? (
          <li className="sidebar-inbox-empty">
            <span>
              <Inbox size={18} />
            </span>
            <strong>새 알림이 없어요.</strong>
          </li>
        ) : (
          inboxNotifications.map((notification) => (
            <li key={notification.id}>
              <button
                className={`sidebar-inbox-notification ${notification.unread ? "is-unread" : ""}`}
                type="button"
                onClick={() => openInboxNotification(notification)}
              >
                <span
                  className={`sidebar-inbox-icon is-${notification.kind}`}
                  aria-hidden="true"
                >
                  {notification.kind === "share" && <UserPlus size={16} />}
                  {notification.kind === "comment" && (
                    <MessageCircle size={16} />
                  )}
                  {notification.kind === "mention" && <AtSign size={16} />}
                </span>
                <span className="sidebar-inbox-copy">
                  <strong title={notification.title}>
                    {notification.title}
                  </strong>
                  {notification.description && (
                    <span title={notification.description}>
                      {notification.description}
                    </span>
                  )}
                  <small>{notification.time}</small>
                </span>
                {notification.unread && <i role="img" aria-label="읽지 않음" />}
              </button>
            </li>
          ))
        )}
      </ul>
    </section>
  );
}
