import type { PartialBlock } from "@blocknote/core";
import {
  persistStoredPages,
  readStoredPages,
  ROOT_PAGE_ID,
  type StoredPage,
  type StoredPages,
} from "../../page-store";
import { restorePageDraft } from "../../page-sync";
import type { PageSettings } from "../page-settings/page-settings";
import { defaultPageSettings } from "../page-settings/page-settings";
import {
  getHomePageTitle,
  HOME_PAGE_TITLE_STORAGE_KEY,
} from "../workspace/home-model";

export const CONTENT_STORAGE_KEY = "nodi:quick-note:content";

export const TITLE_STORAGE_KEY = "nodi:quick-note:title";

export const PAGE_SETTINGS_STORAGE_KEY = "nodi:quick-note:page-settings";

export const PAGE_ARCHIVED_STORAGE_KEY = "nodi:quick-note:archived";

export const PAGE_TRASH_STORAGE_KEY = "nodi:quick-note:trash";

export const defaultBlocks: PartialBlock[] = [
  { type: "paragraph", content: "" },
];

// Recognize unedited onboarding notes from earlier versions during guest import.
export const legacyStarterBlocks: PartialBlock[] = [
  {
    type: "paragraph",
    content: "오늘 떠오른 생각을 가볍게 적어보세요.",
  },
  {
    type: "bulletListItem",
    content: "입력창에서 / 를 누르면 다양한 블록을 추가할 수 있어요.",
  },
  {
    type: "checkListItem",
    props: { checked: false },
    content: "가장 중요한 한 가지를 끝내기",
  },
];

function getSavedBlocks(): PartialBlock[] {
  try {
    const saved = window.localStorage.getItem(CONTENT_STORAGE_KEY);
    if (saved) {
      return JSON.parse(saved) as PartialBlock[];
    }
  } catch {
    // A corrupt draft should never prevent opening the editor.
  }
  return defaultBlocks;
}

function getSavedPageSettings(): PageSettings {
  try {
    const saved = window.localStorage.getItem(PAGE_SETTINGS_STORAGE_KEY);
    if (saved) {
      return {
        ...defaultPageSettings,
        ...(JSON.parse(saved) as Partial<PageSettings>),
        publicAccess: false,
      };
    }
  } catch {
    // Settings fall back to a clean, readable page.
  }
  return defaultPageSettings;
}

export function getInitialPages(): StoredPages {
  const homePageTitle = getHomePageTitle();
  const storedPages = readStoredPages();
  if (storedPages?.[ROOT_PAGE_ID]) {
    let changed = false;
    const previousGeneratedHomeTitle = window.localStorage.getItem(
      HOME_PAGE_TITLE_STORAGE_KEY,
    );
    const storedHomeTitle = restorePageDraft(storedPages[ROOT_PAGE_ID]).title;
    const shouldMigrateHomeTitle =
      previousGeneratedHomeTitle !== homePageTitle &&
      (!storedHomeTitle ||
        storedHomeTitle === previousGeneratedHomeTitle ||
        storedHomeTitle === "내이름의 홈 공간입니다." ||
        storedHomeTitle === "나의 홈");
    const normalizedPages = Object.fromEntries(
      Object.values(storedPages)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map((cached, index) => {
          const page = restorePageDraft(cached);
          const normalizedPage: StoredPage = {
            ...page,
            // The personal home is stored separately from the pages tree.
            parentId: page.parentId === ROOT_PAGE_ID ? null : page.parentId,
            title:
              page.id === ROOT_PAGE_ID && shouldMigrateHomeTitle
                ? homePageTitle
                : page.title,
            settings: {
              ...defaultPageSettings,
              ...page.settings,
              publicAccess:
                page.id === ROOT_PAGE_ID
                  ? false
                  : Boolean(page.settings.publicAccess),
            },
            folderId: typeof page.folderId === "string" ? page.folderId : null,
            order: typeof page.order === "number" ? page.order : index,
            favoritedAt:
              page.id === ROOT_PAGE_ID
                ? null
                : typeof page.favoritedAt === "string"
                  ? page.favoritedAt
                  : null,
          };
          if (
            page.folderId === undefined ||
            page.parentId === ROOT_PAGE_ID ||
            page.order === undefined ||
            page.favoritedAt === undefined ||
            page.settings.publicAccess === undefined ||
            (page.id === ROOT_PAGE_ID &&
              (page.favoritedAt !== null || page.settings.publicAccess)) ||
            (page.id === ROOT_PAGE_ID && shouldMigrateHomeTitle)
          )
            changed = true;
          return [page.id, normalizedPage];
        }),
    );
    try {
      if (changed) {
        persistStoredPages(normalizedPages);
        window.localStorage.setItem(
          TITLE_STORAGE_KEY,
          normalizedPages[ROOT_PAGE_ID].title,
        );
      }
      window.localStorage.setItem(HOME_PAGE_TITLE_STORAGE_KEY, homePageTitle);
    } catch {
      // Keep recovered drafts usable even if migration cannot fit on disk.
    }
    return normalizedPages;
  }

  const now = new Date().toISOString();
  const rootPage: StoredPage = {
    id: ROOT_PAGE_ID,
    parentId: null,
    folderId: null,
    order: 0,
    title: homePageTitle,
    settings: getSavedPageSettings(),
    blocks: getSavedBlocks(),
    archived: window.localStorage.getItem(PAGE_ARCHIVED_STORAGE_KEY) === "true",
    favoritedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  const pages = { [ROOT_PAGE_ID]: rootPage };
  persistStoredPages(pages);
  window.localStorage.setItem(TITLE_STORAGE_KEY, homePageTitle);
  window.localStorage.setItem(HOME_PAGE_TITLE_STORAGE_KEY, homePageTitle);
  return pages;
}
