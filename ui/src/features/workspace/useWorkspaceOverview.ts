import { useMemo } from "react";
import type { LocalAuthUser } from "../../account-store";
import {
  ROOT_PAGE_ID,
  type StoredPage,
  type StoredPages,
} from "../../page-store";
import type { StoredPageShares } from "../../sharing-store";

type WorkspaceOverviewOptions = {
  pageShares: StoredPageShares;
  currentNodiUser: Pick<LocalAuthUser, "id">;
  pages: StoredPages;
  currentPage: StoredPage;
};

export function useWorkspaceOverview({
  pageShares,
  currentNodiUser,
  pages,
  currentPage,
}: WorkspaceOverviewOptions) {
  return useMemo(() => {
    const sharedPageCount = Object.values(pageShares).filter(
      (record) =>
        ((record.ownerId === currentNodiUser.id && record.members.length > 0) ||
          (record.ownerId !== currentNodiUser.id &&
            record.members.some(
              (member) => member.userId === currentNodiUser.id,
            ))) &&
        // Share metadata can arrive before the heavier page bootstrap. An absent
        // local page must not hide the badge; only an explicitly archived page is
        // excluded.
        pages[record.pageId]?.archived !== true,
    ).length;
    const homeRecentPages = Object.values(pages)
      .filter(
        (page) =>
          page.id !== ROOT_PAGE_ID &&
          !page.archived &&
          (page.permission ?? "owner") === "owner",
      )
      .sort((first, second) => second.updatedAt.localeCompare(first.updatedAt));
    const favoritePages = homeRecentPages
      .filter((page) => Boolean(page.favoritedAt))
      .sort((first, second) =>
        (second.favoritedAt ?? "").localeCompare(first.favoritedAt ?? ""),
      );
    const breadcrumbPages = (() => {
      const pageChain: StoredPage[] = [];
      const visitedPageIds = new Set<string>();
      let page: StoredPage | undefined = currentPage;

      while (page && !visitedPageIds.has(page.id)) {
        visitedPageIds.add(page.id);
        pageChain.unshift(page);
        page = page.parentId ? pages[page.parentId] : undefined;
      }

      return pageChain;
    })();
    const personalPageCount = homeRecentPages.length;
    const trashPageCount = Object.values(pages).filter(
      (page) =>
        page.id !== ROOT_PAGE_ID &&
        page.archived &&
        (page.permission ?? "owner") === "owner",
    ).length;

    return {
      sharedPageCount,
      favoritePages,
      homeRecentPages,
      breadcrumbPages,
      personalPageCount,
      trashPageCount,
    };
  }, [pages, pageShares, currentNodiUser.id, currentPage]);
}
