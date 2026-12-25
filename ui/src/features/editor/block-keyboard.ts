import { TextSelection } from "prosemirror-state";
import type {
  Dispatch,
  KeyboardEvent as ReactKeyboardEvent,
  RefObject,
  SetStateAction,
} from "react";
import { isComposingKey } from "../../ime";
import type { PageSettings } from "../page-settings/page-settings";
import { blockPlainText } from "./clipboard";
import type { NodiEditor } from "./editor-schema";

type BlockKeyboardOptions = {
  currentPageIsEditable: () => boolean;
  pageSettings: PageSettings;
  blockSelectionModeRef: RefObject<boolean>;
  editor: NodiEditor;
  getEventBlockId: (
    target: EventTarget | null,
    clientX?: number,
    clientY?: number,
  ) => string | undefined;
  focusedBlockId: string | null;
  clearBlockSelection: () => void;
  dismissBlockSelection: () => void;
  selectSingleBlock: (blockId: string) => void;
  getOrderedBlockIds: () => string[];
  editorContextRef: RefObject<HTMLDivElement | null>;
  setBlockSelectionState: (blockIds: string[], anchorId?: string) => void;
  setFocusedBlockId: Dispatch<SetStateAction<string | null>>;
  selectedBlockIds: string[];
  removeBlocks: (blockIds: string[]) => void;
  duplicateBlocks: (blockIds: string[]) => void;
  moveSelectedBlocks: (direction: "up" | "down") => void;
  selectBlockRange: (anchorId: string, targetId: string) => void;
  blockSelectionAnchorRef: RefObject<string | null>;
};

