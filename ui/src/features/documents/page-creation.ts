import type { BlockNoteEditor, PartialBlock } from "@blocknote/core";
import { insertOrUpdateBlockForSlashMenu } from "@blocknote/core/extensions";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { readLocalAuthUser, type LocalAuthUser } from "../../account-store";
import {
  ROOT_PAGE_ID,
  type StoredFolders,
  type StoredPage,
  type StoredPages,
} from "../../page-store";
import type { StoredPageShares } from "../../sharing-store";
import type { StarterPreset } from "../../starter-presets";
import { makeId } from "../../types";
import type { NodiEditor } from "../editor/editor-schema";
import type { PageSettings } from "../page-settings/page-settings";
import { defaultPageSettings } from "../page-settings/page-settings";
import { getNextSidebarOrder } from "../workspace/sidebar-model";
import type { PageNavigationOptions } from "../workspace/workspace-model";
import { preparePresetBlocks } from "./starter-preset-actions";

// Persist stable identities before the first save, even for nested blocks.
// Only call this on detached copies, after resolving legacy database-{blockId} links.
function assignNewBlockIds(blocks: PartialBlock[]) {
  for (const block of blocks) {
    block.id = makeId("block");
    if (block.children) assignNewBlockIds(block.children);
  }
}

type PageCreationOptions = {
  pageSettings: PageSettings;
  pagesRef: RefObject<StoredPages>;
  currentPageIdRef: RefObject<string>;
  setNotice: Dispatch<SetStateAction<string | null>>;
  editor: NodiEditor;
  foldersRef: RefObject<StoredFolders>;
  authUser: LocalAuthUser | null;
  loggingOutRef: RefObject<boolean>;
  authenticatingRef: RefObject<boolean>;
  presetApplyVersionRef: RefObject<number>;
  workspaceCacheIsCurrent: () => boolean;
  workspaceCacheError: string | null;
  publicPageId: string | null;
  commitPages: (nextPages: StoredPages) => boolean;
  pageSharesRef: RefObject<StoredPageShares>;
  commitPageShares: (
    updater: (current: StoredPageShares) => StoredPageShares,
  ) => void;
  setSidebarCreateMenuOpen: Dispatch<SetStateAction<boolean>>;
  openPage: (pageId: string, options?: PageNavigationOptions) => void;
  setStarterDockPageId: Dispatch<SetStateAction<string | null>>;
  setSelectedStarterPreset: Dispatch<SetStateAction<string | null>>;
  openPagePreview: (pageId: string) => void;
};

