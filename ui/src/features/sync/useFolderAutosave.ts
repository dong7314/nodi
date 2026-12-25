import type { RefObject } from "react";
import { useEffect } from "react";
import type { LocalAuthUser } from "../../account-store";
import type { StoredFolder, StoredFolders } from "../../page-store";
import { workspaceApi } from "../../server-api";
import { folderDepth } from "../documents/page-hierarchy";
import { sameServerValue } from "./page-patch";

type FolderAutosaveOptions = {
  authUser: LocalAuthUser | null;
  serverWorkspaceReadyRef: RefObject<boolean>;
  serverFoldersTimerRef: RefObject<number | null>;
  folders: StoredFolders;
  enqueueServerMutation: (task: () => Promise<void>) => void;
  serverFoldersSnapshotRef: RefObject<StoredFolders>;
};

export function useFolderAutosave({
  authUser,
  serverWorkspaceReadyRef,
  serverFoldersTimerRef,
  folders,
  enqueueServerMutation,
  serverFoldersSnapshotRef,
}: FolderAutosaveOptions) {
  useEffect(() => {
    if (!authUser || !serverWorkspaceReadyRef.current) return;
    if (serverFoldersTimerRef.current)
      window.clearTimeout(serverFoldersTimerRef.current);
    serverFoldersTimerRef.current = window.setTimeout(() => {
      serverFoldersTimerRef.current = null;
      const after = folders;
      enqueueServerMutation(async () => {
        const before = serverFoldersSnapshotRef.current;
        if (sameServerValue(before, after)) return;
        const created = Object.values(after)
          .filter((folder) => !before[folder.id])
          .sort(
            (left, right) =>
              folderDepth(after, left) - folderDepth(after, right),
          );
        for (const folder of created) await workspaceApi.createFolder(folder);

        for (const folder of Object.values(after)) {
          const previous = before[folder.id];
          if (!previous || sameServerValue(previous, folder)) continue;
          const patch: Pick<StoredFolder, "id"> & Partial<StoredFolder> = {
            id: folder.id,
          };
          for (const key of [
            "parentId",
            "title",
            "order",
            "collapsed",
          ] as const) {
            if (!sameServerValue(previous[key], folder[key]))
              Object.assign(patch, { [key]: folder[key] });
          }
          await workspaceApi.updateFolder(patch);
        }
        for (const folder of Object.values(before)) {
          if (!after[folder.id]) await workspaceApi.deleteFolder(folder.id);
        }
        serverFoldersSnapshotRef.current = after;
      });
    }, 350);
    return () => {
      if (serverFoldersTimerRef.current)
        window.clearTimeout(serverFoldersTimerRef.current);
    };
  }, [folders, authUser?.id]);
}
