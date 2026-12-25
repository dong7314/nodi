export type PageNavigationOptions = {
  skipCurrentPageSave?: boolean;
  focusTitle?: boolean;
  historyMode?: "push" | "replace" | "none";
};

export type CollectionSection = "shared" | "trash" | "presets" | "assistant";
export type WorkspaceSection = "pages" | "shared-page" | CollectionSection;

export function isCollectionSection(
  section: WorkspaceSection,
): section is CollectionSection {
  return section !== "pages" && section !== "shared-page";
}

export type LocalSaveState = "saving" | "saved" | "error";
