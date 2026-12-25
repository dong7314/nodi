import type { PartialBlock } from "@blocknote/core";
import type { Dispatch, RefObject, SetStateAction } from "react";
import type { StoredBlockComments } from "../../comment-store";
import { copyDatabase } from "../../database-copy";
import type { PageSettings } from "../page-settings/page-settings";
import type { ShowNotice } from "../workspace/useWorkspaceNotices";
import { shortcuts } from "../../keyboard-shortcuts";
import type { NodiEditor } from "./editor-schema";
import type { ContextMenuState } from "./selection-model";

type BlockEditActionsOptions = {
  pageSettings: PageSettings;
  editor: NodiEditor;
  normalizeBlockIds: (blockIds: string[]) => string[];
  clearBlockSelection: () => void;
  setNotice: ShowNotice;
  moveBlocksToDropTarget: (
    blockIds: string[],
    targetBlockId: string,
    placement: "before" | "after" | "nested",
  ) => void;
  selectedBlockIds: string[];
  setBlockSelectionState: (blockIds: string[], anchorId?: string) => void;
  setFocusedBlockId: Dispatch<SetStateAction<string | null>>;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState | null>>;
  commitBlockComments: (
    updater: (current: StoredBlockComments) => StoredBlockComments,
  ) => void;
  currentPageIdRef: RefObject<string>;
  activeCommentBlockId: string | null;
  setActiveCommentBlockId: Dispatch<SetStateAction<string | null>>;
};

export function createBlockEditActions({
  pageSettings,
  editor,
  normalizeBlockIds,
  clearBlockSelection,
  setNotice,
  moveBlocksToDropTarget,
  selectedBlockIds,
  setBlockSelectionState,
  setFocusedBlockId,
  setContextMenu,
  commitBlockComments,
  currentPageIdRef,
  activeCommentBlockId,
  setActiveCommentBlockId,
}: BlockEditActionsOptions) {
  const moveBlocksByIds = (blockIds: string[], direction: "up" | "down") => {
    if (pageSettings.lockPage || blockIds.length === 0) return;
    const rootIds = editor.document.map((block) => block.id);
    const selected = normalizeBlockIds(blockIds)
      .filter((id) => rootIds.includes(id))
      .sort(
        (first, second) => rootIds.indexOf(first) - rootIds.indexOf(second),
      );
    if (selected.length === 0) {
      clearBlockSelection();
      return;
    }
    const boundaryIndex =
      direction === "up"
        ? rootIds.indexOf(selected[0]) - 1
        : rootIds.indexOf(selected[selected.length - 1]) + 1;
    const targetBlockId = rootIds[boundaryIndex];
    if (!targetBlockId) {
      setNotice("이 위치에서는 블록을 더 이동할 수 없어요");
      return;
    }
    moveBlocksToDropTarget(
      selected,
      targetBlockId,
      direction === "up" ? "before" : "after",
    );
  };

  const moveSelectedBlocks = (direction: "up" | "down") => {
    moveBlocksByIds(selectedBlockIds, direction);
  };

  const duplicateBlocks = (blockIds: string[]) => {
    if (pageSettings.lockPage) return;
    const normalizedIds = normalizeBlockIds(blockIds);
    type EditorBlock = NonNullable<ReturnType<typeof editor.getBlock>>;
    const blocks = normalizedIds
      .map((blockId) => editor.getBlock(blockId))
      .filter((block): block is EditorBlock => block !== undefined);
    const referenceBlock = blocks.at(-1);
    if (!referenceBlock) return;
    const cloneBlock = (block: EditorBlock): PartialBlock =>
      ({
        type: block.type,
        props:
          block.type === "database"
            ? {
                ...block.props,
                databaseId: copyDatabase(
                  block.props.databaseId || `database-${block.id}`,
                ),
              }
            : block.props,
        content: block.content,
        children: block.children.map((child) =>
          cloneBlock(child as EditorBlock),
        ),
      }) as unknown as PartialBlock;
    let copiedBlocks: PartialBlock[];
    try {
      copiedBlocks = blocks.map((block) => cloneBlock(block));
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "블록을 복제하지 못했어요",
      );
      return;
    }
    const insertedBlocks = editor.insertBlocks(
      copiedBlocks,
      referenceBlock.id,
      "after",
    );
    if (insertedBlocks.length > 0) {
      const insertedIds = insertedBlocks.map((block) => block.id);
      setBlockSelectionState(insertedIds, insertedIds[0]);
      setFocusedBlockId(insertedIds[0]);
      setNotice(`블록 ${insertedIds.length}개를 복제했어요`);
    } else {
      setNotice("블록을 복제하지 못했어요");
    }
    setContextMenu(null);
  };

  const removeBlocks = (blockIds: string[]) => {
    if (pageSettings.lockPage) return;
    const normalizedIds = normalizeBlockIds(blockIds);
    if (normalizedIds.length === 0) return;
    const everyRootBlockSelected = editor.document.every((block) =>
      normalizedIds.includes(block.id),
    );
    if (everyRootBlockSelected) {
      editor.replaceBlocks(editor.document, [
        { type: "paragraph", content: "" },
      ]);
    } else {
      editor.removeBlocks(normalizedIds);
    }
    commitBlockComments((current) =>
      Object.fromEntries(
        Object.entries(current).filter(
          ([, thread]) =>
            thread.pageId !== currentPageIdRef.current ||
            !normalizedIds.includes(thread.blockId),
        ),
      ),
    );
    if (activeCommentBlockId && normalizedIds.includes(activeCommentBlockId)) {
      setActiveCommentBlockId(null);
    }
    clearBlockSelection();
    setContextMenu(null);
    setNotice(
      `블록 ${normalizedIds.length}개를 삭제했어요 · 실행 취소 ${shortcuts.undo}`,
    );
    window.requestAnimationFrame(() => editor.focus());
  };

  return {
    moveBlocksByIds,
    moveSelectedBlocks,
    duplicateBlocks,
    removeBlocks,
  };
}