export function createPageCreation({
  pageSettings,
  pagesRef,
  currentPageIdRef,
  setNotice,
  editor,
  foldersRef,
  authUser,
  loggingOutRef,
  authenticatingRef,
  presetApplyVersionRef,
  workspaceCacheIsCurrent,
  workspaceCacheError,
  publicPageId,
  commitPages,
  pageSharesRef,
  commitPageShares,
  setSidebarCreateMenuOpen,
  openPage,
  setStarterDockPageId,
  setSelectedStarterPreset,
  openPagePreview,
}: PageCreationOptions) {
  const newPage = (
    folderId: string | null,
    parent?: StoredPage | null,
  ): StoredPage => {
    const now = new Date().toISOString();
    return {
      id: makeId("page"),
      ownerId: parent?.ownerId ?? authUser?.id,
      permission: parent?.permission ?? "owner",
      parentId: parent && parent.id !== ROOT_PAGE_ID ? parent.id : null,
      folderId,
      order: getNextSidebarOrder(pagesRef.current, foldersRef.current, folderId),
      title: "제목 없음",
      settings: { ...defaultPageSettings, tags: [] },
      blocks: [{ type: "paragraph", content: "" }],
      archived: false,
      favoritedAt: null,
      createdAt: now,
      updatedAt: now,
    };
  };

  const createPage = (
    source: "slash" | "sidebar" = "slash",
    requestedFolderId?: string | null,
  ) => {
    const createsChildPageBlock = source === "slash";
    if (
      createsChildPageBlock &&
      (pageSettings.lockPage ||
        pagesRef.current[currentPageIdRef.current]?.permission === "view")
    ) {
      setNotice("페이지 잠금을 해제한 뒤 하위 페이지를 만들 수 있어요");
      return;
    }

    const sourcePageId = createsChildPageBlock
      ? currentPageIdRef.current
      : null;
    const parent = sourcePageId ? pagesRef.current[sourcePageId] : null;
    const folderId =
      requestedFolderId !== undefined
        ? requestedFolderId
        : createsChildPageBlock
          ? (parent?.folderId ?? null)
          : null;
    const nextPage = newPage(folderId, parent);
    const { id: pageId, parentId, createdAt: now } = nextPage;
    if (createsChildPageBlock) {
      const pageBlock = {
        type: "childPage",
        props: { pageId, title: nextPage.title },
      } as unknown as PartialBlock;
      insertOrUpdateBlockForSlashMenu(
        editor as unknown as BlockNoteEditor<any, any, any>,
        pageBlock,
      );
    }

    const nextPages = { ...pagesRef.current };
    if (createsChildPageBlock && sourcePageId && parent) {
      nextPages[sourcePageId] = {
        ...parent,
        blocks: editor.document as unknown as PartialBlock[],
        updatedAt: now,
      };
    }
    commitPages({
      ...nextPages,
      [pageId]: nextPage,
    });
    const parentShare = parentId ? pageSharesRef.current[parentId] : undefined;
    if (parentShare)
      commitPageShares((current) => ({
        ...current,
        [pageId]: {
          ...parentShare,
          pageId,
          updatedAt: now,
          members: parentShare.members.map((member) => ({
            ...member,
            inheritedFromPageId: member.inheritedFromPageId ?? parentId!,
            inheritedFromTitle: member.inheritedFromTitle ?? parent?.title,
            directPermission: undefined,
          })),
        },
      }));
    setSidebarCreateMenuOpen(false);
    if (source === "sidebar") {
      openPage(pageId);
      setStarterDockPageId(pageId);
      setSelectedStarterPreset(null);
    } else {
      openPagePreview(pageId);
    }
  };

  const canCreatePersonalPage = () =>
    !publicPageId &&
    !workspaceCacheError &&
    !loggingOutRef.current &&
    !authenticatingRef.current &&
    workspaceCacheIsCurrent() &&
    readLocalAuthUser()?.id === authUser?.id;

  const openPersonalPage = (
    title: string,
    blocks: PartialBlock[],
    icon = defaultPageSettings.icon,
  ) => {
    const page = newPage(null);
    page.title = title.trim() || page.title;
    page.settings.icon = icon;
    assignNewBlockIds(blocks);
    page.blocks = blocks;
    if (!commitPages({ ...pagesRef.current, [page.id]: page })) return;
    // The collection already saved the outgoing editor on entry. Its hidden
    // document may now be stale, especially after leaving a shared page.
    openPage(page.id, { skipCurrentPageSave: true, focusTitle: false });
  };

  const createFromPreset = async (preset: StarterPreset) => {
    if (!canCreatePersonalPage()) return;
    const request = ++presetApplyVersionRef.current;
    const pageId = currentPageIdRef.current;
    const isCurrentRequest = () =>
      request === presetApplyVersionRef.current &&
      pageId === currentPageIdRef.current &&
      canCreatePersonalPage();
    try {
      const copyBlocks = await preparePresetBlocks(preset, editor);
      if (!isCurrentRequest()) return;
      openPersonalPage(preset.pageTitle, copyBlocks(), preset.icon);
    } catch (error) {
      if (isCurrentRequest())
        setNotice(
          error instanceof Error
            ? error.message
            : "프리셋으로 새 페이지를 만들지 못했어요.",
        );
    }
  };

  const createFromText = (title: string, text: string) => {
    if (!canCreatePersonalPage() || !text.trim()) return;
    // Keep model output literal, including Markdown, links and slash commands.
    const blocks: PartialBlock[] = text.split(/\r\n?|\n/).map((content) => ({
      type: "paragraph",
      content,
    }));
    openPersonalPage(title, blocks);
  };

  return {
    createPage,
    createFromPreset,
    createFromText,
  };
}
