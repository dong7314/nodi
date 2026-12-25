import { useLayoutEffect, useState } from "react";
import {
  APP_THEME_STORAGE_KEY,
  getInitialAppTheme,
  type AppTheme,
} from "./workspace-preferences";

// Covers are document data. Hiding them is a local reading preference.
const SHOW_COVERS_KEY = "nodi:show-covers";
const COVER_MOTION_KEY = "nodi:cover-motion";

function useReadingPreference(key: string, initial: boolean) {
  const [enabled, setEnabled] = useState(() => {
    try {
      const stored = window.localStorage.getItem(key);
      return stored === null ? initial : stored === "true";
    } catch {
      return initial;
    }
  });
  const change = (visible: boolean) => {
    setEnabled(visible);
    try {
      window.localStorage.setItem(key, String(visible));
    } catch {
      // The preference still works during this session.
    }
  };
  return [enabled, change] as const;
}

export function useWorkspaceTheme() {
  const [showCovers, changeCoverVisibility] = useReadingPreference(
    SHOW_COVERS_KEY,
    false,
  );
  const [coverMotion, changeCoverMotion] = useReadingPreference(
    COVER_MOTION_KEY,
    true,
  );
  const [appTheme, setAppTheme] = useState<AppTheme>(getInitialAppTheme);
  const isDarkMode = appTheme === "dark";

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = appTheme;
    document.documentElement.style.colorScheme = appTheme;
    try {
      window.localStorage.setItem(APP_THEME_STORAGE_KEY, appTheme);
    } catch {
      // The selected theme still applies for the current session.
    }
  }, [appTheme]);

  return {
    showCovers,
    changeCoverVisibility,
    coverMotion,
    changeCoverMotion,
    appTheme,
    setAppTheme,
    isDarkMode,
  };
}
