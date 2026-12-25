import type { RefObject } from "react";
import { useEffect } from "react";
import type { LocalAuthUser } from "../../account-store";
import { workspaceApi } from "../../server-api";
import type {
  AppTheme,
  NodiPreferences,
} from "../workspace/workspace-preferences";

type PreferenceSyncOptions = {
  authUser: LocalAuthUser | null;
  serverPreferencesReadyRef: RefObject<boolean>;
  serverThemeSnapshotRef: RefObject<AppTheme | null>;
  appTheme: AppTheme;
  serverPreferencesRef: RefObject<NodiPreferences>;
  enqueueServerMutation: (task: () => Promise<void>) => void;
  serverPreferencesRevisionRef: RefObject<number | undefined>;
};

export function usePreferenceSync({
  authUser,
  serverPreferencesReadyRef,
  serverThemeSnapshotRef,
  appTheme,
  serverPreferencesRef,
  enqueueServerMutation,
  serverPreferencesRevisionRef,
}: PreferenceSyncOptions) {
  useEffect(() => {
    if (
      !authUser ||
      !serverPreferencesReadyRef.current ||
      serverThemeSnapshotRef.current === appTheme
    )
      return;
    const nextPreferences = {
      ...serverPreferencesRef.current,
      theme: appTheme,
    };
    enqueueServerMutation(async () => {
      const value = await workspaceApi.updatePreferences(
        nextPreferences,
        serverPreferencesRevisionRef.current,
      );
      serverPreferencesRevisionRef.current = value.revision;
      serverPreferencesRef.current = value.preferences;
      serverThemeSnapshotRef.current = appTheme;
    });
  }, [appTheme, authUser?.id]);
}
