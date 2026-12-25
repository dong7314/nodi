import type { Dispatch, RefObject, SetStateAction } from "react";
import { useEffect } from "react";
import {
  REGISTRATION_REQUESTS_CHANGED_EVENT,
  restoreServerAuth,
  type LocalAuthUser,
} from "../../account-store";
import {
  ROOT_PAGE_ID,
  type StoredPage,
  type StoredPages,
} from "../../page-store";
import {
  getHomePageTitle,
  HOME_PAGE_TITLE_STORAGE_KEY,
} from "../workspace/home-model";
import { getStoredUserName, USER_PROFILE_CHANGED_EVENT } from "./profile";

type AccountSynchronizationOptions = {
  loggingOutRef: RefObject<boolean>;
  initialAuthUser: LocalAuthUser | null;
  setAuthUser: Dispatch<SetStateAction<LocalAuthUser | null>>;
  setUserName: Dispatch<SetStateAction<string>>;
  serverWorkspaceReadyRef: RefObject<boolean>;
  setWorkspaceCacheError: Dispatch<SetStateAction<string | null>>;
  workspaceCacheIsCurrent: () => boolean;
  pagesRef: RefObject<StoredPages>;
  updatePage: (
    pageId: string,
    patch: Partial<StoredPage>,
    options?: { preserveUpdatedAt?: boolean },
  ) => StoredPage | null;
  currentPageIdRef: RefObject<string>;
  setTitle: Dispatch<SetStateAction<string>>;
  setRegistrationDirectoryRevision: Dispatch<SetStateAction<number>>;
};

export function useAccountSynchronization({
  loggingOutRef,
  initialAuthUser,
  setAuthUser,
  setUserName,
  serverWorkspaceReadyRef,
  setWorkspaceCacheError,
  workspaceCacheIsCurrent,
  pagesRef,
  updatePage,
  currentPageIdRef,
  setTitle,
  setRegistrationDirectoryRevision,
}: AccountSynchronizationOptions) {
  useEffect(() => {
    let active = true;
    void restoreServerAuth()
      .then((user) => {
        if (!active || loggingOutRef.current) return;
        if (user?.id !== initialAuthUser?.id) {
          window.location.reload();
          return;
        }
        setAuthUser(user);
        setUserName(user?.name ?? "게스트");
      })
      .catch((error) => {
        if (!active) return;
        serverWorkspaceReadyRef.current = false;
        setAuthUser(null);
        setWorkspaceCacheError(
          error instanceof Error
            ? error.message
            : "작업 공간을 안전하게 전환하지 못했어요.",
        );
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const changed = (event: StorageEvent) => {
      if (event.key !== "nodi:auth:session") return;
      const userId = (value: string | null) => {
        try {
          return JSON.parse(value ?? "null")?.userId ?? null;
        } catch {
          return null;
        }
      };
      if (userId(event.oldValue) !== userId(event.newValue))
        window.location.reload();
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, []);

  useEffect(() => {
    const syncUserProfile = () => {
      if (!workspaceCacheIsCurrent()) return;
      const nextUserName = getStoredUserName();
      const nextHomeTitle = getHomePageTitle(nextUserName);
      const previousGeneratedHomeTitle = window.localStorage.getItem(
        HOME_PAGE_TITLE_STORAGE_KEY,
      );
      const homePage = pagesRef.current[ROOT_PAGE_ID];

      setUserName(nextUserName);
      window.localStorage.setItem(HOME_PAGE_TITLE_STORAGE_KEY, nextHomeTitle);

      if (
        homePage &&
        homePage.title !== nextHomeTitle &&
        (!homePage.title ||
          homePage.title === previousGeneratedHomeTitle ||
          homePage.title === "내이름의 홈 공간입니다." ||
          homePage.title === "나의 홈")
      ) {
        updatePage(ROOT_PAGE_ID, { title: nextHomeTitle });
        if (currentPageIdRef.current === ROOT_PAGE_ID) setTitle(nextHomeTitle);
      }
    };

    window.addEventListener("storage", syncUserProfile);
    window.addEventListener(USER_PROFILE_CHANGED_EVENT, syncUserProfile);
    return () => {
      window.removeEventListener("storage", syncUserProfile);
      window.removeEventListener(USER_PROFILE_CHANGED_EVENT, syncUserProfile);
    };
  }, []);

  useEffect(() => {
    const syncRegistrationDirectory = () => {
      setRegistrationDirectoryRevision((current) => current + 1);
    };
    window.addEventListener("storage", syncRegistrationDirectory);
    window.addEventListener(
      REGISTRATION_REQUESTS_CHANGED_EVENT,
      syncRegistrationDirectory,
    );
    return () => {
      window.removeEventListener("storage", syncRegistrationDirectory);
      window.removeEventListener(
        REGISTRATION_REQUESTS_CHANGED_EVENT,
        syncRegistrationDirectory,
      );
    };
  }, []);
}
