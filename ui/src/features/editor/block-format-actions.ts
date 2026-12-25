import type { Dispatch, SetStateAction } from "react";
import type { PageSettings } from "../page-settings/page-settings";
import type { ShowNotice } from "../workspace/useWorkspaceNotices";
import type { NodiEditor } from "./editor-schema";
import {
  BLOCK_COLOR_OPTIONS,
  BLOCK_TRANSFORM_OPTIONS,
  CONVERTIBLE_BLOCK_TYPES,
  type BlockColorName,
  type BlockSelectionActionMenu,
} from "./selection-model";

type BlockFormatActionsOptions = {
  getLiveSelectedBlockIds: () => string[];
  editor: NodiEditor;
  pageSettings: PageSettings;
  setNotice: ShowNotice;
  setBlockSelectionActionMenu: Dispatch<
    SetStateAction<BlockSelectionActionMenu | null>
  >;
  setBlockSelectionState: (blockIds: string[], anchorId?: string) => void;
};

export function createBlockFormatActions({
  getLiveSelectedBlockIds,
  editor,
  pageSettings,
  setNotice,
  setBlockSelectionActionMenu,
  setBlockSelectionState,
}: BlockFormatActionsOptions) {
  const liveSelectedBlockIds = getLiveSelectedBlockIds();
  type LiveEditorBlock = NonNullable<ReturnType<typeof editor.getBlock>>;
  const liveSelectedBlocks = liveSelectedBlockIds
    .map((blockId) => editor.getBlock(blockId))
    .filter((block): block is LiveEditorBlock => block !== undefined);
  const canTransformSelectedBlocks =
    liveSelectedBlocks.length > 0 &&
    liveSelectedBlocks.every((block) =>
      CONVERTIBLE_BLOCK_TYPES.has(
        block.type as (typeof BLOCK_TRANSFORM_OPTIONS)[number]["type"],
      ),
    );
  const canColorSelectedBlocks =
    liveSelectedBlocks.length > 0 &&
    liveSelectedBlocks.every(
      (block) => "textColor" in block.props && "backgroundColor" in block.props,
    );
  const selectedTransformKeys = liveSelectedBlocks.map((block) =>
    block.type === "heading"
      ? `heading-${String((block.props as { level?: number }).level ?? 1)}`
      : block.type,
  );
  const selectedTransformKey =
    selectedTransformKeys.length > 0 &&
    selectedTransformKeys.every((key) => key === selectedTransformKeys[0])
      ? selectedTransformKeys[0]
      : null;
  const getSharedSelectedColor = (
    property: "textColor" | "backgroundColor",
  ): BlockColorName | null => {
    const values = liveSelectedBlocks.map((block) =>
      String((block.props as Record<string, unknown>)[property] ?? "default"),
    );
    const value = values[0];
    if (!value || !values.every((candidate) => candidate === value))
      return null;
    return BLOCK_COLOR_OPTIONS.some((option) => option.value === value)
      ? (value as BlockColorName)
      : null;
  };
  const selectedTextColor = getSharedSelectedColor("textColor");
  const selectedBackgroundColor = getSharedSelectedColor("backgroundColor");
  const transformSelectedBlocks = (
    option: (typeof BLOCK_TRANSFORM_OPTIONS)[number],
  ) => {
    if (!canTransformSelectedBlocks || pageSettings.lockPage) return;
    editor.transact(() => {
      liveSelectedBlocks.forEach((block) => {
        const update =
          "props" in option
            ? { type: option.type, props: { ...option.props } }
            : { type: option.type };
        editor.updateBlock(block, update as never);
      });
    });
    setBlockSelectionState(liveSelectedBlockIds, liveSelectedBlockIds[0]);
    setBlockSelectionActionMenu(null);
    const label = option.type === "paragraph" ? "본문" : option.label;
    setNotice(`블록 ${liveSelectedBlockIds.length}개 전환 완료 · ${label}`);
  };
  const colorSelectedBlocks = (
    property: "textColor" | "backgroundColor",
    color: BlockColorName,
    label: string,
  ) => {
    if (!canColorSelectedBlocks || pageSettings.lockPage) return;
    editor.transact(() => {
      liveSelectedBlocks.forEach((block) => {
        editor.updateBlock(block, { props: { [property]: color } } as never);
      });
    });
    setBlockSelectionState(liveSelectedBlockIds, liveSelectedBlockIds[0]);
    setBlockSelectionActionMenu(null);
    setNotice(`블록 ${liveSelectedBlockIds.length}개의 ${label}을 변경했어요`);
  };

  return {
    liveSelectedBlockIds,
    canTransformSelectedBlocks,
    canColorSelectedBlocks,
    selectedTransformKey,
    selectedTextColor,
    selectedBackgroundColor,
    transformSelectedBlocks,
    colorSelectedBlocks,
  };
}
