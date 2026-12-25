import { useCallback, useMemo } from "react";
import {
  readApprovedLocalUsers,
  readRegistrationRequests,
  type LocalAuthUser,
} from "../../account-store";
import { authApi } from "../../server-api";
import type { NodiAvatarColor } from "../../sharing-store";
import { REGISTERED_NODI_USERS } from "../../sharing-store";

type SharingDirectoryOptions = {
  authUser: LocalAuthUser | null;
  serverDirectoryUsers: LocalAuthUser[];
  registrationDirectoryRevision: number;
};

export function useSharingDirectory({
  authUser,
  serverDirectoryUsers,
  registrationDirectoryRevision,
}: SharingDirectoryOptions) {
  const currentNodiUser = useMemo(
    () =>
      authUser
        ? {
            ...authUser,
            avatarColor: authUser.avatarColor as NodiAvatarColor,
          }
        : {
            id: "guest:local",
            name: "게스트",
            email: "guest@nodi.local",
            avatarColor: "gray" as const,
            role: "member" as const,
          },
    [authUser],
  );
  const registeredNodiUsers = useMemo(() => {
    if (authUser) {
      return serverDirectoryUsers.map((user) => ({
        ...user,
        avatarColor: user.avatarColor as NodiAvatarColor,
      }));
    }
    const approvedUsers = readRegistrationRequests()
      .filter((request) => request.status === "approved")
      .map((request) => ({
        id: request.id,
        name: request.name,
        email: request.email,
        avatarColor: "gray" as const,
        role: "member" as const,
      }));
    const localUsers = readApprovedLocalUsers().map((user) => ({
      ...user,
      avatarColor: user.avatarColor as NodiAvatarColor,
    }));
    const knownIds = new Set(REGISTERED_NODI_USERS.map((user) => user.id));
    const knownEmails = new Set(
      REGISTERED_NODI_USERS.map((user) => user.email.toLocaleLowerCase()),
    );
    const requestUsers = approvedUsers.filter(
      (user) =>
        !knownIds.has(user.id) &&
        !knownEmails.has(user.email.toLocaleLowerCase()),
    );
    const combinedUsers = [
      ...REGISTERED_NODI_USERS,
      ...localUsers,
      ...requestUsers,
    ];
    return combinedUsers.filter(
      (user, index) =>
        combinedUsers.findIndex(
          (candidate) =>
            candidate.id === user.id ||
            candidate.email.toLocaleLowerCase() ===
              user.email.toLocaleLowerCase(),
        ) === index,
    );
  }, [authUser, registrationDirectoryRevision, serverDirectoryUsers]);
  const searchRegisteredNodiUsers = useCallback(
    async (query: string, signal: AbortSignal) => {
      if (!authUser) return [];
      const users = await authApi.searchUsers(query, signal);
      return users.map((user) => ({
        ...user,
        avatarColor: user.avatarColor as NodiAvatarColor,
      }));
    },
    [authUser?.id],
  );

  return {
    currentNodiUser,
    registeredNodiUsers,
    searchRegisteredNodiUsers,
  };
}
