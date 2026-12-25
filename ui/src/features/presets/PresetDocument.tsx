import {
  BlockNoteSchema,
  blockToNode,
  createBlockSpec,
  defaultBlockSpecs,
  type PartialBlock,
} from "@blocknote/core";
import { filterSuggestionItems } from "@blocknote/core/extensions";
import { BlockNoteView } from "@blocknote/mantine";
import { Selection } from "prosemirror-state";
import {
  FormattingToolbarController,
  getDefaultReactSlashMenuItems,
  SuggestionMenuController,
  useCreateBlockNote,
} from "@blocknote/react";
import {
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type Ref,
} from "react";
import { createPortal } from "react-dom";
import { WritingToolbar } from "../editor/WritingToolbar";
import { dockedTextTools } from "../editor/docked-text-tools";
import { replacePageDocument } from "../../editor-document";
import { editorSchema, NODI_DICTIONARY } from "../editor/editor-schema";
import type { AppTheme } from "../workspace/workspace-preferences";

import "./preset-document.css";

// A preset may reference live resources. Never mount their editors, start
// media requests, or navigate away when previewing or editing its layout.
function resource<
  T extends "database" | "childPage" | "image" | "file" | "video" | "audio",
>(type: T, label: string) {
  return createBlockSpec<
    T,
    (typeof editorSchema.blockSchema)[T]["propSchema"],
    "none"
  >(
    {
      type,
      content: "none",
      propSchema: editorSchema.blockSchema[type].propSchema,
    },
    {
      render({ props }) {
        const dom = document.createElement("span");
        dom.className = "preset-resource";
        const name =
          "title" in props ? props.title : "name" in props && props.name;
        dom.textContent = name ? `${label} · ${name}` : label;
        return { dom };
      },
    },
  )();
}

const schema = BlockNoteSchema.create({
  blockSpecs: {
    ...defaultBlockSpecs,
    database: resource("database", "데이터베이스"),
    childPage: resource("childPage", "페이지 링크"),
    image: resource("image", "이미지"),
    file: resource("file", "파일"),
    audio: resource("audio", "오디오"),
    video: resource("video", "동영상"),
  },
});

const media = ["image", "file", "audio", "video"] as const;
const excluded = new Set(
  media.map((type) => NODI_DICTIONARY.slash_menu[type].title),
);

export type ValidateBlocks = (blocks: PartialBlock[]) => void;

type Props = {
  blocks: PartialBlock[];
  theme: AppTheme;
  onChange?: (blocks: PartialBlock[]) => void;
  onInvalid: (invalid: boolean) => void;
  validate?: Ref<ValidateBlocks>;
  focusBody?: Ref<() => void>;
  toolbar?: HTMLDivElement | null;
};

export function PresetDocument({
  blocks,
  theme,
  onChange,
  onInvalid,
  validate,
  focusBody,
  toolbar,
}: Props) {
  const editable = !!onChange;
  const editor = useCreateBlockNote({
    schema,
    dictionary: NODI_DICTIONARY,
    domAttributes: {
      editor: { "aria-label": editable ? "프리셋 본문" : "프리셋 미리보기" },
    },
  });
  const [formattingTarget, setFormattingTarget] =
    useState<HTMLDivElement | null>(null);
  const [failed, setFailed] = useState(false);
  const loading = useRef(false);

  useImperativeHandle(
    focusBody,
    () => () => {
      if (!editable || failed) return;
      // A replacement may end on a selected resource. Find the first
      // editable text position, even in a nested list or table.
      const { doc, tr } = editor.prosemirrorState;
      const target = Selection.findFrom(doc.resolve(0), 1, true);
      if (!target) return;
      editor.prosemirrorView.dispatch(tr.setSelection(target).scrollIntoView());
      editor.focus();
    },
    [editor, editable, failed],
  );

  useImperativeHandle(
    validate,
    () => (next: PartialBlock[]) => {
      try {
        for (const block of next) blockToNode(block, editor.pmSchema).check();
      } catch {
        throw new Error(
          "파일에 지원하지 않는 블록이 있어요. 다른 JSON 파일을 선택해 주세요.",
        );
      }
    },
    [editor],
  );

  useLayoutEffect(() => {
    // A malformed import must not replace a working draft or crash the workspace.
    let invalid = false;
    loading.current = true;
    try {
      for (const block of blocks) blockToNode(block, editor.pmSchema).check();
      replacePageDocument(editor, blocks);
    } catch {
      invalid = true;
    } finally {
      loading.current = false;
    }
    setFailed(invalid);
    onInvalid(invalid);
  }, [editor, blocks, onInvalid]);

  return (
    <div className="preset-content">
      {toolbar &&
        !failed &&
        createPortal(
          <>
            <div
              ref={setFormattingTarget}
              className={`text-tools bn-root bn-mantine ${theme}`}
              data-color-scheme={theme}
              data-mantine-color-scheme={theme}
            />
            <WritingToolbar editor={editor} placement="bottom" />
          </>,
          toolbar,
        )}
      {failed && (
        <p role="alert">
          {editable
            ? "다른 노트나 JSON 파일에서 본문을 가져와 주세요."
            : "이 프리셋의 본문을 불러올 수 없어요."}
        </p>
      )}
      <div hidden={failed}>
        <BlockNoteView
          editor={editor}
          theme={theme}
          editable={editable}
          formattingToolbar={false}
          linkToolbar={editable}
          tableHandles={editable}
          sideMenu={false}
          slashMenu={false}
          filePanel={false}
          onChange={
            onChange
              ? () => {
                  if (!loading.current)
                    onChange(editor.document as unknown as PartialBlock[]);
                }
              : undefined
          }
        >
          {formattingTarget && !failed && (
            <FormattingToolbarController
              portalElement={formattingTarget}
              floatingUIOptions={dockedTextTools}
            />
          )}
          {editable && (
            <SuggestionMenuController
              triggerCharacter="/"
              getItems={async (query) =>
                filterSuggestionItems(
                  getDefaultReactSlashMenuItems(editor).filter(
                    (item) => !excluded.has(item.title),
                  ),
                  query,
                )
              }
            />
          )}
        </BlockNoteView>
      </div>
    </div>
  );
}
