import type {
  Dispatch,
  MouseEvent as ReactMouseEvent,
  RefObject,
  SetStateAction,
} from "react";
import type { PageSettings } from "../page-settings/page-settings";
import type { ShowNotice } from "../workspace/useWorkspaceNotices";
import type { NodiEditor } from "./editor-schema";
import type {
  BlockSelectionActionMenu,
  ContextMenuState,
} from "./selection-model";

type BlockContextActionsOptions = {
  setRightPanel: Dispatch<SetStateAction<"link" | "share" | "draft" | null>>;
  setContextMenu: Dispatch<SetStateAction<ContextMenuState | null>>;
  setBlockSelectionActionMenu: Dispatch<
    SetStateAction<BlockSelectionActionMenu | null>
  >;
  blockSelectionModeRef: RefObject<boolean>;
  selectedBlockIds: string[];
  selectSingleBlock: (blockId: string) => void;
  setFocusedBlockId: Dispatch<SetStateAction<string | null>>;
  contextMenu: ContextMenuState | null;
  pageSettings: PageSettings;
  editor: NodiEditor;
  setNotice: ShowNotice;
  duplicateBlocks: (blockIds: string[]) => void;
  moveBlocksByIds: (blockIds: string[], direction: "up" | "down") => void;
  setPendingBlockDeletion: Dispatch<SetStateAction<string[] | null>>;
};

export function createBlockContextActions({
  setRightPanel,
  setContextMenu,
  setBlockSelectionActionMenu,
  blockSelectionModeRef,
  selectedBlockIds,
  selectSingleBlock,
  setFocusedBlockId,
  contextMenu,
  pageSettings,
  editor,
  setNotice,
  duplicateBlocks,
  moveBlocksByIds,
  setPendingBlockDeletion,
}: BlockContextActionsOptions) {
  const openContextMenu = (
    event: ReactMouseEvent,
    menu: ContextMenuState["kind"],
    blockId?: string,
  ) => {
    event.preventDefault();
    const x = Math.min(Math.max(event.clientX, 12), window.innerWidth - 228);
    const y = Math.min(Math.max(event.clientY, 12), window.innerHeight - 260);
    setRightPanel(null);
    setContextMenu(
      menu === "block" && blockId
        ? { kind: "block", x, y, blockId }
        : { kind: "page", x, y },
    );
  };

  const openEditorContextMenu = (event: ReactMouseEvent<HTMLDivElement>) => {
    const blockElement = (event.target as HTMLElement).closest<HTMLElement>(
      "[data-node-type='blockContainer']",
    );
    const blockId = blockElement?.dataset.id;
    if (!blockId) {
      openContextMenu(event, "page");
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    setContextMenu(null);
    setBlockSelectionActionMenu(null);
    setRightPanel(null);
    window.getSelection()?.removeAllRanges();
    event.currentTarget.focus({ preventScroll: true });

    const clickedInsideSelection =
      blockSelectionModeRef.current && selectedBlockIds.includes(blockId);
    if (!clickedInsideSelection) {
      selectSingleBlock(blockId);
    } else {
      setFocusedBlockId(blockId);
    }
  };

  const addBlockAfter = () => {
    if (contextMenu?.kind !== "block" || pageSettings.lockPage) return;
    const [insertedBlock] = editor.insertBlocks(
      [{ type: "paragraph", content: "" }],
      contextMenu.blockId,
      "after",
    );
    editor.setTextCursorPosition(insertedBlock.id, "start");
    editor.focus();
    setContextMenu(null);
    setNotice("새 블록을 추가했어요");
  };

  const duplicateBlock = () => {
    if (contextMenu?.kind !== "block" || pageSettings.lockPage) return;
    const targetIds =
      blockSelectionModeRef.current &&
      selectedBlockIds.includes(contextMenu.blockId)
        ? selectedBlockIds
        : [contextMenu.blockId];
    if (!editor.getBlock(contextMenu.blockId)) {
      setContextMenu(null);
      setNotice("블록을 찾을 수 없어요");
      return;
    }
    duplicateBlocks(targetIds);
  };

  const moveContextBlock = (direction: "up" | "down") => {
    if (contextMenu?.kind !== "block" || pageSettings.lockPage) return;
    const targetIds =
      blockSelectionModeRef.current &&
      selectedBlockIds.includes(contextMenu.blockId)
        ? selectedBlockIds
        : [contextMenu.blockId];
    moveBlocksByIds(targetIds, direction);
    setContextMenu(null);
  };

  const requestBlockDeletion = () => {
    if (contextMenu?.kind !== "block" || pageSettings.lockPage) return;
    const targetIds =
      blockSelectionModeRef.current &&
      selectedBlockIds.includes(contextMenu.blockId)
        ? selectedBlockIds
        : [contextMenu.blockId];
    setPendingBlockDeletion(targetIds);
    setContextMenu(null);
  };

  return {
    openContextMenu,
    openEditorContextMenu,
    addBlockAfter,
    duplicateBlock,
    moveContextBlock,
    requestBlockDeletion,
  };
}
