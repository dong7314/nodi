import type { PartialBlock } from "@blocknote/core";
import type { RefObject } from "react";
import type { LocalAuthUser } from "../../account-store";
import {
  ROOT_PAGE_ID,
  type StoredPage,
  type StoredPages,
} from "../../page-store";
import { rememberPageDraft, type PageConflict } from "../../page-sync";
import type { NodiEditor } from "../editor/editor-schema";
import type { PageSettings } from "../page-settings/page-settings";
import { arePageSettingsEqual } from "../page-settings/page-settings";
import {
  CONTENT_STORAGE_KEY,
  PAGE_ARCHIVED_STORAGE_KEY,
  PAGE_SETTINGS_STORAGE_KEY,
  TITLE_STORAGE_KEY,
} from "./page-bootstrap";

type PageDraftOptions = {
  workspaceCacheIsCurrent: () => boolean;
  pagesRef: RefObject<StoredPages>;
  commitPages: (nextPages: StoredPages) => boolean;
  pageConflictsRef: RefObject<Record<string, PageConflict>>;
  serverPagesSnapshotRef: RefObject<StoredPages>;
  authUser: LocalAuthUser | null;
  currentPageId: string;
  loadingPageRef: RefObject<boolean>;
  currentPageIdRef: RefObject<string>;
  editorPageIdRef: RefObject<string>;
  title: string;
  pageSettings: PageSettings;
  isArchived: boolean;
  editor: NodiEditor;
  syncPageImmediately: (pageId: string, options?: { notify?: boolean }) => void;
};

export function createPageDraft({
  workspaceCacheIsCurrent,
  pagesRef,
  commitPages,
  pageConflictsRef,
  serverPagesSnapshotRef,
  authUser,
  currentPageId,
  loadingPageRef,
  currentPageIdRef,
  editorPageIdRef,
  title,
  pageSettings,
  isArchived,
  editor,
  syncPageImmediately,
}: PageDraftOptions) {
  const updatePage = (
    pageId: string,
    patch: Partial<StoredPage>,
    options: { preserveUpdatedAt?: boolean } = {},
  ): StoredPage | null => {
    if (!workspaceCacheIsCurrent()) return null;
    const page = pagesRef.current[pageId];
    if (!page || page.permission === "view") return null;
    const safePatch =
      pageId === ROOT_PAGE_ID
        ? {
            ...patch,
            favoritedAt: null,
            settings: patch.settings
              ? { ...patch.settings, publicAccess: false }
              : page.settings,
          }
        : patch;
    const nextPage = {
      ...page,
      ...safePatch,
      updatedAt: options.preserveUpdatedAt
        ? page.updatedAt
        : new Date().toISOString(),
    };
    const pageSaved = commitPages({ ...pagesRef.current, [pageId]: nextPage });

    if (pageId === ROOT_PAGE_ID && pageSaved) {
      try {
        if (patch.blocks)
          window.localStorage.setItem(
            CONTENT_STORAGE_KEY,
            JSON.stringify(patch.blocks),
          );
        if (patch.title !== undefined)
          window.localStorage.setItem(TITLE_STORAGE_KEY, patch.title);
        if (patch.settings)
          window.localStorage.setItem(
            PAGE_SETTINGS_STORAGE_KEY,
            JSON.stringify(nextPage.settings),
          );
        if (patch.archived !== undefined)
          window.localStorage.setItem(
            PAGE_ARCHIVED_STORAGE_KEY,
            String(patch.archived),
          );
      } catch {
        // The canonical `nodi:pages` document is already saved above. These
        // legacy keys only keep older local workspaces compatible.
      }
    }
    const baseline =
      pageConflictsRef.current[pageId]?.base ??
      serverPagesSnapshotRef.current[pageId];
    if (authUser && baseline) rememberPageDraft(nextPage, baseline);
    return pageSaved ? nextPage : null;
  };

  const saveDocument = (options: { notify?: boolean } = {}) => {
    const pageId = currentPageId;
    if (
      loadingPageRef.current ||
      pageId !== currentPageIdRef.current ||
      pageId !== editorPageIdRef.current
    )
      return;
    const currentPage = pagesRef.current[pageId];
    const nextTitle = title.trim() || "제목 없음";
    const hasMetadataChanges = Boolean(
      currentPage &&
        (currentPage.title !== nextTitle ||
          !arePageSettingsEqual(currentPage.settings, pageSettings) ||
          currentPage.archived !== isArchived),
    );
    const savedPage = updatePage(
      pageId,
      {
        blocks: editor.document as unknown as PartialBlock[],
        title: nextTitle,
        settings: pageSettings,
        archived: isArchived,
      },
      { preserveUpdatedAt: !hasMetadataChanges },
    );
    if (savedPage) syncPageImmediately(pageId, options);
  };

  return {
    updatePage,
    saveDocument,
  };
}
