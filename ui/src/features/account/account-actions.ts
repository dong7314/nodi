import type { PartialBlock } from "@blocknote/core";
import type { Dispatch, RefObject, SetStateAction } from "react";
import {
  logoutLocalAccount,
  updateLocalAccountProfile,
  type LocalAuthUser,
} from "../../account-store";
import { flushPendingDatabaseSnapshots } from "../../database-cache";
import {
  persistStoredPages,
  type StoredPage,
  type StoredPages,
} from "../../page-store";
import { authApi } from "../../server-api";
import type { NodiAvatarColor } from "../../sharing-store";
import { backupWorkspaceCache } from "../../workspace-cache";
import type { NodiEditor } from "../editor/editor-schema";
import { arePageSettingsEqual } from "../page-settings/page-settings";
import { sameServerValue } from "../sync/page-patch";
import { USER_NAME_STORAGE_KEY, USER_PROFILE_CHANGED_EVENT } from "./profile";

type AccountActionsOptions = {
  setAuthUser: Dispatch<SetStateAction<LocalAuthUser | null>>;
  setNotice: Dispatch<SetStateAction<string | null>>;
  authUser: LocalAuthUser | null;
  workspaceCacheIsCurrent: () => boolean;
  currentPageIdRef: RefObject<string>;
  pagesRef: RefObject<StoredPages>;
  currentPageDraft: (pageId: string) => StoredPage;
  loadingPageRef: RefObject<boolean>;
  editorPageIdRef: RefObject<string>;
  editor: NodiEditor;
  updatePage: (
    pageId: string,
    patch: Partial<StoredPage>,
    options?: { preserveUpdatedAt?: boolean },
  ) => StoredPage | null;
  authenticatingRef: RefObject<boolean>;
  presetApplyVersionRef: RefObject<number>;
  setAuthenticating: Dispatch<SetStateAction<boolean>>;
  loggingOutRef: RefObject<boolean>;
  saveDocument: (options?: { notify?: boolean }) => void;
  flushRealtimeBlockPatch: () => boolean;
  setLoggingOut: Dispatch<SetStateAction<boolean>>;
  serverMutationQueueRef: RefObject<Promise<void>>;
};

export function createAccountActions({
  setAuthUser,
  setNotice,
  authUser,
  workspaceCacheIsCurrent,
  currentPageIdRef,
  pagesRef,
  currentPageDraft,
  loadingPageRef,
  editorPageIdRef,
  editor,
  updatePage,
  authenticatingRef,
  presetApplyVersionRef,
  setAuthenticating,
  loggingOutRef,
  saveDocument,
  flushRealtimeBlockPatch,
  setLoggingOut,
  serverMutationQueueRef,
}: AccountActionsOptions) {
  const updateUserProfile = ({
    name: nextUserName,
    avatarColor,
    avatarIcon,
  }: {
    name: string;
    avatarColor: NodiAvatarColor;
    avatarIcon?: string;
  }) => {
    let storedProfile: Record<string, unknown> = {};
    try {
      const savedProfile = window.localStorage.getItem("nodi:user:profile");
      if (savedProfile)
        storedProfile = JSON.parse(savedProfile) as Record<string, unknown>;
    } catch {
      storedProfile = {};
    }
    window.localStorage.setItem(USER_NAME_STORAGE_KEY, nextUserName);
    window.localStorage.setItem(
      "nodi:user:profile",
      JSON.stringify({
        ...storedProfile,
        name: nextUserName,
        avatarColor,
        avatarIcon,
      }),
    );
    void updateLocalAccountProfile({
      name: nextUserName,
      avatarColor,
      avatarIcon,
    });
    setAuthUser((current) =>
      current
        ? {
            ...current,
            name: nextUserName,
            avatarColor,
            avatarIcon,
          }
        : current,
    );
    window.dispatchEvent(new CustomEvent(USER_PROFILE_CHANGED_EVENT));
    setNotice("계정 프로필을 변경했어요");
    if (authUser) {
      void authApi
        .updateProfile({ name: nextUserName, avatarColor, avatarIcon })
        .then((user) => setAuthUser(user))
        .catch((error) =>
          setNotice(
            error instanceof Error
              ? error.message
              : "프로필을 서버에 저장하지 못했어요",
          ),
        );
    }
  };

  const prepareAuthentication = () => {
    if (!workspaceCacheIsCurrent())
      throw new Error("인증 상태가 변경되었어요. 다시 시도해 주세요.");
    const pageId = currentPageIdRef.current;
    const cached = pagesRef.current[pageId];
    const draft = currentPageDraft(pageId);
    if (
      cached &&
      draft &&
      !loadingPageRef.current &&
      editorPageIdRef.current === pageId
    ) {
      const blocks = editor.document as unknown as PartialBlock[];
      if (
        !sameServerValue(cached.blocks, blocks) ||
        cached.title !== draft.title ||
        !arePageSettingsEqual(cached.settings, draft.settings) ||
        cached.archived !== draft.archived
      ) {
        updatePage(pageId, {
          blocks,
          title: draft.title,
          settings: draft.settings,
          archived: draft.archived,
        });
      }
    }
    try {
      // Flush every in-memory page, including edits that previously exceeded
      // storage capacity. Account activation only imports persisted pages.
      flushPendingDatabaseSnapshots();
      persistStoredPages(pagesRef.current);
    } catch {
      throw new Error(
        "작성 중인 메모를 보관할 저장 공간이 부족해요. 내용은 화면에 유지했습니다. 공간을 확보한 뒤 다시 로그인해 주세요.",
      );
    }
    authenticatingRef.current = true;
    presetApplyVersionRef.current += 1;
    setAuthenticating(true);
  };

  const finishAuthentication = () => {
    authenticatingRef.current = false;
    setAuthenticating(false);
  };

  const logout = async () => {
    if (loggingOutRef.current) return;
    loggingOutRef.current = true;
    presetApplyVersionRef.current += 1;
    try {
      saveDocument();
      flushRealtimeBlockPatch();
      // A previous quota failure may have left newer edits only in memory.
      // Never park an older disk snapshot and discard those edits on reload.
      persistStoredPages(pagesRef.current);
      // Back up before making editors read-only: that transition can reload
      // server table state while an offline draft only exists in memory.
      backupWorkspaceCache();
      setLoggingOut(true);
      await serverMutationQueueRef.current;
      persistStoredPages(pagesRef.current);
      await logoutLocalAccount();
      window.location.reload();
    } catch (error) {
      loggingOutRef.current = false;
      setLoggingOut(false);
      setNotice(
        error instanceof Error
          ? error.message
          : "로그아웃을 완료하지 못했어요.",
      );
    }
  };

  return {
    updateUserProfile,
    prepareAuthentication,
    finishAuthentication,
    logout,
  };
}
