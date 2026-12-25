import type { PartialBlock } from "@blocknote/core";
import type { ClipboardEvent as ReactClipboardEvent, RefObject } from "react";
import type { PageSettings } from "../page-settings/page-settings";
import type { ShowNotice } from "../workspace/useWorkspaceNotices";
import {
  copySelectedDatabaseBlocks,
  NODI_BLOCK_CLIPBOARD_MIME,
  pasteNodiClipboardBlocks,
  writeEditorBlocksToClipboard,
} from "./clipboard";
import type { NodiEditor } from "./editor-schema";

type BlockClipboardOptions = {
  blockSelectionModeRef: RefObject<boolean>;
  selectedBlockIdsRef: RefObject<string[]>;
  editorContextRef: RefObject<HTMLDivElement | null>;
  setNotice: ShowNotice;
  editor: NodiEditor;
  normalizeBlockIds: (blockIds: string[]) => string[];
  currentPageIsEditable: () => boolean;
  titleInputRef: RefObject<HTMLInputElement | null>;
  clearBlockSelection: () => void;
  pageSettings: PageSettings;
  removeBlocks: (blockIds: string[]) => void;
};

export function createBlockClipboard({
  blockSelectionModeRef,
  selectedBlockIdsRef,
  editorContextRef,
  setNotice,
  editor,
  normalizeBlockIds,
  currentPageIsEditable,
  titleInputRef,
  clearBlockSelection,
  pageSettings,
  removeBlocks,
}: BlockClipboardOptions) {
  const copySelectedBlocks = () => {
    if (
      !blockSelectionModeRef.current ||
      selectedBlockIdsRef.current.length === 0
    )
      return;

    // Keep the native copy event inside the editor context so the existing
    // block clipboard serializer can include Nodi, BlockNote, HTML and plain
    // text formats. This preserves full block structure when pasting into a
    // different page while still working as a direct toolbar action.
    editorContextRef.current?.focus({ preventScroll: true });
    if (!document.execCommand("copy")) {
      setNotice("블록을 클립보드에 복사하지 못했어요");
    }
  };

  const hasNativeEditorTextSelection = () => {
    const selection = window.getSelection();
    const editorRoot = editorContextRef.current;
    if (
      !selection ||
      !editorRoot ||
      selection.rangeCount === 0 ||
      selection.isCollapsed ||
      selection.toString().length === 0 ||
      !selection.anchorNode ||
      !selection.focusNode
    ) {
      return false;
    }

    return (
      editorRoot.contains(selection.anchorNode) &&
      editorRoot.contains(selection.focusNode)
    );
  };

  const writeBlocksToClipboard = (
    event: ReactClipboardEvent<HTMLDivElement>,
    blockIds: string[],
  ) => {
    type EditorBlock = NonNullable<ReturnType<typeof editor.getBlock>>;
    const blocks = normalizeBlockIds(blockIds)
      .map((blockId) => editor.getBlock(blockId))
      .filter((block): block is EditorBlock => block !== undefined);
    if (blocks.length === 0) return [];
    writeEditorBlocksToClipboard(
      event.clipboardData,
      editor,
      blocks as unknown as PartialBlock[],
    );
    return blocks;
  };

  const handleEditorCopy = (event: ReactClipboardEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.target as Node)) return;
    // Marquee/whole-block selection must win over a stale native text range.
    // Browsers can keep the previous DOM selection even after the user starts a
    // block selection, which otherwise makes Ctrl/Cmd+C serialize only that
    // old text range instead of the selected blocks.
    if (
      blockSelectionModeRef.current &&
      selectedBlockIdsRef.current.length > 0
    ) {
      event.preventDefault();
      event.stopPropagation();
      try {
        const copiedBlocks = writeBlocksToClipboard(
          event,
          selectedBlockIdsRef.current,
        );
        if (copiedBlocks.length > 0)
          setNotice(`블록 ${copiedBlocks.length}개를 복사했어요`);
      } catch {
        setNotice("블록을 클립보드에 복사하지 못했어요");
      }
      return;
    }

    if (copySelectedDatabaseBlocks(event, editor)) return;
    const { state } = editor.prosemirrorView;
    const { selection } = state;
    if (!selection.empty) {
      let codeDepth: number | undefined;
      for (let depth = selection.$from.depth; depth > 0; depth -= 1) {
        if (selection.$from.node(depth).type.spec.code === true) {
          codeDepth = depth;
          break;
        }
      }
      if (codeDepth !== undefined) {
        const codeNode = selection.$from.node(codeDepth);
        const codeStart = selection.$from.start(codeDepth);
        const codeEnd = codeStart + codeNode.content.size;
        if (selection.from >= codeStart && selection.to <= codeEnd) {
          event.preventDefault();
          event.stopPropagation();
          event.clipboardData.clearData();
          event.clipboardData.setData(
            "text/plain",
            state.doc.textBetween(selection.from, selection.to, "\n", "\n"),
          );
          return;
        }
      }
    }
    if (hasNativeEditorTextSelection()) {
      const nativeSelection = window.getSelection();
      if (!nativeSelection || nativeSelection.rangeCount === 0) return;

      // Browser/BlockNote clipboard serialization can flatten hard breaks or
      // express them as Markdown's trailing backslash. ProseMirror already
      // knows the exact selected range, so write real newline characters to
      // text/plain while keeping a rich HTML representation for styled paste.
      const selectedText = state.doc.textBetween(
        selection.from,
        selection.to,
        "\n",
        "\n",
      );
      const htmlContainer = document.createElement("div");
      htmlContainer.append(nativeSelection.getRangeAt(0).cloneContents());
      event.preventDefault();
      event.stopPropagation();
      event.clipboardData.clearData();
      event.clipboardData.setData("text/plain", selectedText);
      event.clipboardData.setData("text/html", htmlContainer.innerHTML);
      return;
    }
  };

  const handleWorkspacePasteCapture = (
    event: ReactClipboardEvent<HTMLElement>,
  ) => {
    if (!event.currentTarget.contains(event.target as Node)) return;
    if (!event.clipboardData.types.includes(NODI_BLOCK_CLIPBOARD_MIME)) return;
    const target = event.target as HTMLElement;
    if (editorContextRef.current?.contains(target)) return;
    if (!currentPageIsEditable()) return;

    const isTitleInput = target === titleInputRef.current;
    if (
      !isTitleInput &&
      target.closest("input, textarea, select, [contenteditable='true']")
    )
      return;
    if (!pasteNodiClipboardBlocks(editor, event.clipboardData)) return;

    event.preventDefault();
    event.stopPropagation();
    clearBlockSelection();
    setNotice("복사한 블록을 붙여넣었어요");
  };

  const handleEditorCut = (event: ReactClipboardEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.target as Node)) return;
    if (!currentPageIsEditable()) return;
    if (
      !blockSelectionModeRef.current &&
      copySelectedDatabaseBlocks(event, editor, true)
    )
      return;
    // 텍스트를 드래그해 선택한 상태에서는 BlockNote/브라우저의 기본
    // 잘라내기를 그대로 사용한다. 이전 블록 선택 상태가 남아 있더라도
    // 네이티브 텍스트 선택을 우선해야 현재 문장만 정확히 잘린다.
    if (hasNativeEditorTextSelection()) {
      if (blockSelectionModeRef.current) {
        window.setTimeout(clearBlockSelection, 0);
      }
      return;
    }

    const eventTarget = event.target as HTMLElement;
    const activeElement =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const isNativeFormControl = Boolean(
      eventTarget.closest("input, textarea, select") ||
        activeElement?.closest("input, textarea, select"),
    );
    if (isNativeFormControl) return;

    if (!blockSelectionModeRef.current) {
      const selection = editor.prosemirrorView.state.selection;
      if (selection.empty && selection.$from.parent.type.spec.code === true) {
        const text = selection.$from.parent.textContent;
        const cursorOffset = selection.$from.parentOffset;
        const lineStart =
          text.lastIndexOf("\n", Math.max(0, cursorOffset - 1)) + 1;
        const nextNewline = text.indexOf("\n", cursorOffset);
        const lineEnd = nextNewline < 0 ? text.length : nextNewline + 1;
        const cutText = text.slice(
          lineStart,
          nextNewline < 0 ? text.length : lineEnd,
        );
        let deleteStart = lineStart;
        let deleteEnd = lineEnd;
        if (nextNewline < 0 && lineStart > 0) deleteStart -= 1;
        event.preventDefault();
        event.stopPropagation();
        event.clipboardData.clearData();
        event.clipboardData.setData("text/plain", cutText);
        const transaction = editor.prosemirrorView.state.tr
          .delete(
            selection.$from.start() + deleteStart,
            selection.$from.start() + deleteEnd,
          )
          .scrollIntoView();
        editor.prosemirrorView.dispatch(transaction);
        setNotice("현재 코드 줄을 잘라냈어요");
        return;
      }
    }

    let blockIds = selectedBlockIdsRef.current;
    if (!blockSelectionModeRef.current || blockIds.length === 0) {
      try {
        // 선택 범위 없이 텍스트 커서만 있는 상태에서는 현재 작성 중인
        // 블록 하나를 잘라낸다. 블록을 먼저 선택할 필요가 없다.
        blockIds = [editor.getTextCursorPosition().block.id];
      } catch {
        return;
      }
    }

    event.preventDefault();
    event.stopPropagation();
    if (pageSettings.lockPage) {
      setNotice("잠긴 페이지에서는 블록을 잘라낼 수 없어요");
      return;
    }

    try {
      const normalizedIds = normalizeBlockIds(blockIds);
      const blocks = writeBlocksToClipboard(event, normalizedIds);
      if (blocks.length === 0) return;
      removeBlocks(normalizedIds);
      setNotice(`블록 ${blocks.length}개를 잘라냈어요`);
    } catch {
      setNotice("블록을 클립보드에 복사하지 못했어요");
    }
  };

  return {
    copySelectedBlocks,
    handleEditorCopy,
    handleWorkspacePasteCapture,
    handleEditorCut,
  };
}
