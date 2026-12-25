import type { StoredPage } from "../../page-store";
import type { NodiEditor } from "../editor/editor-schema";
import { formatHomeMemoDate } from "../workspace/home-model";

export const homeLayouts = [
  {
    id: "plan",
    label: "오늘의 계획",
    sections: [
      ["오늘 할 일", "checkListItem"],
      ["메모", "paragraph"],
    ],
  },
  {
    id: "meeting",
    label: "회의록",
    sections: [
      ["논의할 내용", "bulletListItem"],
      ["결정 사항", "bulletListItem"],
      ["다음 할 일", "checkListItem"],
    ],
  },
  {
    id: "idea",
    label: "아이디어",
    sections: [
      ["떠오른 생각", "paragraph"],
      ["다음 단계", "checkListItem"],
    ],
  },
] as const;

export type HomeWritingAction =
  | "write"
  | "date"
  | "task"
  | (typeof homeLayouts)[number]["id"];

type Line = { content?: unknown; children?: readonly unknown[] };

function emptyLine(block: Line) {
  return (
    !block.children?.length &&
    (block.content == null ||
      block.content === "" ||
      (Array.isArray(block.content) && !block.content.length))
  );
}

export function blankMemo(
  blocks: StoredPage["blocks"] | NodiEditor["document"],
) {
  return (
    blocks.length === 1 &&
    blocks[0].type === "paragraph" &&
    emptyLine(blocks[0])
  );
}

// Keep all shortcuts in the editor's own undo history and autosave stream.
export function startWriting(editor: NodiEditor, action: HomeWritingAction) {
  const blocks = editor.document;
  const last = blocks.at(-1);
  if (!last) return;
  let target: string;
  if (action === "write") {
    target =
      last.type === "paragraph" && emptyLine(last)
        ? last.id
        : editor.insertBlocks([{ type: "paragraph" }], last, "after")[0].id;
  } else if (action === "date") {
    const date = formatHomeMemoDate();
    const blank = last.type === "paragraph" && emptyLine(last);
    const previous = blank ? blocks.at(-2) : last;
    if (
      blank &&
      previous?.type === "heading" &&
      previous.content.length === 1 &&
      previous.content[0].type === "text" &&
      previous.content[0].text === date
    ) {
      target = last.id;
    } else {
      const entry = [
        {
          type: "heading" as const,
          props: { level: 2 as const },
          content: date,
        },
        { type: "paragraph" as const },
      ];
      const added = blank
        ? editor.replaceBlocks([last], entry).insertedBlocks
        : editor.insertBlocks(entry, last, "after");
      target = added[1].id;
    }
  } else if (action === "task") {
    // BlockNote can insert a trailing paragraph after the last checklist item.
    const blank = last.type === "paragraph" && emptyLine(last);
    const candidate = blank ? blocks.at(-2) : last;
    if (
      candidate?.type === "checkListItem" &&
      !candidate.props.checked &&
      emptyLine(candidate)
    ) {
      target = candidate.id;
    } else if (blank) {
      editor.updateBlock(last, {
        type: "checkListItem",
        props: { checked: false },
      });
      target = last.id;
    } else {
      target = editor.insertBlocks(
        [{ type: "checkListItem" }],
        last,
        "after",
      )[0].id;
    }
  } else {
    const layout = homeLayouts.find((item) => item.id === action);
    // The view may have changed since the blank-state buttons were rendered.
    if (!layout || !blankMemo(blocks)) return;
    const lines = layout.sections.flatMap(([title, type]) => [
      {
        type: "heading" as const,
        props: { level: 2 as const },
        content: title,
      },
      { type },
    ]);
    const { insertedBlocks } = editor.replaceBlocks([last], lines);
    target = insertedBlocks[1].id;
  }
  editor.setTextCursorPosition(target, "start");
  editor.focus();
  editor.prosemirrorView.dispatch(editor.prosemirrorState.tr.scrollIntoView());
}
