import type { Dispatch, RefObject, SetStateAction } from "react";
import type { LocalAuthUser } from "../../account-store";
import {
  persistStoredBlockComments,
  type StoredBlockComments,
} from "../../comment-store";
import {
  pageWithLocalOrder,
  persistStoredFolders,
  persistStoredPages,
  type StoredFolders,
  type StoredPages,
} from "../../page-store";
import {
  persistStoredPageShares,
  type StoredPageShares,
} from "../../sharing-store";
import type { LocalSaveState } from "./workspace-model";

type WorkspaceCacheControllerOptions = {
  workspaceCacheIsCurrent: () => boolean;
  pagesRef: RefObject<StoredPages>;
  setPages: Dispatch<SetStateAction<StoredPages>>;
  setLocalSaveState: Dispatch<SetStateAction<LocalSaveState>>;
  localSaveStateTimerRef: RefObject<number | null>;
  authUser: LocalAuthUser | null;
  serverWorkspaceReadyRef: RefObject<boolean>;
  setNotice: Dispatch<SetStateAction<string | null>>;
  foldersRef: RefObject<StoredFolders>;
  setFolders: Dispatch<SetStateAction<StoredFolders>>;
  setPageShares: Dispatch<SetStateAction<StoredPageShares>>;
  setBlockComments: Dispatch<SetStateAction<StoredBlockComments>>;
};

export function createWorkspaceCacheController({
  workspaceCacheIsCurrent,
  pagesRef,
  setPages,
  setLocalSaveState,
  localSaveStateTimerRef,
  authUser,
  serverWorkspaceReadyRef,
  setNotice,
  foldersRef,
  setFolders,
  setPageShares,
  setBlockComments,
}: WorkspaceCacheControllerOptions) {
  const commitPages = (nextPages: StoredPages) => {
    if (!workspaceCacheIsCurrent()) return false;
    for (const [id, page] of Object.entries(nextPages)) {
      if (page !== pagesRef.current[id]) pageWithLocalOrder(page, true);
    }
    pagesRef.current = nextPages;
    setPages(nextPages);
    setLocalSaveState("saving");
    if (localSaveStateTimerRef.current) {
      window.clearTimeout(localSaveStateTimerRef.current);
      localSaveStateTimerRef.current = null;
    }
    try {
      persistStoredPages(nextPages);
      if (!authUser || !serverWorkspaceReadyRef.current) {
        localSaveStateTimerRef.current = window.setTimeout(() => {
          localSaveStateTimerRef.current = null;
          setLocalSaveState("saved");
        }, 320);
      }
      return true;
    } catch {
      setLocalSaveState("error");
      setNotice("로컬 저장 공간이 부족하거나 사용할 수 없어요");
      return false;
    }
  };

  const commitFolders = (nextFolders: StoredFolders) => {
    if (!workspaceCacheIsCurrent()) return;
    foldersRef.current = nextFolders;
    setFolders(nextFolders);
    persistStoredFolders(nextFolders);
  };

  const commitPageShares = (
    updater: (current: StoredPageShares) => StoredPageShares,
  ) => {
    setPageShares((current) => {
      if (!workspaceCacheIsCurrent()) return current;
      const nextPageShares = updater(current);
      persistStoredPageShares(nextPageShares);
      return nextPageShares;
    });
  };

  const commitBlockComments = (
    updater: (current: StoredBlockComments) => StoredBlockComments,
  ) => {
    setBlockComments((current) => {
      if (!workspaceCacheIsCurrent()) return current;
      const nextComments = updater(current);
      persistStoredBlockComments(nextComments);
      return nextComments;
    });
  };

  // Receiving a server version must finish updating memory and the editor even
  // when the optional disk cache is full. Keep this separate from local edits,
  // which advance the local write order through commitPages.
  const cacheServerPages = (nextPages: StoredPages) => {
    try {
      persistStoredPages(nextPages);
      return true;
    } catch {
      setLocalSaveState("error");
      setNotice(
        "로컬 저장 공간이 부족하거나 사용할 수 없어요. 현재 화면의 내용은 유지돼요.",
      );
      return false;
    }
  };

  return {
    commitPages,
    commitFolders,
    commitPageShares,
    commitBlockComments,
    cacheServerPages,
  };
}
