import type { PartialBlock } from "@blocknote/core";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { useEffect } from "react";
import type { DatabaseState } from "../database/database-model";
import type { StoredBlockComments } from "../../comment-store";
import type { StoredFolders, StoredPages } from "../../page-store";
import { workspaceApi } from "../../server-api";
import type { StoredPageShares } from "../../sharing-store";
import type { NodiEditor } from "../editor/editor-schema";
import type { PageSettings } from "../page-settings/page-settings";
import type {
  LocalSaveState,
  WorkspaceSection,
} from "../workspace/workspace-model";
import {
  hydratePublicResourceBlocks,
  storedPageFromServer,
} from "./server-mappers";

type PublicPageOptions = {
  publicPageId: string | null;
  setLocalSaveState: Dispatch<SetStateAction<LocalSaveState>>;
  setPublicDatabaseStates: Dispatch<
    SetStateAction<Record<string, DatabaseState>>
  >;
  loadingPageRef: RefObject<boolean>;
  pagesRef: RefObject<StoredPages>;
  foldersRef: RefObject<StoredFolders>;
  currentPageIdRef: RefObject<string>;
  setPages: Dispatch<SetStateAction<StoredPages>>;
  setFolders: Dispatch<SetStateAction<StoredFolders>>;
  setPageShares: Dispatch<SetStateAction<StoredPageShares>>;
  setBlockComments: Dispatch<SetStateAction<StoredBlockComments>>;
  setCurrentPageId: Dispatch<SetStateAction<string>>;
  setTitle: Dispatch<SetStateAction<string>>;
  setPageSettings: Dispatch<SetStateAction<PageSettings>>;
  setIsArchived: Dispatch<SetStateAction<boolean>>;
  setWorkspaceSection: Dispatch<SetStateAction<WorkspaceSection>>;
  setSidebarOpen: Dispatch<SetStateAction<boolean>>;
  loadEditorPage: (
    pageId: string,
    blocks: PartialBlock[],
    options?: { focusTitle?: boolean; resetView?: boolean },
  ) => void;
  setNotice: Dispatch<SetStateAction<string | null>>;
  editor: NodiEditor;
};

export function usePublicPage({
  publicPageId,
  setLocalSaveState,
  setPublicDatabaseStates,
  loadingPageRef,
  pagesRef,
  foldersRef,
  currentPageIdRef,
  setPages,
  setFolders,
  setPageShares,
  setBlockComments,
  setCurrentPageId,
  setTitle,
  setPageSettings,
  setIsArchived,
  setWorkspaceSection,
  setSidebarOpen,
  loadEditorPage,
  setNotice,
  editor,
}: PublicPageOptions) {
  useEffect(() => {
    if (!publicPageId) return;
    let active = true;
    setLocalSaveState("saving");
    void workspaceApi
      .getPublicPage(publicPageId)
      .then((payload) => {
        if (!active) return;
        const childPageTitles = Object.fromEntries(
          payload.childPages.map((page) => [page.id, page.title]),
        );
        const hydratedBlocks = hydratePublicResourceBlocks(
          (payload.page.blocks ?? []) as PartialBlock[],
          childPageTitles,
        );
        const publicPage = storedPageFromServer({
          ...payload.page,
          blocks: hydratedBlocks,
          permission: "view",
        });
        setPublicDatabaseStates(
          Object.fromEntries(
            payload.databases.map((database) => [
              database.id,
              database.state as DatabaseState,
            ]),
          ),
        );
        const nextPages = { [publicPage.id]: publicPage };
        loadingPageRef.current = true;
        pagesRef.current = nextPages;
        foldersRef.current = {};
        currentPageIdRef.current = publicPage.id;
        setPages(nextPages);
        setFolders({});
        setPageShares({});
        setBlockComments({});
        setCurrentPageId(publicPage.id);
        setTitle(publicPage.title);
        setPageSettings(publicPage.settings);
        setIsArchived(false);
        setWorkspaceSection("pages");
        setSidebarOpen(false);
        loadEditorPage(publicPage.id, publicPage.blocks);
        setLocalSaveState("saved");
      })
      .catch((error: unknown) => {
        if (!active) return;
        setLocalSaveState("error");
        setNotice(
          error instanceof Error
            ? error.message
            : "공개 페이지를 불러오지 못했어요",
        );
      });
    return () => {
      active = false;
    };
  }, [editor, publicPageId]);
}
