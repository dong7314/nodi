import type { CoverTheme } from "./covers";
import { jsonEqual } from "../../json-equal";
import { toDateInput, type TagColor } from "../../types";

export type { CoverTheme } from "./covers";
export type SettingsTab = "general" | "icon" | "cover";

export type PageProperty = "status" | "tags" | "date";
export type PropertyChoice = { name: string; color: TagColor };

export type PageSettings = {
  icon: string;
  cover: CoverTheme;
  coverPosition?: number;
  fullWidth: boolean;
  smallText: boolean;
  lockPage: boolean;
  publicAccess: boolean;
  showProperties: boolean;
  hiddenProperties?: PageProperty[];
  status: string;
  statusOptions?: PropertyChoice[];
  tagOptions?: PropertyChoice[];
  tags: string[];
  date: string;
};

// Removing a field only hides it on this page, so restoring it recovers its value.
export function isPropertyVisible(settings: PageSettings, field: PageProperty) {
  return !settings.hiddenProperties?.includes(field);
}

export function showsMetadata(settings: PageSettings) {
  return (
    settings.showProperties &&
    (isPropertyVisible(settings, "status") ||
      isPropertyVisible(settings, "tags") ||
      isPropertyVisible(settings, "date"))
  );
}

export function arePageSettingsEqual(
  first: PageSettings,
  second: PageSettings,
) {
  return jsonEqual(first, second);
}

export const defaultPageSettings: PageSettings = {
  icon: "✦",
  cover: "none",
  fullWidth: false,
  smallText: false,
  lockPage: false,
  publicAccess: false,
  showProperties: true,
  status: "초안",
  tags: ["개인"],
  date: toDateInput(new Date()),
};

export const pageStatusOptions: PropertyChoice[] = [
  { name: "초안", color: "gray" },
  { name: "진행 중", color: "blue" },
  { name: "완료", color: "green" },
];
