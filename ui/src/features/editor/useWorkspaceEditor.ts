import type { PartialBlock } from "@blocknote/core";
import { useCreateBlockNote } from "@blocknote/react";
import type { RefObject } from "react";
import { readLocalAuthUser } from "../../account-store";
import { uploadNodiAttachment } from "../../attachment-storage";
import { insertAttachmentFiles } from "../../editor-attachments";
import { replacePageDocument } from "../../editor-document";
import type { StoredPage } from "../../page-store";
import { ROOT_PAGE_ID } from "../../page-store";
import {
  codeBlockClipboardText,
  pasteFencedCodeClipboard,
  pasteNodiClipboardBlocks,
  pasteStructuredMarkdownClipboard,
} from "./clipboard";
import { editorSchema, NODI_DICTIONARY } from "./editor-schema";

type WorkspaceEditorOptions = {
  initialPage: StoredPage;
  currentPageIdRef: RefObject<string>;
  finishDetachedUploadRef: RefObject<
    (pageId: string, blockId: string, url: string | null) => void
  >;
  currentPageIsEditable: () => boolean;
  editorPageIdRef: RefObject<string>;
  editorLoadVersionRef: RefObject<number>;
  loadingPageRef: RefObject<boolean>;
  titleInputRef: RefObject<HTMLInputElement | null>;
};

export function useWorkspaceEditor({
  initialPage,
  currentPageIdRef,
  finishDetachedUploadRef,
  currentPageIsEditable,
  editorPageIdRef,
  editorLoadVersionRef,
  loadingPageRef,
  titleInputRef,
}: WorkspaceEditorOptions) {
  const editor = useCreateBlockNote({
    schema: editorSchema,
    initialContent: initialPage.blocks as never,
    dictionary: NODI_DICTIONARY,
    pasteHandler: ({ event, editor: activeEditor, defaultPasteHandler }) => {
      const plainText = event.clipboardData?.getData("text/plain") ?? "";
      const hasFiles = event.clipboardData?.files.length;
      if (hasFiles && insertAttachmentFiles(event, activeEditor)) return true;
      const isCodeBlock = activeEditor.transact(
        (transaction) =>
          transaction.selection.$from.parent.type.spec.code === true &&
          transaction.selection.$to.parent.type.spec.code === true,
      );
      if (!hasFiles && isCodeBlock && plainText.length > 0) {
        const normalizedText = codeBlockClipboardText(event.clipboardData);
        const { state, dispatch } = activeEditor.prosemirrorView;
        dispatch(
          state.tr
            .insertText(
              normalizedText,
              state.selection.from,
              state.selection.to,
            )
            .scrollIntoView(),
        );
        return true;
      }
      if (
        !hasFiles &&
        !isCodeBlock &&
        pasteNodiClipboardBlocks(activeEditor, event.clipboardData)
      ) {
        return true;
      }
      if (
        !hasFiles &&
        !isCodeBlock &&
        pasteFencedCodeClipboard(activeEditor, event.clipboardData)
      ) {
        return true;
      }
      if (
        !hasFiles &&
        !isCodeBlock &&
        pasteStructuredMarkdownClipboard(activeEditor, event.clipboardData)
      ) {
        return true;
      }
      return defaultPasteHandler();
    },
    uploadFile: async (file, blockId) => {
      const ownerPageId = currentPageIdRef.current;
      let url: string;
      try {
        url = await uploadNodiAttachment(file, {
          authenticated: Boolean(readLocalAuthUser()),
          pageId: ownerPageId === ROOT_PAGE_ID ? null : ownerPageId,
        });
      } catch (error) {
        if (blockId)
          finishDetachedUploadRef.current(ownerPageId, blockId, null);
        throw error;
      }
      if (
        ownerPageId !== currentPageIdRef.current ||
        !blockId ||
        !editor.getBlock(blockId)
      ) {
        if (blockId) finishDetachedUploadRef.current(ownerPageId, blockId, url);
        // FilePanel catches this too; it must not update the reused editor.
        throw new Error("첨부를 원래 페이지에 반영했습니다.");
      }
      if (!currentPageIsEditable())
        throw new Error("페이지를 편집할 수 없습니다.");
      return url;
    },
  });

  const loadEditorPage = (
    pageId: string,
    blocks: PartialBlock[],
    options: { focusTitle?: boolean; resetView?: boolean } = {},
  ) => {
    const preserveView =
      editorPageIdRef.current === pageId &&
      !options.focusTitle &&
      !options.resetView;
    const version = ++editorLoadVersionRef.current;
    loadingPageRef.current = true;
    editorPageIdRef.current = pageId;
    replacePageDocument(editor, blocks, preserveView);
    window.requestAnimationFrame(() => {
      // An older navigation must not finish a newer document's load.
      if (version !== editorLoadVersionRef.current) return;
      loadingPageRef.current = false;
      if (options.focusTitle) titleInputRef.current?.focus();
    });
  };

  return {
    editor,
    loadEditorPage,
  };
}
