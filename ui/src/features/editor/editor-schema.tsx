import {
  BlockNoteSchema,
  defaultBlockSpecs,
  type BlockNoteEditor,
  type PartialBlock,
} from "@blocknote/core";
import { insertOrUpdateBlockForSlashMenu } from "@blocknote/core/extensions";
import { ko } from "@blocknote/core/locales";
import {
  createReactBlockSpec,
  getDefaultReactSlashMenuItems,
  type DefaultReactSuggestionItem,
} from "@blocknote/react";
import { Database, FileText } from "lucide-react";
import { ChildPageBlock } from "../../ChildPageBlock";
import { InlineDatabase } from "../database/InlineDatabase";
import { APP_NOTICE_EVENT } from "../../attachment-storage";
import { shortcut, shortcuts } from "../../keyboard-shortcuts";
import { makeId } from "../../types";
import { nodiCodeBlockSpec } from "./code-block-spec";

// BlockNote merges the translated item last, after its own shortcut badge.
// The main editor and the page preview both use this dictionary.
const slash = ko.slash_menu;
const toolbar = ko.formatting_toolbar;
export const NODI_DICTIONARY = {
  ...ko,
  slash_menu: {
    ...slash,
    heading: { ...slash.heading, badge: shortcut("1", "Alt") },
    heading_2: { ...slash.heading_2, badge: shortcut("2", "Alt") },
    heading_3: { ...slash.heading_3, badge: shortcut("3", "Alt") },
    heading_4: { ...slash.heading_4, badge: shortcut("4", "Alt") },
    heading_5: { ...slash.heading_5, badge: shortcut("5", "Alt") },
    heading_6: { ...slash.heading_6, badge: shortcut("6", "Alt") },
    paragraph: { ...slash.paragraph, badge: shortcut("0", "Alt") },
    toggle_list: { ...slash.toggle_list, badge: shortcut("6", "Shift") },
    numbered_list: { ...slash.numbered_list, badge: shortcuts.numberedListItem },
    bullet_list: { ...slash.bullet_list, badge: shortcuts.bulletListItem },
    check_list: { ...slash.check_list, badge: shortcuts.checkListItem },
    // The installed code block extension has no Mod+Alt+C binding.
    code_block: { ...slash.code_block, badge: undefined },
  },
  formatting_toolbar: {
    ...toolbar,
    bold: { ...toolbar.bold, secondary_tooltip: shortcuts.bold },
    italic: { ...toolbar.italic, secondary_tooltip: shortcuts.italic },
    underline: { ...toolbar.underline, secondary_tooltip: shortcuts.underline },
    strike: { ...toolbar.strike, secondary_tooltip: shortcuts.strike },
    // Mod+K is handled by workspace search before the editor receives it.
    link: { ...toolbar.link, secondary_tooltip: "" },
  },
  placeholders: {
    ...ko.placeholders,
    default: "메모를 쓰거나 /로 블록 추가",
  },
  color_picker: {
    ...ko.color_picker,
    colors: {
      ...ko.color_picker.colors,
      default: "기본",
    },
  },
};

const databaseBlockSpec = createReactBlockSpec(
  {
    type: "database",
    propSchema: { databaseId: { default: "" } },
    content: "none",
  },
  {
    render: ({ block, editor }) => (
      <InlineDatabase
        databaseId={block.props.databaseId || `database-${block.id}`}
        locked={!editor.isEditable}
        onNotice={(message) =>
          window.dispatchEvent(
            new CustomEvent(APP_NOTICE_EVENT, { detail: message }),
          )
        }
        onRemove={() => editor.removeBlocks([block.id])}
      />
    ),
  },
);

const childPageBlockSpec = createReactBlockSpec(
  {
    type: "childPage",
    propSchema: {
      pageId: { default: "" },
      title: { default: "제목 없음" },
    },
    content: "none",
  },
  {
    render: ({ block }) => (
      <ChildPageBlock
        pageId={block.props.pageId}
        fallbackTitle={block.props.title}
      />
    ),
  },
);

export const editorSchema = BlockNoteSchema.create({
  blockSpecs: {
    ...defaultBlockSpecs,
    codeBlock: nodiCodeBlockSpec,
    database: databaseBlockSpec(),
    childPage: childPageBlockSpec(),
  },
});

export function getNodiSlashMenuItems(
  editor: BlockNoteEditor<any, any, any>,
  onCreatePage: () => void,
): DefaultReactSuggestionItem[] {
  const addPage = {
    title: "페이지",
    onItemClick: onCreatePage,
    aliases: [
      "page",
      "subpage",
      "child page",
      "페이지",
      "하위 페이지",
      "새 페이지",
    ],
    group: "Nodi 블록",
    icon: <FileText size={18} />,
    subtext: "현재 위치에 하위 페이지를 만들고 엽니다.",
  };
  const addDatabase = {
    title: "데이터베이스",
    onItemClick: () => {
      insertOrUpdateBlockForSlashMenu(editor, {
        type: "database",
        props: { databaseId: makeId("database") },
      } as unknown as PartialBlock);
    },
    aliases: [
      "database",
      "db",
      "property",
      "properties",
      "table",
      "timeline",
      "board",
      "kanban",
      "calendar",
      "데이터베이스",
      "속성",
      "테이블",
      "타임라인",
      "보드",
      "칸반",
      "캘린더",
    ],
    group: "Nodi 블록",
    icon: <Database size={18} />,
    subtext: "테이블, 보드, 캘린더, 타임라인",
  };

  const visibleDefaultItems = getDefaultReactSlashMenuItems(editor).filter(
    (item) => {
      const title = item.title.trim().toLocaleLowerCase();
      return !["video", "audio", "비디오", "오디오"].includes(title);
    },
  );

  return [...visibleDefaultItems, addPage, addDatabase];
}

export type NodiEditor = BlockNoteEditor<
  typeof editorSchema.blockSchema,
  typeof editorSchema.inlineContentSchema,
  typeof editorSchema.styleSchema
>;
