import type { Dispatch, RefObject, SetStateAction } from "react";
import { useEffect } from "react";
import type { StoredPage, StoredPages } from "../../page-store";
import type { PageSettings } from "../page-settings/page-settings";
import { arePageSettingsEqual } from "../page-settings/page-settings";

type PageMetadataOptions = {
  currentPageIdRef: RefObject<string>;
  editorPageIdRef: RefObject<string>;
  workspaceCacheIsCurrent: () => boolean;
  pagesRef: RefObject<StoredPages>;
  updatePage: (
    pageId: string,
    patch: Partial<StoredPage>,
    options?: { preserveUpdatedAt?: boolean },
  ) => StoredPage | null;
  editorMetadataRef: RefObject<{
    pageId: string;
    title: string;
    settings: PageSettings;
    archived: boolean;
  }>;
  setTitle: Dispatch<SetStateAction<string>>;
  currentPageId: string;
  title: string;
  pageSettings: PageSettings;
  isArchived: boolean;
};

export function usePageMetadata({
  currentPageIdRef,
  editorPageIdRef,
  workspaceCacheIsCurrent,
  pagesRef,
  updatePage,
  editorMetadataRef,
  setTitle,
  currentPageId,
  title,
  pageSettings,
  isArchived,
}: PageMetadataOptions) {
  const persistTitleChange = (value: string) => {
    const pageId = currentPageIdRef.current;
    if (pageId !== editorPageIdRef.current) return;
    // Another tab can finish an account transition before this tab processes
    // its storage event. Never write the old account into that new workspace.
    if (!workspaceCacheIsCurrent()) return;
    const currentPage = pagesRef.current[pageId];
    const nextTitle = value.trim() || "제목 없음";
    if (!currentPage || currentPage.title === nextTitle) return;
    updatePage(pageId, { title: nextTitle });
  };

  const changeTitle = (value: string) => {
    editorMetadataRef.current = { ...editorMetadataRef.current, title: value };
    setTitle(value);
    // Persist before yielding to an external logout/reload. Network writes
    // retain the existing 700ms workspace autosave debounce.
    persistTitleChange(value);
  };

  useEffect(() => {
    if (currentPageId !== currentPageIdRef.current) return;
    persistTitleChange(title);
  }, [title, currentPageId]);

  useEffect(() => {
    if (currentPageId !== currentPageIdRef.current) return;
    const currentPage = pagesRef.current[currentPageId];
    if (
      !currentPage ||
      arePageSettingsEqual(currentPage.settings, pageSettings)
    )
      return;
    updatePage(currentPageId, { settings: pageSettings });
  }, [pageSettings, currentPageId]);

  useEffect(() => {
    if (currentPageId !== currentPageIdRef.current) return;
    const currentPage = pagesRef.current[currentPageId];
    if (!currentPage || currentPage.archived === isArchived) return;
    updatePage(currentPageId, { archived: isArchived });
  }, [isArchived, currentPageId]);

  return {
    changeTitle,
  };
}
