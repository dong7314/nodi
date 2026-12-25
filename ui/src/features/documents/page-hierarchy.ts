import type {
  StoredFolder,
  StoredFolders,
  StoredPage,
  StoredPages,
} from "../../page-store";

export function pageDepth(pages: StoredPages, page: StoredPage) {
  let depth = 0;
  let parentId = page.parentId;
  const seen = new Set([page.id]);
  while (parentId && pages[parentId] && !seen.has(parentId)) {
    seen.add(parentId);
    depth += 1;
    parentId = pages[parentId].parentId;
  }
  return depth;
}

export function folderDepth(folders: StoredFolders, folder: StoredFolder) {
  let depth = 0;
  let parentId = folder.parentId;
  const seen = new Set([folder.id]);
  while (parentId && folders[parentId] && !seen.has(parentId)) {
    seen.add(parentId);
    depth += 1;
    parentId = folders[parentId].parentId;
  }
  return depth;
}

export function getPageLink(pageId: string, isPublic: boolean) {
  const url = new URL(window.location.href);
  url.hash = "";
  url.search = "";
  url.searchParams.set(isPublic ? "publicPage" : "page", pageId);
  return url.toString();
}
