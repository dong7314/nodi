export const APP_THEME_STORAGE_KEY = "nodi:app-theme";

export type AppTheme = "light" | "dark";

export type NodiPreferences = {
  theme?: AppTheme;
  [key: string]: unknown;
};

export function getInitialAppTheme(): AppTheme {
  try {
    return window.localStorage.getItem(APP_THEME_STORAGE_KEY) === "dark"
      ? "dark"
      : "light";
  } catch {
    return "light";
  }
}
