import type { RefObject } from "react";
import { useEffect } from "react";
import type { LocalAuthUser } from "../../account-store";
import {
  ROOT_PAGE_ID,
  type StoredPage,
  type StoredPages,
} from "../../page-store";
import { workspaceApi } from "../../server-api";
import { pageDepth } from "../documents/page-hierarchy";
import { sameServerValue } from "./page-patch";
import { storedPageFromServer } from "./server-mappers";

type PageAutosaveOptions = {
  authUser: LocalAuthUser | null;
  serverWorkspaceReadyRef: RefObject<boolean>;
  serverPagesTimerRef: RefObject<number | null>;
  enqueuePageSave: (task: () => Promise<void>) => void;
  pagesRef: RefObject<StoredPages>;
  serverPagesSnapshotRef: RefObject<StoredPages>;
  savePageToServer: (
    pageId: string,
    retry?: boolean,
    includeRealtimeBlocks?: boolean,
  ) => Promise<void>;
  acknowledgePageSave: (saved: StoredPage) => void;
  pages: StoredPages;
};

export function usePageAutosave({
  authUser,
  serverWorkspaceReadyRef,
  serverPagesTimerRef,
  enqueuePageSave,
  pagesRef,
  serverPagesSnapshotRef,
  savePageToServer,
  acknowledgePageSave,
  pages,
}: PageAutosaveOptions) {
  useEffect(() => {
    if (!authUser || !serverWorkspaceReadyRef.current) return;
    if (serverPagesTimerRef.current)
      window.clearTimeout(serverPagesTimerRef.current);
    serverPagesTimerRef.current = window.setTimeout(() => {
      serverPagesTimerRef.current = null;
      enqueuePageSave(async () => {
        // Queued work must use the latest draft, not the render that scheduled it.
        const after = pagesRef.current;
        const before = serverPagesSnapshotRef.current;
        if (sameServerValue(before, after)) return;
        let firstError: unknown;
        const save = async (id: string) => {
          try {
            await savePageToServer(id);
          } catch (error) {
            firstError ??= error;
          }
        };
        await save(ROOT_PAGE_ID);
        const created = Object.values(after)
          .filter((page) => page.id !== ROOT_PAGE_ID && !before[page.id])
          .sort(
            (left, right) => pageDepth(after, left) - pageDepth(after, right),
          );
        for (const page of created) {
          try {
            acknowledgePageSave(
              storedPageFromServer(await workspaceApi.createPage(page)),
            );
          } catch (error) {
            firstError ??= error;
          }
        }
        for (const page of Object.values(after)) {
          if (page.id === ROOT_PAGE_ID) continue;
          await save(page.id);
          const previous = serverPagesSnapshotRef.current[page.id];
          if (
            previous &&
            Boolean(previous.favoritedAt) !== Boolean(page.favoritedAt)
          ) {
            try {
              await workspaceApi.favoritePage(
                page.id,
                Boolean(page.favoritedAt),
              );
              serverPagesSnapshotRef.current = {
                ...serverPagesSnapshotRef.current,
                [page.id]: { ...previous, favoritedAt: page.favoritedAt },
              };
            } catch (error) {
              firstError ??= error;
            }
          }
        }

        for (const page of Object.values(before)) {
          if (
            page.id !== ROOT_PAGE_ID &&
            !after[page.id] &&
            (page.permission ?? "owner") === "owner"
          ) {
            try {
              await workspaceApi.archivePage(page.id);
            } catch (error) {
              firstError ??= error;
            }
          }
        }
        if (firstError) throw firstError;
      });
    }, 700);
    return () => {
      if (serverPagesTimerRef.current)
        window.clearTimeout(serverPagesTimerRef.current);
      serverPagesTimerRef.current = null;
    };
  }, [pages, authUser?.id]);
}
