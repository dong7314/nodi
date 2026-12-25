import { workspaceApi } from "../../server-api";
import type { StarterPreset } from "../../starter-presets";
import { persistStarterPresets } from "../../starter-presets";
import type { useAccountState } from "../account/useAccountState";
import { sameServerValue } from "../sync/page-patch";
import type { createPagePersistence } from "../sync/page-persistence";
import type { useSyncState } from "../sync/useSyncState";
import type { useWorkspaceNotices } from "../workspace/useWorkspaceNotices";
import type { useStarterPresets } from "./useStarterPresets";

export type SaveStarterPresets = (presets: StarterPreset[]) => string | null;

type StarterPresetPersistenceOptions = {
  starter: ReturnType<typeof useStarterPresets>;
  account: ReturnType<typeof useAccountState>;
  persistence: ReturnType<typeof createPagePersistence>;
  syncState: ReturnType<typeof useSyncState>;
  notices: ReturnType<typeof useWorkspaceNotices>;
};

export function createStarterPresetPersistence({
  starter,
  account,
  persistence,
  syncState,
  notices,
}: StarterPresetPersistenceOptions) {
  const saveStarterPresets: SaveStarterPresets = (presets) => {
    if (account.authUser && !syncState.serverWorkspaceReadyRef.current)
      return "계정의 프리셋 목록을 불러온 뒤 다시 저장해 주세요.";
    const snapshot = syncState.serverPresetsSnapshotRef.current;
    try {
      persistStarterPresets(presets);
    } catch {
      return "기기에 저장할 공간이 부족하거나 접근할 수 없어요.";
    }
    starter.setStarterPresets(presets);
    if (account.authUser) {
      persistence.enqueueServerMutation(async () => {
        if (snapshot !== syncState.serverPresetsSnapshotRef.current) return;
        const nextIds = new Set(presets.map((preset) => preset.id));
        let nextOrder = 0;
        // Both editors append new presets. Keep gaps after deletion so removing
        // the first preset doesn't rewrite every other preset and its blocks.
        for (const [id, { orderIndex }] of snapshot) {
          if (nextIds.has(id)) {
            nextOrder = Math.max(nextOrder, orderIndex + 1);
          } else {
            await workspaceApi.deletePreset(id);
            snapshot.delete(id);
          }
        }
        for (const preset of presets) {
          const previous = snapshot.get(preset.id);
          if (previous && sameServerValue(previous.preset, preset)) continue;
          const orderIndex = previous?.orderIndex ?? nextOrder++;
          if (previous) await workspaceApi.updatePreset(preset, orderIndex);
          else await workspaceApi.createPreset(preset, orderIndex);
          snapshot.set(preset.id, { preset, orderIndex });
        }
      });
    }
    if (
      starter.selectedStarterPreset &&
      !presets.some((preset) => preset.id === starter.selectedStarterPreset)
    ) {
      starter.setSelectedStarterPreset(null);
    }
    notices.setNotice("시작 프리셋을 저장했어요");
    return null;
  };

  return {
    saveStarterPresets,
  };
}
