import { useState } from "react";
import { AtSign, ListTodo, MessageCircle, UsersRound } from "lucide-react";
import { NodiUserAvatar } from "../../NodiUserAvatar";
import type { StoredPage } from "../../page-store";
import type { InboxNotification } from "../workspace/inbox-model";
import { HomeMore } from "./HomeMore";
import { HomeSectionBody } from "./HomeSectionBody";
import { pendingTasks, type HomeTask } from "./home-tasks";

const step = 3;
const symbols = { comment: MessageCircle, share: UsersRound, mention: AtSign };

type HomeActivityProps = {
  home: StoredPage;
  recent: StoredPage[];
  notifications: InboxNotification[];
  onOpen: (notification: InboxNotification) => void;
  onOpenTask: (task: HomeTask) => void;
};

function NotificationLink({
  item,
  onOpen,
}: {
  item: InboxNotification;
  onOpen: HomeActivityProps["onOpen"];
}) {
  const Symbol = symbols[item.kind];
  return (
    <button
      type="button"
      className="home-activity-link"
      data-unread={item.unread || undefined}
      aria-label={`${item.unread ? "읽지 않음, " : ""}${item.title}, ${item.description}, ${item.time}`}
      onClick={() => onOpen(item)}
    >
      {item.actor ? (
        <NodiUserAvatar user={item.actor} />
      ) : (
        <span className="home-activity-symbol">
          <Symbol size={15} />
        </span>
      )}
      <span className="home-activity-info">
        <span className="home-activity-title">
          <span>{item.title}</span>
          <small>{item.time}</small>
        </span>
        <span className="home-activity-text">{item.description}</span>
      </span>
    </button>
  );
}

export function HomeActivity({
  home,
  recent,
  notifications,
  onOpen,
  onOpenTask,
}: HomeActivityProps) {
  const [tab, setTab] = useState<"tasks" | "news" | null>(null);
  const [visible, setVisible] = useState(step);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const current = tab ?? (notifications.length ? "news" : "tasks");
  const showTasks = current === "tasks";
  const tasks = showTasks ? pendingTasks(home, recent, visible + 1) : [];
  const hasUnread = notifications.some((item) => item.unread);
  const news = unreadOnly
    ? notifications.filter((item) => item.unread)
    : notifications;
  const count = showTasks ? tasks.length : news.length;

  return (
    <section
      className="home-activity"
      aria-label={showTasks ? "남은 할 일" : "최근 소식"}
    >
      <div className="home-section-head">
        <div className="home-filters" role="group" aria-label="내 활동">
          {(["news", "tasks"] as const).map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={current === id}
              onClick={() => {
                setTab(id);
                if (current !== id) setVisible(step);
              }}
            >
              {id === "news" ? "최근 소식" : "남은 할 일"}
              {id === "news" && hasUnread && (
                <span className="home-unread" aria-hidden />
              )}
            </button>
          ))}
        </div>
        {!showTasks && (unreadOnly || hasUnread) && (
          <button
            type="button"
            className="home-unread-filter"
            aria-pressed={unreadOnly}
            onClick={() => {
              setUnreadOnly(!unreadOnly);
              setVisible(step);
            }}
          >
            안 읽음만
          </button>
        )}
      </div>
      <HomeSectionBody
        key={showTasks ? "tasks" : unreadOnly ? "unread" : "news"}
      >
        <div className="home-note-list">
          {!count && (
            <p className="home-empty">
              {showTasks
                ? "남은 할 일이 없어요."
                : unreadOnly
                  ? "읽지 않은 알림이 없어요."
                  : "아직 받은 알림이 없어요."}
            </p>
          )}
          {showTasks
            ? tasks.slice(0, visible).map((task) => (
                <button
                  type="button"
                  key={`${task.pageId}:${task.blockId ?? task.index}`}
                  className="home-activity-link"
                  aria-label={`${task.text}, ${task.title}에서 보기`}
                  data-tooltip-overflow
                  onClick={() => onOpenTask(task)}
                >
                  <span className="home-activity-symbol">
                    <ListTodo size={16} />
                  </span>
                  <span className="home-activity-info">
                    <span className="home-activity-title">
                      <span data-tooltip-label>{task.text}</span>
                    </span>
                    <span className="home-activity-text">{task.title}</span>
                  </span>
                </button>
              ))
            : news
                .slice(0, visible)
                .map((item) => (
                  <NotificationLink key={item.id} item={item} onOpen={onOpen} />
                ))}
        </div>
        <HomeMore
          count={count}
          step={step}
          visible={visible}
          onChange={setVisible}
        />
      </HomeSectionBody>
    </section>
  );
}
