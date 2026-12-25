import { readLocalAuthUser } from "../../account-store";

export const USER_NAME_STORAGE_KEY = "nodi:user:name";

const USER_PROFILE_STORAGE_KEYS = ["nodi:user:profile", "nodi:auth:user"];

const DEFAULT_USER_NAME = "Lee";

export const USER_PROFILE_CHANGED_EVENT = "nodi:user-profile-changed";

export function getStoredUserName() {
  const authenticatedUser = readLocalAuthUser();
  if (!authenticatedUser) return "게스트";

  try {
    const directName = window.localStorage
      .getItem(USER_NAME_STORAGE_KEY)
      ?.trim();
    if (directName) return directName;

    for (const storageKey of USER_PROFILE_STORAGE_KEYS) {
      const storedProfile = window.localStorage.getItem(storageKey);
      if (!storedProfile) continue;
      const profile = JSON.parse(storedProfile) as {
        name?: unknown;
        displayName?: unknown;
        username?: unknown;
      };
      const profileName = [
        profile.name,
        profile.displayName,
        profile.username,
      ].find(
        (value): value is string =>
          typeof value === "string" && Boolean(value.trim()),
      );
      if (profileName) return profileName.trim();
    }
  } catch {
    // A future authentication provider can replace the local profile source.
  }
  return DEFAULT_USER_NAME;
}
