import type { Dispatch, RefObject, SetStateAction } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { LocalAuthUser } from "../../account-store";
import { persistStoredPages, type StoredPages } from "../../page-store";
import { workspaceApi } from "../../server-api";
import {
  persistStoredPageShares,
  type StoredPageShares,
} from "../../sharing-store";
import {
  inboxNotificationFromServer,
  storedPageFromServer,
  storedShareFromServer,
} from "../sync/server-mappers";
import type { InboxNotification } from "./inbox-model";

import type { PageNavigationOptions } from "./workspace-model";

type InboxOptions = {
  authUser: LocalAuthUser | null;
  publicPageId: string | null;
  workspaceCacheIsCurrent: () => boolean;
  pageSharesRef: RefObject<StoredPageShares>;
  setPageShares: Dispatch<SetStateAction<StoredPageShares>>;
  setNotice: Dispatch<SetStateAction<string | null>>;
  pagesRef: RefObject<StoredPages>;
  serverPagesSnapshotRef: RefObject<StoredPages>;
  setPages: Dispatch<SetStateAction<StoredPages>>;
  openPage: (pageId: string, options?: PageNavigationOptions) => void;
};

export function useInbox({
  authUser,
  publicPageId,
  workspaceCacheIsCurrent,
  pageSharesRef,
  setPageShares,
  setNotice,
  pagesRef,
  serverPagesSnapshotRef,
  setPages,
  openPage,
}: InboxOptions) {
  const [inboxOpen, setInboxOpen] = useState(false);
  const [inboxNotifications, setInboxNotifications] = useState<
    InboxNotification[]
  >([]);
  const inboxRefreshPromiseRef = useRef<Promise<void> | null>(null);
  const inboxLastRefreshAtRef = useRef(0);

  const refreshInbox = useCallback(
    (options: { force?: boolean; reportError?: boolean } = {}) => {
      if (!authUser || publicPageId) return Promise.resolve();
      // A share mutation needs a request started after that mutation. An older
      // in-flight poll must neither stand in for it nor overwrite its response.
      if (inboxRefreshPromiseRef.current && !options.force)
        return inboxRefreshPromiseRef.current;
      if (!options.force && Date.now() - inboxLastRefreshAtRef.current < 5_000)
        return Promise.resolve();

      const request = Promise.all([
        workspaceApi.notifications(),
        workspaceApi.listAllShares(),
      ])
        .then(([serverNotifications, serverShares]) => {
          if (
            inboxRefreshPromiseRef.current !== request ||
            !workspaceCacheIsCurrent()
          )
            return;
          const nextPageShares = Object.fromEntries(
            serverShares.map((share) => [
              share.pageId,
              storedShareFromServer(share),
            ]),
          ) as StoredPageShares;
          pageSharesRef.current = nextPageShares;
          persistStoredPageShares(nextPageShares);
          setPageShares(nextPageShares);
          setInboxNotifications(
            serverNotifications.map(inboxNotificationFromServer),
          );
          inboxLastRefreshAtRef.current = Date.now();
        })
        .catch((error: unknown) => {
          if (
            options.reportError &&
            inboxRefreshPromiseRef.current === request &&
            workspaceCacheIsCurrent()
          ) {
            setNotice(
              error instanceof Error
                ? error.message
                : "받은 편지함을 불러오지 못했어요",
            );
          }
        })
        .finally(() => {
          if (inboxRefreshPromiseRef.current === request)
            inboxRefreshPromiseRef.current = null;
        });
      inboxRefreshPromiseRef.current = request;
      return request;
    },
    [authUser?.id, publicPageId],
  );

  useEffect(() => {
    if (!authUser || publicPageId) return;
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void refreshInbox();
    };
    const timer = window.setInterval(refreshWhenVisible, 15_000);
    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [authUser?.id, publicPageId, refreshInbox]);
  const unreadInboxCount = inboxNotifications.filter(
    (notification) => notification.unread,
  ).length;
  const markAllInboxNotificationsRead = () => {
    setInboxNotifications((notifications) =>
      notifications.map((notification) => ({ ...notification, unread: false })),
    );
    if (authUser) {
      void workspaceApi.readAllNotifications().catch((error: unknown) => {
        setNotice(
          error instanceof Error
            ? error.message
            : "알림 읽음 상태를 저장하지 못했어요",
        );
      });
    }
  };
  const openInboxNotification = (notification: InboxNotification) => {
    setInboxNotifications((notifications) =>
      notifications.map((candidate) =>
        candidate.id === notification.id
          ? { ...candidate, unread: false }
          : candidate,
      ),
    );
    if (authUser && notification.unread) {
      void workspaceApi
        .readNotification(notification.id)
        .catch((error: unknown) => {
          setNotice(
            error instanceof Error
              ? error.message
              : "알림 읽음 상태를 저장하지 못했어요",
          );
        });
    }
    if (!notification.pageId) return;
    const openNotificationPage = async () => {
      if (!pagesRef.current[notification.pageId!]) {
        if (!authUser) return;
        try {
          const serverPage = await workspaceApi.getPage(notification.pageId!);
          const sharedPage = storedPageFromServer(serverPage);
          const nextPages = {
            ...pagesRef.current,
            [sharedPage.id]: sharedPage,
          };
          pagesRef.current = nextPages;
          serverPagesSnapshotRef.current = {
            ...serverPagesSnapshotRef.current,
            [sharedPage.id]: sharedPage,
          };
          persistStoredPages(nextPages);
          setPages(nextPages);
        } catch (error) {
          setNotice(
            error instanceof Error
              ? error.message
              : "공유 페이지를 불러오지 못했어요",
          );
          return;
        }
      }
      setInboxOpen(false);
      openPage(notification.pageId!);
    };
    void openNotificationPage();
  };

  return {
    inboxOpen,
    setInboxOpen,
    inboxNotifications,
    setInboxNotifications,
    refreshInbox,
    unreadInboxCount,
    markAllInboxNotificationsRead,
    openInboxNotification,
  };
}
