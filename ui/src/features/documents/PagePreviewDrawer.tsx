import {
  isPropertyVisible,
  showsMetadata,
} from "../page-settings/page-settings";
import { PageChoiceValue } from "../page-settings/PageChoicePicker";
import { CoverSurface } from "../page-settings/CoverSurface";
import type { PartialBlock } from "@blocknote/core";
import { BlockNoteView } from "@blocknote/mantine";
import { useCreateBlockNote } from "@blocknote/react";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Eye,
  Lock,
} from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { uploadNodiAttachment } from "../../attachment-storage";
import { Button } from "../../components/ui/button";
import { SidePanelHeader } from "../../components/ui/side-panel-header";
import { Input } from "../../components/ui/input";
import { PageGlyph } from "../../components/ui/page-glyph";
import { insertAttachmentFiles } from "../../editor-attachments";
import { replacePageDocument } from "../../editor-document";
import { isComposingKey } from "../../ime";
import { InlineDatabaseSyncProvider } from "../database/DatabaseSyncContext";
import type { StoredPage } from "../../page-store";
import {
  copySelectedDatabaseBlocks,
  pasteNodiClipboardBlocks,
} from "../editor/clipboard";
import { editorSchema, NODI_DICTIONARY } from "../editor/editor-schema";
import { EditorSideMenu } from "../editor/EditorSideMenu";
import { EditorScrollOverlay } from "../editor/EditorScrollOverlay";
import { usePointerCaret } from "../editor/usePointerCaret";
import { sameServerValue } from "../sync/page-patch";
import type { AppTheme } from "../workspace/workspace-preferences";
import { RelativeUpdatedAt } from "./RelativeUpdatedAt";
import { useSidePanelMotion } from "./useSidePanelMotion";
import { usePreviewSize } from "./usePreviewSize";

