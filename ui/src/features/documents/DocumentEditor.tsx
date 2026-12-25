import {
  isPropertyVisible,
  showsMetadata,
} from "../page-settings/page-settings";
import { CoverSurface } from "../page-settings/CoverSurface";
import { Archive, ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import { blankMemo, type HomeWritingAction } from "../home/home-writing";
import { HomeStarters } from "../home/HomeStarters";
import { HomeHeading } from "../home/HomeHeading";
import { DocumentPath } from "./DocumentPath";
import { PageChoicePicker } from "../page-settings/PageChoicePicker";
import { DatePicker } from "../../components/ui/date-picker";
import { Input } from "../../components/ui/input";
import type { StoredPage } from "../../page-store";
import type { useAccountState } from "../account/useAccountState";
import type { createBlockCommentController } from "../comments/block-comment-controller";
import { DocumentEditorContent } from "../editor/DocumentEditorContent";
import { EditorScrollOverlay } from "../editor/EditorScrollOverlay";
import type { BlockSelectionController } from "../editor/useBlockSelection";
import type { useWorkspaceEditor } from "../editor/useWorkspaceEditor";
import type { createPagePersistence } from "../sync/page-persistence";
import type { usePageRealtime } from "../sync/usePageRealtime";
import type { useSyncState } from "../sync/useSyncState";
import type { useWorkspacePanels } from "../workspace/useWorkspacePanels";
import type { useWorkspaceState } from "../workspace/useWorkspaceState";
import type { useWorkspaceTheme } from "../workspace/useWorkspaceTheme";
import { RelativeUpdatedAt } from "./RelativeUpdatedAt";
import type { createPageActions } from "./page-actions";
import type { createPageCreation } from "./page-creation";
import type { createPageDraft } from "./page-draft";
import type { createStarterPresetActions } from "./starter-preset-actions";
import type { usePageMetadata } from "./usePageMetadata";
import type { useStarterPresets } from "./useStarterPresets";

type DocumentEditorProps = {
  panels: ReturnType<typeof useWorkspacePanels>;
  isHomePage: boolean;
  documents: ReturnType<typeof useWorkspaceState>;
  blockSelection: BlockSelectionController;
  pageActions: ReturnType<typeof createPageActions>;
  canEditCurrentPage: boolean;
  metadata: ReturnType<typeof usePageMetadata>;
  creation: ReturnType<typeof createPageCreation>;
  startHomeMemo: (action?: HomeWritingAction) => void;
  homeLibrary: ReactNode;
  breadcrumbPages: StoredPage[];
  openPage: (id: string) => void;
  openShared: () => void;
  onChangeIcon: () => void;
  isAuthenticated: boolean;
  presetActions: ReturnType<typeof createStarterPresetActions>;
  currentPage: StoredPage;
  starter: ReturnType<typeof useStarterPresets>;
  syncState: ReturnType<typeof useSyncState>;
  persistence: ReturnType<typeof createPagePersistence>;
  editorLifecycle: ReturnType<typeof useWorkspaceEditor>;
  comments: ReturnType<typeof createBlockCommentController>;
  realtime: ReturnType<typeof usePageRealtime>;
  account: ReturnType<typeof useAccountState>;
  draft: ReturnType<typeof createPageDraft>;
  theme: ReturnType<typeof useWorkspaceTheme>;
};

export function DocumentEditor({
  panels,
  isHomePage,
  documents,
  blockSelection,
  pageActions,
  canEditCurrentPage,
  metadata,
  creation,
  startHomeMemo,
  homeLibrary,
  breadcrumbPages,
  openPage,
  openShared,
  onChangeIcon,
  isAuthenticated,
  presetActions,
  currentPage,
  starter,
  syncState,
  persistence,
  editorLifecycle,
  comments,
  realtime,
  account,
  draft,
  theme,
}: DocumentEditorProps) {
  const [jumpSlot, setJumpSlot] = useState<HTMLDivElement | null>(null);
  const withCover =
    !isHomePage && theme.showCovers && documents.pageSettings.cover !== "none";
  const homeHeading = isHomePage && (
    <HomeHeading
      title={documents.title}
      titleRef={panels.titleInputRef}
      onTitleChange={metadata.changeTitle}
      blocks={currentPage.blocks}
      editable={canEditCurrentPage}
      showTools={Boolean(homeLibrary)}
      jumpSlot={setJumpSlot}
      onStart={startHomeMemo}
      onCreate={() => creation.createPage("sidebar", null)}
    />
  );
  return (
    <div
      className={
        homeLibrary
          ? `home-layout${documents.pageSettings.fullWidth ? " is-wide" : ""}${documents.pageSettings.smallText ? " uses-small-text" : ""}`
          : "document-layout"
      }
    >
      {homeLibrary && <div className="home-strip">{homeHeading}</div>}
      <div className="document-viewport">
        <section
          ref={panels.editorStageRef}
          className={`editor-stage ${isHomePage ? "is-home" : ""} ${documents.pageSettings.fullWidth ? "is-wide" : ""} ${documents.pageSettings.smallText ? "uses-small-text" : ""}`}
          onPointerDownCapture={blockSelection.handleEditorStagePointerDown}
        >
          {documents.isArchived && (
            <div className="archive-banner">
              <Archive size={15} /> 이 페이지는 보관됨 상태입니다.
              <button type="button" onClick={pageActions.toggleArchive}>
                복원
              </button>
            </div>
          )}
          <CoverSurface
            key={documents.currentPageId}
            variant="cover"
            cover={withCover ? documents.pageSettings.cover : "none"}
            position={documents.pageSettings.coverPosition}
            motion={theme.coverMotion}
          />
          <article
            className={`note-page ${!isHomePage && !withCover ? "without-cover" : ""} ${isHomePage ? "home-note-page" : ""} ${documents.pageSettings.fullWidth ? "page-wide" : ""}`}
            onContextMenu={
              canEditCurrentPage
                ? (event) => blockSelection.openContextMenu(event, "page")
                : undefined
            }
          >
            {isHomePage ? (
              !homeLibrary && homeHeading
            ) : (
              <>
                {!documents.publicPageId && (
                  <DocumentPath
                    ancestors={breadcrumbPages.slice(0, -1)}
                    openPage={openPage}
                    shared={panels.workspaceSection === "shared-page"}
                    openShared={openShared}
                    icon={documents.pageSettings.icon}
                    onChangeIcon={
                      isAuthenticated &&
                      canEditCurrentPage &&
                      panels.workspaceSection === "pages"
                        ? onChangeIcon
                        : undefined
                    }
                  />
                )}
                <Input
                  appearance="inline"
                  ref={panels.titleInputRef}
                  className="title-input"
                  value={documents.title}
                  onChange={(event) => {
                    metadata.changeTitle(event.target.value);
                    presetActions.dismissStarterDockForCurrentPage();
                  }}
                  aria-label="페이지 제목"
                  placeholder="제목 없음"
                  disabled={!canEditCurrentPage}
                />
                {isAuthenticated && showsMetadata(documents.pageSettings) && (
                  <details
                    key={documents.currentPageId}
                    className="document-metadata"
                  >
                    <summary>
                      <RelativeUpdatedAt value={currentPage.updatedAt} /> 수정
                      <span>속성</span>
                      <ChevronRight size={13} />
                    </summary>
                    <div className="page-properties" aria-label="페이지 속성">
                      {isPropertyVisible(documents.pageSettings, "status") && (
                        <div className="property property-status">
                          <span>상태</span>
                          <PageChoicePicker
                            field="status"
                            settings={documents.pageSettings}
                            onChange={documents.setPageSettings}
                            disabled={!canEditCurrentPage}
                          />
                        </div>
                      )}
                      {isPropertyVisible(documents.pageSettings, "tags") && (
                        <div className="property property-tags">
                          <span>태그</span>
                          <PageChoicePicker
                            field="tags"
                            settings={documents.pageSettings}
                            onChange={documents.setPageSettings}
                            disabled={!canEditCurrentPage}
                            library={starter.tagOptions}
                          />
                        </div>
                      )}
                      {isPropertyVisible(documents.pageSettings, "date") && (
                        <div className="property property-date">
                          <span>날짜</span>
                          <DatePicker
                            compact
                            disabled={!canEditCurrentPage}
                            value={documents.pageSettings.date}
                            onChange={(date) =>
                              documents.setPageSettings({
                                ...documents.pageSettings,
                                date,
                              })
                            }
                            ariaLabel="페이지 날짜"
                          />
                        </div>
                      )}
                    </div>
                  </details>
                )}
              </>
            )}
            {syncState.pageConflicts[documents.currentPageId] && (
              <div className="page-sync-conflict" role="alert">
                <strong>다른 곳에서 수정한 내용과 겹쳤어요</strong>
                <p>
                  내 변경은 이 기기에 보관되어 있어요. 이 페이지에 저장할 내용을
                  선택해 주세요.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    persistence.resolvePageConflict(
                      documents.currentPageId,
                      "local",
                    )
                  }
                >
                  내 변경 저장
                </button>
                <button
                  type="button"
                  onClick={() =>
                    persistence.resolvePageConflict(
                      documents.currentPageId,
                      "remote",
                    )
                  }
                >
                  서버 내용 사용
                </button>
              </div>
            )}
            <div className="divider" />
            <DocumentEditorContent
              panels={panels}
              canEditCurrentPage={canEditCurrentPage}
              blockSelection={blockSelection}
              editorLifecycle={editorLifecycle}
              presetActions={presetActions}
              isAuthenticated={isAuthenticated}
              comments={comments}
              realtime={realtime}
              account={account}
              documents={documents}
              isHomePage={isHomePage}
              syncState={syncState}
              currentPage={currentPage}
              draft={draft}
              theme={theme}
              creation={creation}
            />
            {homeLibrary &&
              canEditCurrentPage &&
              blankMemo(currentPage.blocks) && (
                <HomeStarters onStart={startHomeMemo} />
              )}
          </article>
        </section>
        <EditorScrollOverlay
          targetRef={panels.editorStageRef}
          jumpSlot={homeLibrary ? jumpSlot : null}
        />
      </div>
      {homeLibrary && <div className="home-strip">{homeLibrary}</div>}
    </div>
  );
}
