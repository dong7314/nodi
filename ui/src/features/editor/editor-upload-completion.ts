import type { RefObject } from "react";
import { updateAttachmentBlock } from "../../editor-attachments";
import type { StoredPage } from "../../page-store";
import type { StoredPages } from "../../page-store";
import type { NodiEditor } from "../editor/editor-schema";
import { sameServerValue } from "../sync/page-patch";

type EditorUploadCompletionOptions = {
  finishDetachedUploadRef: RefObject<
    (pageId: string, blockId: string, url: string | null) => void
  >;
  workspaceCacheIsCurrent: () => boolean;
  pagesRef: RefObject<StoredPages>;
  currentPageIdRef: RefObject<string>;
  editorPageIdRef: RefObject<string>;
  editor: NodiEditor;
  updatePage: (
    pageId: string,
    patch: Partial<StoredPage>,
    options?: { preserveUpdatedAt?: boolean },
  ) => StoredPage | null;
};

export function connectEditorUploadCompletion({
  finishDetachedUploadRef,
  workspaceCacheIsCurrent,
  pagesRef,
  currentPageIdRef,
  editorPageIdRef,
  editor,
  updatePage,
}: EditorUploadCompletionOptions) {
  finishDetachedUploadRef.current = (pageId, blockId, url) => {
    if (!workspaceCacheIsCurrent()) return;
    const source = pagesRef.current[pageId];
    if (
      !source ||
      source.permission === "view" ||
      source.settings.lockPage ||
      source.archived
    )
      return;
    if (
      currentPageIdRef.current === pageId &&
      editorPageIdRef.current === pageId
    ) {
      const block = editor.getBlock(blockId);
      if (!block) return;
      if (url !== null)
        editor.updateBlock(blockId, { props: { url } } as never);
      else if (!(block.props as { url?: string }).url)
        editor.removeBlocks([blockId]);
    } else {
      const blocks = updateAttachmentBlock(source.blocks, blockId, url);
      if (!sameServerValue(blocks, source.blocks))
        updatePage(pageId, { blocks });
    }
  };
}