export function PagePreviewDrawer({
  notice,
  showCovers,
  coverMotion,
  page,
  parentPage,
  onShowParent,
  parentIsCurrent,
  theme,
  serverEnabled,
  onClose,
  onOpenPage,
  onChange,
  onAttachmentComplete,
}: {
  notice: ReactNode;
  showCovers: boolean;
  coverMotion: boolean;
  page: StoredPage;
  parentPage?: StoredPage;
  onShowParent: (id: string) => void;
  parentIsCurrent: boolean;
  theme: AppTheme;
  serverEnabled: boolean;
  onClose: () => void;
  onOpenPage: () => void;
  onChange: (patch: Partial<StoredPage>) => void;
  onAttachmentComplete: (blockId: string, url: string | null) => void;
}) {
  const mountedRef = useRef(true);
  const attachmentCompleteRef = useRef(onAttachmentComplete);
  attachmentCompleteRef.current = onAttachmentComplete;
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const previewEditor = useCreateBlockNote({
    schema: editorSchema,
    initialContent: (page.blocks.length
      ? page.blocks
      : [{ type: "paragraph", content: "" }]) as never,
    dictionary: NODI_DICTIONARY,
    pasteHandler: ({ event, editor, defaultPasteHandler }) => {
      if (insertAttachmentFiles(event, editor)) return true;
      const isCodeBlock = editor.transact(
        (transaction) =>
          transaction.selection.$from.parent.type.spec.code === true &&
          transaction.selection.$to.parent.type.spec.code === true,
      );
      return (
        (!event.clipboardData?.files.length &&
          !isCodeBlock &&
          pasteNodiClipboardBlocks(editor, event.clipboardData)) ||
        defaultPasteHandler()
      );
    },
    uploadFile: async (file, blockId) => {
      let url: string;
      try {
        url = await uploadNodiAttachment(file, {
          authenticated: serverEnabled,
          pageId: page.id,
        });
      } catch (error) {
        if (blockId) attachmentCompleteRef.current(blockId, null);
        throw error;
      }
      if (!mountedRef.current || !blockId || !previewEditor.getBlock(blockId)) {
        if (blockId) attachmentCompleteRef.current(blockId, url);
        throw new Error("첨부를 원래 페이지에 반영했습니다.");
      }
      if (!previewEditor.isEditable)
        throw new Error("페이지를 편집할 수 없습니다.");
      return url;
    },
  });
  usePointerCaret(previewEditor);
  const canEditPreviewPage =
    page.permission !== "view" && !page.settings.lockPage;
  useEffect(() => {
    const handleClipboard = (event: ClipboardEvent) => {
      const root = previewEditor.prosemirrorView.dom;
      const selection = window.getSelection();
      if (
        !selection?.anchorNode ||
        !selection.focusNode ||
        !root.contains(selection.anchorNode) ||
        !root.contains(selection.focusNode)
      )
        return;
      // Read-only native selections can dispatch copy on the body or the
      // previously focused editor. The selected range identifies its owner.
      copySelectedDatabaseBlocks(
        event,
        previewEditor,
        event.type === "cut" && canEditPreviewPage,
      );
    };
    document.addEventListener("copy", handleClipboard, true);
    document.addEventListener("cut", handleClipboard, true);
    return () => {
      document.removeEventListener("copy", handleClipboard, true);
      document.removeEventListener("cut", handleClipboard, true);
    };
  }, [canEditPreviewPage, previewEditor]);
  const [previewTitle, setPreviewTitle] = useState(page.title);
  const scrollRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const previewDocumentRef = useRef(page.blocks);
  const previewLoadingRef = useRef(false);
  const {
    width: drawerWidth,
    isResizing,
    docked,
    handle,
  } = usePreviewSize(panelRef);
  const closeWithAnimation = useSidePanelMotion(
    panelRef,
    `[data-child-page-id="${CSS.escape(page.id)}"]`,
    onClose,
  );
  const onOpenPageRef = useRef(onOpenPage);

  useLayoutEffect(() => {
    previewEditor.isEditable = canEditPreviewPage;
  }, [canEditPreviewPage, previewEditor]);

  useLayoutEffect(() => {
    panelRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    setPreviewTitle(page.title);
  }, [page.title]);

  useEffect(() => {
    if (sameServerValue(previewDocumentRef.current, page.blocks)) return;
    previewDocumentRef.current = page.blocks;
    previewLoadingRef.current = true;
    replacePageDocument(previewEditor, page.blocks, true);
    const frame = window.requestAnimationFrame(() => {
      previewLoadingRef.current = false;
    });
    return () => {
      window.cancelAnimationFrame(frame);
      previewLoadingRef.current = false;
    };
  }, [page.blocks, previewEditor]);

  useEffect(() => {
    onOpenPageRef.current = onOpenPage;
  }, [onOpenPage]);

  useEffect(() => {
    if (!docked) return;
    // Let the first click reach the underlying tab or document in split view.
    const dismissOnWorkspaceClick = (event: PointerEvent) => {
      if (
        event.target instanceof Element &&
        event.target.closest(".main-area, .sidebar") &&
        !event.target.closest(
          ".document-tabs, .child-page-block, .block-comment-marker, .page-settings-trigger, .page-symbol",
        )
      ) {
        closeWithAnimation();
      }
    };
    document.addEventListener("pointerdown", dismissOnWorkspaceClick, true);
    return () =>
      document.removeEventListener(
        "pointerdown",
        dismissOnWorkspaceClick,
        true,
      );
  }, [docked, closeWithAnimation]);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        isComposingKey(event)
      )
        return;
      // Escape dismisses the block menu first, leaving the page open.
      if (
        event.target instanceof Element &&
        event.target.closest(".bn-menu-dropdown")
      )
        return;
      closeWithAnimation();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [closeWithAnimation]);

  return (
    <div
      className="page-preview-layer"
      data-docked={docked || undefined}
      style={{ "--preview-width": `${drawerWidth}px` } as React.CSSProperties}
      role="presentation"
      onMouseDown={() => closeWithAnimation()}
    >
      <aside
        ref={panelRef}
        tabIndex={-1}
        className={`side-panel page-preview-drawer ${isResizing ? "is-resizing" : ""}`}
        role="dialog"
        aria-modal={!docked}
        aria-label={`${previewTitle || "제목 없음"} 페이지 미리보기`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div
          className="page-preview-resize-handle"
          role="separator"
          aria-label="페이지 미리보기 너비 조절"
          aria-orientation="vertical"
          tabIndex={0}
          {...handle}
        >
          <span />
        </div>
        <SidePanelHeader
          icon={<PageGlyph icon={page.settings.icon} size={16} />}
          title={previewTitle || "제목 없음"}
          actions={
            <Button
              className="open-in-tab"
              onClick={() => closeWithAnimation(() => onOpenPageRef.current())}
            >
              탭에서 열기 <ArrowUpRight size={15} aria-hidden />
            </Button>
          }
          closeLabel="페이지 미리보기 닫기"
          onClose={() => closeWithAnimation()}
        />

        <div className="editor-scroll-area">
          <div className="page-preview-scroll" ref={scrollRef}>
            <CoverSurface
              variant="preview-cover"
              cover={showCovers ? page.settings.cover : "none"}
              position={page.settings.coverPosition}
              motion={coverMotion}
            />
            <div
              className={`page-preview-content${page.settings.smallText ? " uses-small-text" : ""}`}
            >
              <div className="document-path">
                {parentPage && !parentPage.archived ? (
                  <button
                    type="button"
                    onClick={() =>
                      parentIsCurrent
                        ? closeWithAnimation()
                        : onShowParent(parentPage.id)
                    }
                    aria-label={`${parentPage.title || "제목 없음"} 상위 페이지로 돌아가기`}
                    data-tooltip-overflow
                  >
                    <ChevronLeft size={14} aria-hidden />
                    <PageGlyph icon={parentPage.settings.icon} size={16} />
                    <span data-tooltip-label>
                      {parentPage.title || "제목 없음"}
                    </span>
                  </button>
                ) : (
                  <PageGlyph icon={page.settings.icon} size={30} />
                )}
                {!canEditPreviewPage && (
                  <span className="page-preview-access">
                    {page.permission === "view" ? (
                      <>
                        <Eye size={14} />
                        보기 전용
                      </>
                    ) : (
                      <>
                        <Lock size={14} />
                        잠김
                      </>
                    )}
                  </span>
                )}
              </div>
              <Input
                appearance="inline"
                className="page-preview-title"
                value={previewTitle}
                onChange={(event) => {
                  if (!canEditPreviewPage) return;
                  const nextTitle = event.target.value;
                  setPreviewTitle(nextTitle);
                  onChange({ title: nextTitle.trim() || "제목 없음" });
                }}
                onBlur={() => {
                  if (!previewTitle.trim()) setPreviewTitle("제목 없음");
                }}
                placeholder="제목 없음"
                aria-label="미리보기 페이지 제목"
                disabled={!canEditPreviewPage}
              />

              {showsMetadata(page.settings) && (
                <details className="document-metadata">
                  <summary>
                    <RelativeUpdatedAt value={page.updatedAt} /> 수정
                    <span>속성</span>
                    <ChevronRight size={13} />
                  </summary>
                  <dl className="page-preview-properties">
                    {isPropertyVisible(page.settings, "status") && (
                      <>
                        <dt>상태</dt>
                        <dd>
                          {page.settings.status ? (
                            <PageChoiceValue
                              field="status"
                              settings={page.settings}
                            />
                          ) : (
                            "미지정"
                          )}
                        </dd>
                      </>
                    )}
                    {isPropertyVisible(page.settings, "tags") && (
                      <>
                        <dt>태그</dt>
                        <dd>
                          {page.settings.tags.length ? (
                            <PageChoiceValue
                              field="tags"
                              settings={page.settings}
                            />
                          ) : (
                            "없음"
                          )}
                        </dd>
                      </>
                    )}
                    {isPropertyVisible(page.settings, "date") && (
                      <>
                        <dt>날짜</dt>
                        <dd>
                          {page.settings.date?.replace("..", " → ") || "미지정"}
                        </dd>
                      </>
                    )}
                  </dl>
                </details>
              )}

              <div className="page-preview-divider" />
              <InlineDatabaseSyncProvider
                enabled={serverEnabled}
                pageId={page.id}
                collaborative={(page.permission ?? "owner") !== "owner"}
                readOnly={!canEditPreviewPage}
              >
                <BlockNoteView
                  editor={previewEditor}
                  onDropCapture={(event) => {
                    if (canEditPreviewPage)
                      insertAttachmentFiles(event.nativeEvent, previewEditor);
                  }}
                  theme={theme}
                  editable={canEditPreviewPage}
                  sideMenu={false}
                  onChange={() => {
                    if (!canEditPreviewPage || previewLoadingRef.current)
                      return;
                    const blocks =
                      previewEditor.document as unknown as PartialBlock[];
                    previewDocumentRef.current = blocks;
                    onChange({ blocks });
                  }}
                  data-theming-css-variables-demo
                >
                  {canEditPreviewPage && <EditorSideMenu />}
                </BlockNoteView>
              </InlineDatabaseSyncProvider>
            </div>
          </div>
          <EditorScrollOverlay targetRef={scrollRef} />
        </div>
        {notice}
      </aside>
    </div>
  );
}
