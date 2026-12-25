import { blockToNode, type PartialBlock } from "@blocknote/core";
import type { Dispatch, RefObject, SetStateAction } from "react";
import type { DatabaseState } from "../database/database-model";
import { readLocalAuthUser, type LocalAuthUser } from "../../account-store";
import {
  collectDatabaseSnapshots,
  copyDatabaseReferences,
} from "../../database-copy";
import {
  isDatabaseState,
  DATABASE_NOT_READY_MESSAGE,
} from "../../database-cache";
import { workspaceApi } from "../../server-api";
import type { StarterPreset } from "../../starter-presets";
import type { NodiEditor } from "../editor/editor-schema";
import { sameServerValue } from "../sync/page-patch";

// Fetch first. Creating database copies writes to the active account's cache,
// so callers must check the request is still current before invoking the copy.
export async function preparePresetBlocks(
  preset: StarterPreset,
  editor: NodiEditor,
) {
  const sourceBlocks: PartialBlock[] = preset.blocks.length
    ? structuredClone(preset.blocks)
    : [{ type: "paragraph", content: "" }];
  try {
    for (const block of sourceBlocks)
      blockToNode(block, editor.pmSchema).check();
  } catch {
    throw new Error("이 프리셋에 사용할 수 없는 블록이 있어요.");
  }

  const snapshots = collectDatabaseSnapshots(sourceBlocks);
  const missing = new Set<string>();
  const collectMissing = (blocks: PartialBlock[]) => {
    for (const value of blocks) {
      const block = value as {
        id?: string;
        type?: string;
        props?: { databaseId?: string };
        children?: PartialBlock[];
      };
      if (block.type === "database") {
        const id = block.props?.databaseId || `database-${block.id}`;
        if (!snapshots[id]) missing.add(id);
      }
      if (block.children) collectMissing(block.children);
    }
  };
  collectMissing(sourceBlocks);
  if (missing.size)
    await Promise.all(
      [...missing].map(async (id) => {
        const { state } = await workspaceApi.getDatabase<DatabaseState>(id);
        if (!isDatabaseState(state))
          throw new Error(DATABASE_NOT_READY_MESSAGE);
        snapshots[id] = state;
      }),
    );
  return () => copyDatabaseReferences(sourceBlocks, snapshots);
}

type StarterPresetActionsOptions = {
  setStarterDockPageId: Dispatch<SetStateAction<string | null>>;
  setSelectedStarterPreset: Dispatch<SetStateAction<string | null>>;
  starterDockPageId: string | null;
  currentPageIdRef: RefObject<string>;
  selectedStarterPreset: string | null;
  starterPresets: StarterPreset[];
  presetApplyVersionRef: RefObject<number>;
  editorLoadVersionRef: RefObject<number>;
  editor: NodiEditor;
  titleInputRef: RefObject<HTMLInputElement | null>;
  authUser: LocalAuthUser | null;
  currentPageIsEditable: () => boolean;
  setTitle: Dispatch<SetStateAction<string>>;
  setNotice: Dispatch<SetStateAction<string | null>>;
};

export function createStarterPresetActions({
  setStarterDockPageId,
  setSelectedStarterPreset,
  starterDockPageId,
  currentPageIdRef,
  selectedStarterPreset,
  starterPresets,
  presetApplyVersionRef,
  editorLoadVersionRef,
  editor,
  titleInputRef,
  authUser,
  currentPageIsEditable,
  setTitle,
  setNotice,
}: StarterPresetActionsOptions) {
  const dismissStarterDock = () => {
    setStarterDockPageId(null);
    setSelectedStarterPreset(null);
  };

  const dismissStarterDockForCurrentPage = () => {
    if (starterDockPageId === currentPageIdRef.current) dismissStarterDock();
  };

  const startWithSelectedPreset = async () => {
    if (!selectedStarterPreset) return;
    const preset = starterPresets.find(
      (item) => item.id === selectedStarterPreset,
    );
    if (!preset) return;

    const requestVersion = ++presetApplyVersionRef.current;
    const pageId = currentPageIdRef.current;
    const loadVersion = editorLoadVersionRef.current;
    const initialBlocks = editor.document;
    const initialTitle = titleInputRef.current?.value;
    const isCurrentRequest = () =>
      requestVersion === presetApplyVersionRef.current &&
      currentPageIdRef.current === pageId &&
      readLocalAuthUser()?.id === authUser?.id;
    try {
      const copyBlocks = await preparePresetBlocks(preset, editor);
      // A slow resource lookup cannot replace edits made while it was pending,
      // nor apply to another page/account or supersede a newer preset request.
      if (
        !isCurrentRequest() ||
        loadVersion !== editorLoadVersionRef.current ||
        !currentPageIsEditable() ||
        initialTitle !== titleInputRef.current?.value ||
        !sameServerValue(initialBlocks, editor.document)
      )
        return;
      editor.replaceBlocks(editor.document, copyBlocks());
      setTitle(preset.pageTitle.trim() || "제목 없음");
      setNotice(`“${preset.name}” 프리셋을 적용했어요`);
      dismissStarterDock();
      window.requestAnimationFrame(() => editor.focus());
    } catch (error) {
      if (isCurrentRequest())
        setNotice(
          error instanceof Error
            ? error.message
            : "프리셋의 표 내용을 불러오지 못했어요",
        );
    }
  };

  return {
    dismissStarterDockForCurrentPage,
    startWithSelectedPreset,
  };
}
