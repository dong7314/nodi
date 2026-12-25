import type { Dispatch, RefObject, SetStateAction } from "react";
import type { NodiEditor } from "./editor-schema";
import type { BlockSelectionActionMenu } from "./selection-model";

type BlockSelectionCoreOptions = {
  editor: NodiEditor;
  blockSelectionModeRef: RefObject<boolean>;
  setIsBlockSelectionMode: Dispatch<SetStateAction<boolean>>;
  selectedBlockIdsRef: RefObject<string[]>;
  setSelectedBlockIds: Dispatch<SetStateAction<string[]>>;
  blockSelectionAnchorRef: RefObject<string | null>;
  setBlockSelectionActionMenu: Dispatch<
    SetStateAction<BlockSelectionActionMenu | null>
  >;
  setFocusedBlockId: Dispatch<SetStateAction<string | null>>;
  editorContextRef: RefObject<HTMLDivElement | null>;
  selectedBlockIds: string[];
};

export function createBlockSelectionCore({
  editor,
  blockSelectionModeRef,
  setIsBlockSelectionMode,
  selectedBlockIdsRef,
  setSelectedBlockIds,
  blockSelectionAnchorRef,
  setBlockSelectionActionMenu,
  setFocusedBlockId,
  editorContextRef,
  selectedBlockIds,
}: BlockSelectionCoreOptions) {
  const getOrderedBlockIds = () => {
    const ids: string[] = [];
    const visit = (
      blocks: readonly { id: string; children?: readonly unknown[] }[],
    ) => {
      blocks.forEach((block) => {
        ids.push(block.id);
        if (block.children?.length) {
          visit(
            block.children as readonly {
              id: string;
              children?: readonly unknown[];
            }[],
          );
        }
      });
    };
    visit(editor.document);
    return ids;
  };

  const normalizeBlockIds = (blockIds: string[]) => {
    const selected = new Set(blockIds);
    const normalized: string[] = [];
    const visit = (
      blocks: readonly { id: string; children?: readonly unknown[] }[],
      parentIsSelected = false,
    ) => {
      blocks.forEach((block) => {
        const isSelected = selected.has(block.id);
        if (isSelected && !parentIsSelected) normalized.push(block.id);
        if (block.children?.length) {
          visit(
            block.children as readonly {
              id: string;
              children?: readonly unknown[];
            }[],
            parentIsSelected || isSelected,
          );
        }
      });
    };
    visit(editor.document);
    return normalized;
  };

  const setBlockSelectionState = (blockIds: string[], anchorId?: string) => {
    const uniqueIds = [...new Set(blockIds)];
    blockSelectionModeRef.current = uniqueIds.length > 0;
    setIsBlockSelectionMode(uniqueIds.length > 0);
    const previousIds = selectedBlockIdsRef.current;
    const selectionChanged =
      previousIds.length !== uniqueIds.length ||
      previousIds.some((blockId, index) => blockId !== uniqueIds[index]);
    if (selectionChanged) {
      setBlockSelectionActionMenu(null);
      selectedBlockIdsRef.current = uniqueIds;
      setSelectedBlockIds(uniqueIds);
    }
    if (anchorId) blockSelectionAnchorRef.current = anchorId;
  };

  const clearBlockSelection = () => {
    blockSelectionModeRef.current = false;
    blockSelectionAnchorRef.current = null;
    setIsBlockSelectionMode(false);
    if (selectedBlockIdsRef.current.length > 0) {
      selectedBlockIdsRef.current = [];
      setSelectedBlockIds([]);
    }
    setBlockSelectionActionMenu(null);
  };

  // Ctrl/Cmd+A creates a browser range for native copy. Collapse it before
  // returning to typing so the next input cannot replace the entire note.
  const dismissBlockSelection = () => {
    const id = selectedBlockIdsRef.current.find((candidate) => {
      const block = editor.getBlock(candidate);
      const content = block && editor.schema.blockSchema[block.type].content;
      return content === "inline" || content === "plain";
    });
    if (
      id &&
      (!editor.prosemirrorState.selection.empty ||
        editor.getTextCursorPosition().block.id !== id)
    ) {
      editor.setTextCursorPosition(id, "end");
    }
    clearBlockSelection();
    editor.prosemirrorView.focus();
  };

  const selectBlockRange = (anchorId: string, targetId: string) => {
    const orderedIds = getOrderedBlockIds();
    const anchorIndex = orderedIds.indexOf(anchorId);
    const targetIndex = orderedIds.indexOf(targetId);
    if (anchorIndex < 0 || targetIndex < 0) return;
    const from = Math.min(anchorIndex, targetIndex);
    const to = Math.max(anchorIndex, targetIndex);
    const rangeIds = orderedIds.slice(from, to + 1);
    setBlockSelectionState(rangeIds, anchorId);
    setFocusedBlockId(targetId);
  };

  const selectSingleBlock = (blockId: string) => {
    setFocusedBlockId(blockId);
    setBlockSelectionState([blockId], blockId);
  };

  const selectCurrentBlock = () => {
    if (!editor.isEditable || editor.prosemirrorView.composing) return;
    const id = editor.getTextCursorPosition().block.id;
    editorContextRef.current?.focus({ preventScroll: true });
    selectSingleBlock(id);
  };

  const getBlockElementAtPoint = (clientX: number, clientY: number) => {
    const root = editorContextRef.current;
    if (!root) return null;
    const directTarget = document.elementFromPoint(
      clientX,
      clientY,
    ) as HTMLElement | null;
    const directBlock = directTarget?.closest<HTMLElement>(
      "[data-node-type='blockContainer']",
    );
    if (directBlock && root.contains(directBlock)) return directBlock;
    const candidates = [
      ...root.querySelectorAll<HTMLElement>(
        "[data-node-type='blockContainer']",
      ),
    ]
      .filter((element) => {
        const rect = element.getBoundingClientRect();
        return clientY >= rect.top && clientY <= rect.bottom;
      })
      .sort(
        (first, second) =>
          first.getBoundingClientRect().height -
          second.getBoundingClientRect().height,
      );
    return candidates[0] ?? null;
  };

  const getLiveSelectedBlockIds = () =>
    selectedBlockIds.filter((blockId) => Boolean(editor.getBlock(blockId)));

  const getEventBlockId = (
    target: EventTarget | null,
    clientX?: number,
    clientY?: number,
  ) => {
    const targetBlockId =
      target instanceof HTMLElement
        ? target.closest<HTMLElement>("[data-node-type='blockContainer']")
            ?.dataset.id
        : undefined;
    if (targetBlockId) return targetBlockId;
    if (clientX !== undefined && clientY !== undefined) {
      return getBlockElementAtPoint(clientX, clientY)?.dataset.id;
    }
    return undefined;
  };

  const isPointOverRenderedText = (
    container: HTMLElement,
    clientX: number,
    clientY: number,
  ) => {
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    let textNode = walker.nextNode();
    while (textNode) {
      if (textNode.textContent?.trim()) {
        const range = document.createRange();
        range.selectNodeContents(textNode);
        const isOverText = [...range.getClientRects()].some(
          (rect) =>
            clientX >= rect.left - 5 &&
            clientX <= rect.right + 5 &&
            clientY >= rect.top - 3 &&
            clientY <= rect.bottom + 3,
        );
        range.detach();
        if (isOverText) return true;
      }
      textNode = walker.nextNode();
    }
    return false;
  };

  return {
    getOrderedBlockIds,
    normalizeBlockIds,
    setBlockSelectionState,
    clearBlockSelection,
    dismissBlockSelection,
    selectCurrentBlock,
    selectBlockRange,
    selectSingleBlock,
    getBlockElementAtPoint,
    getLiveSelectedBlockIds,
    getEventBlockId,
    isPointOverRenderedText,
  };
}
