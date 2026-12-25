import type { Dispatch, RefObject, SetStateAction } from "react";
import type { LocalAuthUser } from "../../account-store";
import { ROOT_PAGE_ID, type StoredPages } from "../../page-store";
import { workspaceApi } from "../../server-api";
import type { NodiUser } from "../../sharing-store";
import type { SharePermission, StoredPageShares } from "../../sharing-store";
import { storedShareFromServer } from "../sync/server-mappers";
import type { LocalSaveState } from "../workspace/workspace-model";

type PageShareActionsOptions = {
  authUser: LocalAuthUser | null;
  setRightPanel: Dispatch<SetStateAction<"link" | "draft" | "share" | null>>;
  setNotice: Dispatch<SetStateAction<string | null>>;
  registeredNodiUsers: (
    | NodiUser
    | {
        id: string;
        name: string;
        email: string;
        avatarColor: "gray";
        role: "member";
      }
  )[];
  pagesRef: RefObject<StoredPages>;
  setServerDirectoryUsers: Dispatch<SetStateAction<LocalAuthUser[]>>;
  commitPageShares: (
    updater: (current: StoredPageShares) => StoredPageShares,
  ) => void;
  refreshInbox: (options?: {
    force?: boolean;
    reportError?: boolean;
  }) => Promise<void>;
  setLocalSaveState: Dispatch<SetStateAction<LocalSaveState>>;
};

export function createPageShareActions({
  authUser,
  setRightPanel,
  setNotice,
  registeredNodiUsers,
  pagesRef,
  setServerDirectoryUsers,
  commitPageShares,
  refreshInbox,
  setLocalSaveState,
}: PageShareActionsOptions) {
  const sharePageWithMember = (
    pageId: string,
    userId: string,
    permission: SharePermission,
  ) => {
    if (!authUser) return;
    if (pageId === ROOT_PAGE_ID) {
      setRightPanel(null);
      setNotice("개인 홈은 다른 사용자와 공유할 수 없어요");
      return;
    }
    const targetUser = registeredNodiUsers.find((user) => user.id === userId);
    const targetPage = pagesRef.current[pageId];
    if (!targetPage) return;
    return (async () => {
      try {
        await workspaceApi.setShare(pageId, userId, permission);
        const refreshed = await workspaceApi.listShares(pageId);
        // Search results can include approved users outside the initial directory
        // page. Keep the returned members available for permission management.
        setServerDirectoryUsers((current) =>
          Array.from(
            new Map([
              ...current.map((user) => [user.id, user] as const),
              ...refreshed.members.map(
                (member) => [member.user.id, member.user] as const,
              ),
            ]).values(),
          ),
        );
        commitPageShares((current) => ({
          ...current,
          [pageId]: storedShareFromServer(refreshed),
        }));
        await refreshInbox({ force: true });
        setLocalSaveState("saved");
        const sharedUser =
          refreshed.members.find((member) => member.user.id === userId)?.user ??
          targetUser;
        setNotice(
          `${sharedUser ? `${sharedUser.name}님에게 ` : ""}“${targetPage.title || "제목 없음"}” 페이지를 공유했어요`,
        );
        return true;
      } catch (error) {
        setLocalSaveState("error");
        setNotice(
          error instanceof Error ? error.message : "페이지를 공유하지 못했어요",
        );
        return false;
      }
    })();
  };

  const updatePageSharePermission = (
    pageId: string,
    userId: string,
    permission: SharePermission,
  ) => {
    if (pageId === ROOT_PAGE_ID || !authUser) return;
    return (async () => {
      try {
        await workspaceApi.setShare(pageId, userId, permission);
        const refreshed = await workspaceApi.listShares(pageId);
        commitPageShares((current) => ({
          ...current,
          [pageId]: storedShareFromServer(refreshed),
        }));
        await refreshInbox({ force: true });
        setLocalSaveState("saved");
        return true;
      } catch (error) {
        setLocalSaveState("error");
        setNotice(
          error instanceof Error
            ? error.message
            : "공유 권한을 변경하지 못했어요",
        );
        return false;
      }
    })();
  };

  const removePageShareMember = (pageId: string, userId: string) => {
    const targetUser = registeredNodiUsers.find((user) => user.id === userId);
    if (!authUser) return;
    return (async () => {
      try {
        await workspaceApi.removeShare(pageId, userId);
        const refreshed = await workspaceApi.listShares(pageId);
        commitPageShares((current) => {
          const next = { ...current };
          if (refreshed.members.length === 0) delete next[pageId];
          else next[pageId] = storedShareFromServer(refreshed);
          return next;
        });
        await refreshInbox({ force: true });
        setLocalSaveState("saved");
        if (targetUser)
          setNotice(
            refreshed.members.some((member) => member.user.id === userId)
              ? `${targetUser.name}님의 직접 공유를 해제했어요. 상위 페이지의 공유 권한은 유지됩니다.`
              : `${targetUser.name}님의 페이지 접근 권한을 제거했어요`,
          );
        return true;
      } catch (error) {
        setLocalSaveState("error");
        setNotice(
          error instanceof Error
            ? error.message
            : "공유 권한을 제거하지 못했어요",
        );
        return false;
      }
    })();
  };

  return {
    sharePageWithMember,
    updatePageSharePermission,
    removePageShareMember,
  };
}
