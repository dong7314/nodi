import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ROOT_PAGE_ID,
  type StoredFolders,
  type StoredPages,
} from "../../page-store";
import { getFolderPath } from "./sidebar-model";

export type LibraryFilter = "all" | "recent" | "starred";
type Options = {
  folders: StoredFolders;
  pages: StoredPages;
  currentPageId: string;
  accountId: string | null;
};

// Opening a group is local UI state. Never change folder records, tabs or history.
export function useFolderBrowser({
  folders,
  pages,
  currentPageId,
  accountId,
}: Options) {
  const [filter, selectFilter] = useState<LibraryFilter>("all");
  const [openFolders, setOpenFolders] = useState<Set<string>>(() => new Set());
  const page = pages[currentPageId];
  const currentFolder =
    currentPageId !== ROOT_PAGE_ID &&
    !page?.archived &&
    (page?.permission ?? "owner") === "owner"
      ? (page?.folderId ?? null)
      : null;
  const path = useMemo(
    () => getFolderPath(folders, currentFolder),
    [folders, currentFolder],
  );

  const activePathKey = JSON.stringify([...path]);
  const lastReveal = useRef<string | null>(null);
  useLayoutEffect(() => {
    selectFilter("all");
    lastReveal.current = null;
    setOpenFolders(new Set());
  }, [accountId]);

  // Reveal a document opened from search, a tab or a link, including late hydration.
  // Unrelated folder updates must not undo a manual collapse.
  useLayoutEffect(() => {
    const key = JSON.stringify([currentPageId, activePathKey]);
    const reveal = key !== lastReveal.current;
    lastReveal.current = key;
    setOpenFolders((previous) => {
      const next = new Set([...previous].filter((id) => folders[id]));
      const removed = next.size !== previous.size;
      if (reveal) for (const id of path) next.add(id);
      if (!removed && next.size === previous.size) return previous;
      return next;
    });
  }, [accountId, currentPageId, folders, path, activePathKey]);

  const revealFolder = (id: string | null) => {
    selectFilter("all");
    if (id)
      setOpenFolders(
        (previous) => new Set([...previous, ...getFolderPath(folders, id)]),
      );
  };
  const toggleFolder = (id: string) => {
    setOpenFolders((previous) => {
      const next = new Set(previous);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  return {
    filter,
    selectFilter,
    openFolders,
    activePath: path,
    activePathKey,
    revealFolder,
    toggleFolder,
    collapseAll: () => setOpenFolders(new Set()),
  };
}
