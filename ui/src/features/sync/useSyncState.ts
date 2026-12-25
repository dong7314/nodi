import { useRef, useState } from "react";
import type { DatabaseState } from "../database/database-model";
import type { StoredFolders, StoredPages } from "../../page-store";
import type { PageConflict } from "../../page-sync";
import type { StarterPreset } from "../../starter-presets";
import type { LocalSaveState } from "../workspace/workspace-model";
import type { PageNavigationOptions } from "../workspace/workspace-model";
import type {
  AppTheme,
  NodiPreferences,
} from "../workspace/workspace-preferences";

type SyncStateOptions = {
  initialServerPages: StoredPages;
  initialFolders: StoredFolders;
  initialPageId: string;
};

export type PresetSnapshot = Map<
  string,
  { preset: StarterPreset; orderIndex: number }
>;

export function useSyncState({
  initialServerPages,
  initialFolders,
  initialPageId,
}: SyncStateOptions) {
  const finishDetachedUploadRef = useRef<
    (pageId: string, blockId: string, url: string | null) => void
  >(() => undefined);
  const [pageConflicts, setPageConflicts] = useState<
    Record<string, PageConflict>
  >({});
  const pageConflictsRef = useRef<Record<string, PageConflict>>({});
  const [localSaveState, setLocalSaveState] = useState<LocalSaveState>("saved");
  const [publicDatabaseStates, setPublicDatabaseStates] = useState<
    Record<string, DatabaseState>
  >({});
  const localSaveStateTimerRef = useRef<number | null>(null);
  const serverWorkspaceReadyRef = useRef(false);
  const serverPagesSnapshotRef = useRef<StoredPages>(initialServerPages);
  const serverFoldersSnapshotRef = useRef<StoredFolders>(initialFolders);
  const serverPresetsSnapshotRef = useRef<PresetSnapshot>(new Map());
  const serverPreferencesRef = useRef<NodiPreferences>({});
  const serverPreferencesRevisionRef = useRef<number | undefined>(undefined);
  const serverPreferencesReadyRef = useRef(false);
  const serverThemeSnapshotRef = useRef<AppTheme | null>(null);
  const serverMutationQueueRef = useRef<Promise<void>>(Promise.resolve());
  const pageSaveSequenceRef = useRef(0);
  const serverPagesTimerRef = useRef<number | null>(null);
  const serverFoldersTimerRef = useRef<number | null>(null);
  const openPageRef = useRef<
    (pageId: string, options?: PageNavigationOptions) => void
  >(() => undefined);
  const editorPageIdRef = useRef(initialPageId);
  const editorLoadVersionRef = useRef(0);
  const loadingPageRef = useRef(false);

  return {
    finishDetachedUploadRef,
    pageConflicts,
    setPageConflicts,
    pageConflictsRef,
    localSaveState,
    setLocalSaveState,
    publicDatabaseStates,
    setPublicDatabaseStates,
    localSaveStateTimerRef,
    serverWorkspaceReadyRef,
    serverPagesSnapshotRef,
    serverFoldersSnapshotRef,
    serverPresetsSnapshotRef,
    serverPreferencesRef,
    serverPreferencesRevisionRef,
    serverPreferencesReadyRef,
    serverThemeSnapshotRef,
    serverMutationQueueRef,
    pageSaveSequenceRef,
    serverPagesTimerRef,
    serverFoldersTimerRef,
    openPageRef,
    editorPageIdRef,
    editorLoadVersionRef,
    loadingPageRef,
  };
}
