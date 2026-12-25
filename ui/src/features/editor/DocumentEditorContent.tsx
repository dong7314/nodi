import type { PartialBlock } from "@blocknote/core";
import { filterSuggestionItems } from "@blocknote/core/extensions";
import { BlockNoteView } from "@blocknote/mantine";
import {
  FormattingToolbarController,
  SuggestionMenuController,
} from "@blocknote/react";
import { InlineDatabaseSyncProvider } from "../database/DatabaseSyncContext";
import { insertAttachmentFiles } from "../../editor-attachments";
import type { StoredPage } from "../../page-store";
import type { useAccountState } from "../account/useAccountState";
import type { createBlockCommentController } from "../comments/block-comment-controller";
import type { createPageCreation } from "../documents/page-creation";
import type { createPageDraft } from "../documents/page-draft";
import type { createStarterPresetActions } from "../documents/starter-preset-actions";
import type { BlockSelectionController } from "../editor/useBlockSelection";
import type { usePageRealtime } from "../sync/usePageRealtime";
import type { useSyncState } from "../sync/useSyncState";
import type { useWorkspacePanels } from "../workspace/useWorkspacePanels";
import type { useWorkspaceState } from "../workspace/useWorkspaceState";
import type { useWorkspaceTheme } from "../workspace/useWorkspaceTheme";
import { dockedTextTools } from "./docked-text-tools";
import { EditorSideMenu } from "./EditorSideMenu";
import { BlockSelectionOverlay } from "./BlockSelectionOverlay";
import { getNodiSlashMenuItems } from "./editor-schema";
import { usePointerCaret } from "./usePointerCaret";
import type { useWorkspaceEditor } from "./useWorkspaceEditor";

type DocumentEditorContentProps = {
  panels: ReturnType<typeof useWorkspacePanels>;
  canEditCurrentPage: boolean;
  blockSelection: BlockSelectionController;
  editorLifecycle: ReturnType<typeof useWorkspaceEditor>;
  presetActions: ReturnType<typeof createStarterPresetActions>;
  isAuthenticated: boolean;
  comments: ReturnType<typeof createBlockCommentController>;
  realtime: ReturnType<typeof usePageRealtime>;
  account: ReturnType<typeof useAccountState>;
  documents: ReturnType<typeof useWorkspaceState>;
  isHomePage: boolean;
  syncState: ReturnType<typeof useSyncState>;
  currentPage: StoredPage;
  draft: ReturnType<typeof createPageDraft>;
  theme: ReturnType<typeof useWorkspaceTheme>;
  creation: ReturnType<typeof createPageCreation>;
};

export function DocumentEditorContent({
  panels,
  canEditCurrentPage,
  blockSelection,
  editorLifecycle,
  presetActions,
  isAuthenticated,
  comments,
  realtime,
  account,
  documents,
  isHomePage,
  syncState,
  currentPage,
  draft,
  theme,
  creation,
}: DocumentEditorContentProps) {
  usePointerCaret(editorLifecycle.editor);
  return (
    <div
      ref={panels.editorContextRef}
      tabIndex={-1}
      className={`block-editor-context-target ${canEditCurrentPage ? "" : "is-readonly"} ${blockSelection.isBlockSelectionMode ? "has-block-selection" : ""} ${blockSelection.isBlockDragging ? "is-block-dragging" : ""} ${blockSelection.blockSelectionMarquee ? "is-block-marquee-selecting" : ""}`}
      aria-readonly={!canEditCurrentPage}
      onContextMenu={
        canEditCurrentPage ? blockSelection.openEditorContextMenu : undefined
      }
      onFocusCapture={blockSelection.handleEditorFocus}
      onBlurCapture={blockSelection.handleEditorBlur}
      onClickCapture={blockSelection.handleEditorClick}
      onPointerDownCapture={blockSelection.handleEditorPointerDown}
      onPointerMoveCapture={blockSelection.handleEditorPointerMove}
      onPointerUpCapture={blockSelection.finishEditorPointerInteraction}
      onPointerCancelCapture={blockSelection.finishEditorPointerInteraction}
      onKeyDownCapture={blockSelection.handleEditorKeyDown}
      onDropCapture={(event) => {
        if (canEditCurrentPage)
          insertAttachmentFiles(event.nativeEvent, editorLifecycle.editor);
      }}
      onCopyCapture={blockSelection.handleEditorCopy}
      onCutCapture={blockSelection.handleEditorCut}
      onInputCapture={presetActions.dismissStarterDockForCurrentPage}
    >
      <div className="block-selection-gutter is-left" aria-hidden="true" />
      <div className="block-selection-gutter is-right" aria-hidden="true" />
      <BlockSelectionOverlay
        selection={blockSelection}
        activeCommentBlockId={panels.activeCommentBlockId}
        isAuthenticated={isAuthenticated}
        currentPageCommentThreads={comments.currentPageCommentThreads}
        openBlockComments={comments.openBlockComments}
        realtimeParticipants={realtime.realtimeParticipants}
        authUser={account.authUser}
      />
      <InlineDatabaseSyncProvider
        enabled={isAuthenticated && !documents.publicPageId}
        pageId={isHomePage ? null : documents.currentPageId}
        readOnly={!canEditCurrentPage}
        initialStates={
          documents.publicPageId ? syncState.publicDatabaseStates : undefined
        }
        collaborative={
          !isHomePage &&
          ((currentPage.permission ?? "owner") !== "owner" ||
            (documents.pageShares[documents.currentPageId]?.members.length ??
              0) > 0)
        }
      >
        <BlockNoteView
          editor={editorLifecycle.editor}
          onChange={() => {
            if (
              !canEditCurrentPage ||
              account.authenticatingRef.current ||
              syncState.loadingPageRef.current ||
              documents.currentPageId !== documents.currentPageIdRef.current ||
              documents.currentPageId !== syncState.editorPageIdRef.current
            )
              return;
            presetActions.dismissStarterDockForCurrentPage();
            const nextBlocks = editorLifecycle.editor
              .document as unknown as PartialBlock[];
            draft.updatePage(documents.currentPageId, {
              blocks: nextBlocks,
            });
            try {
              realtime.sendRealtimePresence(
                editorLifecycle.editor.getTextCursorPosition().block.id,
              );
            } catch {
              // Non-text blocks can change without an active text cursor.
            }
            realtime.queueRealtimeBlockPatch(nextBlocks);
          }}
          onSelectionChange={blockSelection.syncEditorSelection}
          theme={theme.appTheme}
          editable={canEditCurrentPage}
          formattingToolbar={false}
          linkToolbar={!blockSelection.isBlockSelectionMode}
          sideMenu={false}
          slashMenu={false}
          data-theming-css-variables-demo
        >
          {canEditCurrentPage && !blockSelection.isBlockSelectionMode && (
            <FormattingToolbarController
              portalElement={panels.formattingTarget ?? undefined}
              floatingUIOptions={
                panels.formattingTarget ? dockedTextTools : undefined
              }
            />
          )}
          {canEditCurrentPage && <EditorSideMenu />}
          {canEditCurrentPage && (
            <SuggestionMenuController
              triggerCharacter="/"
              getItems={async (query) =>
                filterSuggestionItems(
                  getNodiSlashMenuItems(editorLifecycle.editor, () =>
                    creation.createPage("slash"),
                  ),
                  query,
                )
              }
            />
          )}
        </BlockNoteView>
      </InlineDatabaseSyncProvider>
    </div>
  );
}
