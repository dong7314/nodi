import { TAG_COLORS, type TagColor } from "../../types";
import {
  pageStatusOptions,
  type PageSettings,
  type PropertyChoice,
} from "./page-settings";

export type ChoiceField = "status" | "tags";

export const colorLabels: Record<TagColor, string> = {
  gray: "회색",
  blue: "파랑",
  green: "초록",
  orange: "주황",
  purple: "보라",
  pink: "분홍",
};

export function choiceKey(value: string) {
  return value.normalize("NFC").trim().toLowerCase();
}

// Include values from older pages even when the reader has a different tag library.
// Only tags deliberately added to this page are serialized into its settings.
export function getPageChoices(
  settings: PageSettings,
  field: ChoiceField,
  library: PropertyChoice[] = [],
) {
  const tags = field === "tags";
  const stored = tags ? settings.tagOptions : settings.statusOptions;
  const initial = Array.isArray(stored)
    ? stored
    : tags
      ? []
      : pageStatusOptions;
  const choices = new Map<string, PropertyChoice>();
  for (const item of initial) {
    if (typeof item?.name !== "string" || !item.name.trim()) continue;
    const color = TAG_COLORS.includes(item.color) ? item.color : "gray";
    choices.set(item.name, { name: item.name, color });
  }
  for (const name of tags ? settings.tags : [settings.status]) {
    if (!name || choices.has(name)) continue;
    const option = tags
      ? library.find((item) => item.name === name)
      : undefined;
    choices.set(name, { name, color: option?.color ?? "gray" });
  }
  return [...choices.values()];
}

export type ChoiceChange =
  | { type: "select"; name: string }
  | { type: "create"; option: PropertyChoice }
  | { type: "edit"; name: string; option: PropertyChoice }
  | { type: "remove"; name: string };

export function applyChoice(
  settings: PageSettings,
  field: ChoiceField,
  choices: PropertyChoice[],
  change: ChoiceChange,
): PageSettings {
  const tags = field === "tags";
  const value = tags ? settings.tags : settings.status ? [settings.status] : [];
  const select = (name: string) => (tags ? [...value, name] : [name]);
  let selected: string[];
  let updated = choices;
  switch (change.type) {
    case "select":
      selected = value.includes(change.name)
        ? value.filter((name) => name !== change.name)
        : select(change.name);
      break;
    case "create":
      selected = select(change.option.name);
      updated = [...choices, change.option];
      break;
    case "edit":
      selected = value.map((name) =>
        name === change.name ? change.option.name : name,
      );
      updated = choices.map((item) =>
        item.name === change.name ? change.option : item,
      );
      break;
    case "remove":
      selected = value.filter((name) => name !== change.name);
      updated = choices.filter((item) => item.name !== change.name);
      break;
  }
  if (tags) return { ...settings, tags: selected, tagOptions: updated };
  return {
    ...settings,
    status: selected[0] ?? "",
    ...(change.type !== "select" && { statusOptions: updated }),
  };
}