export function createBlockKeyboard({
  currentPageIsEditable,
  pageSettings,
  blockSelectionModeRef,
  editor,
  getEventBlockId,
  focusedBlockId,
  clearBlockSelection,
  dismissBlockSelection,
  selectSingleBlock,
  getOrderedBlockIds,
  editorContextRef,
  setBlockSelectionState,
  setFocusedBlockId,
  selectedBlockIds,
  removeBlocks,
  duplicateBlocks,
  moveSelectedBlocks,
  selectBlockRange,
  blockSelectionAnchorRef,
}: BlockKeyboardOptions) {
  const handleEditorKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    // Portalled database dialogs still bubble through the React editor tree.
    if (!event.currentTarget.contains(event.target as Node)) return;
    if (isComposingKey(event.nativeEvent)) return;
    if (!currentPageIsEditable()) return;
    const target = event.target as HTMLElement;
    const isEditorEvent = Boolean(target.closest(".bn-editor"));
    if (
      pageSettings.lockPage ||
      (!isEditorEvent && !blockSelectionModeRef.current)
    )
      return;
    const hasPrimaryModifier = event.metaKey || event.ctrlKey;
    const isNativeTextControl = Boolean(
      target.closest("input, textarea, select"),
    );
    let cursorBlockId: string | undefined;
    try {
      cursorBlockId = editor.getTextCursorPosition().block.id;
    } catch {
      cursorBlockId = undefined;
    }
    const blockId =
      getEventBlockId(event.target) ??
      cursorBlockId ??
      focusedBlockId ??
      undefined;
    const currentBlock = blockId ? editor.getBlock(blockId) : undefined;
    const prosemirrorSelection = editor.prosemirrorView.state.selection;
    let codeBlockSelectionDepth: number | undefined;
    for (let depth = prosemirrorSelection.$from.depth; depth > 0; depth -= 1) {
      if (prosemirrorSelection.$from.node(depth).type.spec.code === true) {
        codeBlockSelectionDepth = depth;
        break;
      }
    }
    const isCodeBlockEvent =
      currentBlock?.type === "codeBlock" ||
      codeBlockSelectionDepth !== undefined;

    if (
      event.key === "`" &&
      !hasPrimaryModifier &&
      !event.altKey &&
      !event.shiftKey &&
      currentBlock?.type === "paragraph" &&
      blockPlainText(currentBlock).trim() === "``"
    ) {
      event.preventDefault();
      event.stopPropagation();
      editor.updateBlock(currentBlock.id, {
        type: "codeBlock",
        props: { language: "text" },
        content: "",
      });
      window.requestAnimationFrame(() => {
        editor.setTextCursorPosition(currentBlock.id, "start");
        editor.focus();
      });
      return;
    }

    if (event.key === "Escape") {
      if (document.querySelector(".bn-suggestion-menu")) return;
      event.preventDefault();
      event.stopPropagation();
      if (blockSelectionModeRef.current) {
        dismissBlockSelection();
      } else if (blockId) {
        selectSingleBlock(blockId);
      }
      return;
    }
    if (
      hasPrimaryModifier &&
      event.key.toLowerCase() === "a" &&
      !event.shiftKey &&
      !event.altKey &&
      !isNativeTextControl
    ) {
      if (isCodeBlockEvent && codeBlockSelectionDepth !== undefined) {
        event.preventDefault();
        event.stopPropagation();
        const { state, dispatch } = editor.prosemirrorView;
        const codeBlockNode = state.selection.$from.node(
          codeBlockSelectionDepth,
        );
        const codeStart = state.selection.$from.start(codeBlockSelectionDepth);
        const codeEnd = codeStart + codeBlockNode.content.size;
        if (blockSelectionModeRef.current) clearBlockSelection();
        dispatch(
          state.tr.setSelection(
            TextSelection.create(state.doc, codeStart, codeEnd),
          ),
        );
        editor.focus();
        return;
      }
      const orderedBlockIds = getOrderedBlockIds();
      if (orderedBlockIds.length === 0) return;
      event.preventDefault();
      event.stopPropagation();
      // Keep a real DOM range after Cmd/Ctrl+A. Chrome can skip the following
      // native `copy` event when only Nodi's visual block selection exists and
      // the browser selection is empty. The copy handler still serializes the
      // selected blocks first, so this range is only the browser-level trigger.
      const nativeSelection = window.getSelection();
      const editorRoot =
        editorContextRef.current?.querySelector<HTMLElement>(".bn-editor");
      nativeSelection?.removeAllRanges();
      if (nativeSelection && editorRoot) {
        const editorRange = document.createRange();
        editorRange.selectNodeContents(editorRoot);
        nativeSelection.addRange(editorRange);
      }
      setBlockSelectionState(orderedBlockIds, orderedBlockIds[0]);
      setFocusedBlockId(orderedBlockIds[orderedBlockIds.length - 1]);
      return;
    }
    if (!blockSelectionModeRef.current || selectedBlockIds.length === 0) return;

    if (
      (event.key === "Backspace" || event.key === "Delete") &&
      !event.altKey
    ) {
      event.preventDefault();
      event.stopPropagation();
      removeBlocks(selectedBlockIds);
      return;
    }
    if (hasPrimaryModifier && event.key.toLowerCase() === "d") {
      event.preventDefault();
      event.stopPropagation();
      duplicateBlocks(selectedBlockIds);
      return;
    }
    if (
      hasPrimaryModifier &&
      event.shiftKey &&
      (event.key === "ArrowUp" || event.key === "ArrowDown")
    ) {
      event.preventDefault();
      event.stopPropagation();
      moveSelectedBlocks(event.key === "ArrowUp" ? "up" : "down");
      return;
    }
    if (event.key === "Enter" && selectedBlockIds[0]) {
      event.preventDefault();
      event.stopPropagation();
      const targetId = selectedBlockIds[0];
      clearBlockSelection();
      editor.setTextCursorPosition(targetId, "start");
      editor.focus();
      return;
    }
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      event.stopPropagation();
      const orderedIds = getOrderedBlockIds();
      const direction = event.key === "ArrowUp" ? -1 : 1;
      const edgeId =
        direction < 0
          ? selectedBlockIds[0]
          : selectedBlockIds[selectedBlockIds.length - 1];
      const nextId = orderedIds[orderedIds.indexOf(edgeId) + direction];
      if (!nextId) return;
      if (event.shiftKey) {
        selectBlockRange(
          blockSelectionAnchorRef.current ?? selectedBlockIds[0],
          nextId,
        );
      } else {
        selectSingleBlock(nextId);
      }
      editorContextRef.current
        ?.querySelector<HTMLElement>(
          `[data-node-type='blockContainer'][data-id="${CSS.escape(nextId)}"]`,
        )
        ?.scrollIntoView({ block: "nearest" });
    }
  };

  return {
    handleEditorKeyDown,
  };
}
