import {
  prosemirrorSliceToSlicedBlocks,
  type BlockNoteEditor,
  type PartialBlock,
} from "@blocknote/core";
import type { DatabaseState } from "../database/database-model";
import { APP_NOTICE_EVENT } from "../../attachment-storage";
import {
  collectDatabaseSnapshots,
  copyDatabaseReferences,
} from "../../database-copy";
import { resolveCodeBlockLanguage } from "./code-languages";

export const NODI_BLOCK_CLIPBOARD_MIME = "application/x-nodi-blocks+json";

function clipboardContentPlainText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content.map(clipboardContentPlainText).join("");
  }
  if (!content || typeof content !== "object") return "";

  const value = content as {
    type?: unknown;
    text?: unknown;
    content?: unknown;
    rows?: unknown;
  };
  if (typeof value.text === "string") return value.text;
  if (value.type === "tableContent" && Array.isArray(value.rows)) {
    return value.rows
      .map((row) => {
        if (
          !row ||
          typeof row !== "object" ||
          !("cells" in row) ||
          !Array.isArray(row.cells)
        )
          return "";
        return row.cells.map(clipboardContentPlainText).join("\t");
      })
      .join("\n");
  }
  return clipboardContentPlainText(value.content);
}

export function blockPlainText(block: { content?: unknown }) {
  return clipboardContentPlainText(block.content);
}

function clipboardBlocksPlainText(
  blocks: Array<{ content?: unknown; children?: unknown }>,
) {
  const blockText = (block: {
    content?: unknown;
    children?: unknown;
  }): string => {
    const content = clipboardContentPlainText(block.content);
    const children = Array.isArray(block.children)
      ? block.children
          .filter(
            (child): child is { content?: unknown; children?: unknown } =>
              Boolean(child) && typeof child === "object",
          )
          .map(blockText)
          .filter(Boolean)
          .join("\n")
      : "";
    return [content, children].filter(Boolean).join("\n");
  };

  return blocks.map(blockText).join("\n");
}

function clipboardBlockWithoutId(value: unknown): PartialBlock | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const block = value as {
    type?: unknown;
    props?: unknown;
    content?: unknown;
    children?: unknown;
  };
  if (typeof block.type !== "string") return null;

  const partialBlock: Record<string, unknown> = { type: block.type };
  if (
    block.props &&
    typeof block.props === "object" &&
    !Array.isArray(block.props)
  ) {
    partialBlock.props = block.props;
  }
  if ("content" in block && block.content !== undefined) {
    partialBlock.content = block.content;
  }
  if (Array.isArray(block.children)) {
    const children = block.children
      .map(clipboardBlockWithoutId)
      .filter((child): child is PartialBlock => child !== null);
    if (children.length > 0) partialBlock.children = children;
  }
  return partialBlock as unknown as PartialBlock;
}

export function writeEditorBlocksToClipboard(
  clipboardData: DataTransfer,
  activeEditor: BlockNoteEditor<any, any, any>,
  blocks: PartialBlock[],
) {
  const payload = JSON.stringify({
    version: 1,
    blocks,
    databases: collectDatabaseSnapshots(
      blocks,
      true,
      activeEditor.prosemirrorView.dom,
    ),
  });
  const externalHtml = activeEditor.blocksToHTMLLossy(blocks);
  const blockNoteHtml = activeEditor.blocksToFullHTML(blocks);
  clipboardData.clearData();
  clipboardData.setData(NODI_BLOCK_CLIPBOARD_MIME, payload);
  clipboardData.setData("blocknote/html", blockNoteHtml);
  clipboardData.setData("text/html", externalHtml);
  clipboardData.setData("text/plain", clipboardBlocksPlainText(blocks));
}

export function copySelectedDatabaseBlocks(
  event: Pick<
    ClipboardEvent,
    "target" | "clipboardData" | "preventDefault" | "stopPropagation"
  >,
  activeEditor: BlockNoteEditor<any, any, any>,
  cut = false,
) {
  if (!event.clipboardData) return false;
  // Cell inputs and other native controls own their text selection even while
  // ProseMirror retains an earlier whole-document selection.
  const target = event.target instanceof Element ? event.target : null;
  if (target?.closest("input, textarea, select")) return false;
  const view = activeEditor.prosemirrorView;
  const { state } = view;
  let { from, to } = state.selection;
  const nativeSelection = window.getSelection();
  if (
    nativeSelection?.rangeCount &&
    !nativeSelection.isCollapsed &&
    view.dom.contains(nativeSelection.anchorNode) &&
    view.dom.contains(nativeSelection.focusNode)
  ) {
    const range = nativeSelection.getRangeAt(0);
    const parent =
      range.commonAncestorContainer instanceof Element
        ? range.commonAncestorContainer
        : range.commonAncestorContainer.parentElement;
    const island = parent?.closest('[contenteditable="false"]');
    if (island && island !== view.dom && view.dom.contains(island))
      return false;
    // Capture runs before ProseMirror observes the native selection. This also
    // handles native selections in a read-only preview without changing it.
    from = view.posAtDOM(range.startContainer, range.startOffset);
    to = view.posAtDOM(range.endContainer, range.endOffset);
  }
  if (from === to) return false;
  const slice = state.doc.slice(from, to, true);
  let includesDatabase = false;
  slice.content.descendants((node) => {
    if (node.type.name === "database") includesDatabase = true;
  });
  if (!includesDatabase) return false;

  event.preventDefault();
  event.stopPropagation();
  try {
    // Keep partial paragraphs at either edge instead of copying whole blocks.
    const blocks = prosemirrorSliceToSlicedBlocks(slice)
      .blocks as PartialBlock[];
    writeEditorBlocksToClipboard(event.clipboardData, activeEditor, blocks);
    if (cut && activeEditor.isEditable) {
      view.dispatch(
        state.tr
          .deleteRange(from, to)
          .scrollIntoView()
          .setMeta("uiEvent", "cut"),
      );
    }
  } catch (error) {
    window.dispatchEvent(
      new CustomEvent(APP_NOTICE_EVENT, {
        detail:
          error instanceof Error
            ? error.message
            : "블록을 클립보드에 복사하지 못했어요",
      }),
    );
  }
  return true;
}

function parseNodiClipboardBlocks(
  clipboardData: DataTransfer | null,
  copyDatabases = false,
): PartialBlock[] | null {
  const rawPayload = clipboardData?.getData(NODI_BLOCK_CLIPBOARD_MIME);
  if (!rawPayload) return null;
  try {
    const payload = JSON.parse(rawPayload) as {
      version?: unknown;
      blocks?: unknown;
      databases?: Record<string, DatabaseState>;
    };
    if (payload.version !== 1 || !Array.isArray(payload.blocks)) return null;
    const sourceBlocks = copyDatabases
      ? copyDatabaseReferences(payload.blocks, payload.databases)
      : payload.blocks;
    const blocks = sourceBlocks
      .map(clipboardBlockWithoutId)
      .filter((block): block is PartialBlock => block !== null);
    return blocks.length > 0 ? blocks : null;
  } catch (error) {
    if (copyDatabases) {
      window.dispatchEvent(
        new CustomEvent(APP_NOTICE_EVENT, {
          detail:
            error instanceof Error
              ? error.message
              : "복사한 표를 불러오지 못했어요",
        }),
      );
      return [];
    }
    return null;
  }
}

export function pasteNodiClipboardBlocks(
  activeEditor: BlockNoteEditor<any, any, any>,
  clipboardData: DataTransfer | null,
) {
  const blocks = parseNodiClipboardBlocks(clipboardData, true);
  if (!blocks) return false;
  if (blocks.length === 0) return true;

  return pasteClipboardBlocks(activeEditor, blocks);
}

function pasteClipboardBlocks(
  activeEditor: BlockNoteEditor<any, any, any>,
  blocks: PartialBlock[],
) {
  if (blocks.length === 0) return false;

  let targetBlock = activeEditor.document.at(-1);
  try {
    targetBlock = activeEditor.getTextCursorPosition().block;
  } catch {
    // A non-text block may currently hold a node selection. In that case,
    // appending after the final document block is the safest deterministic
    // fallback.
  }
  if (!targetBlock) return true;

  const isEmptyParagraph =
    targetBlock.type === "paragraph" &&
    blockPlainText(targetBlock).length === 0 &&
    targetBlock.children.length === 0;
  const insertedBlocks = isEmptyParagraph
    ? activeEditor.replaceBlocks([targetBlock.id], blocks).insertedBlocks
    : activeEditor.insertBlocks(blocks, targetBlock.id, "after");
  const finalInsertedBlock = insertedBlocks.at(-1);
  if (finalInsertedBlock) {
    window.requestAnimationFrame(() => {
      activeEditor.focus();
      try {
        activeEditor.setTextCursorPosition(finalInsertedBlock.id, "end");
      } catch {
        // Blocks without inline content cannot receive a text cursor.
      }
    });
  }
  return true;
}

function clipboardHTMLWithLineBreaksToText(value: string) {
  if (!value) return "";
  const parsed = new DOMParser().parseFromString(value, "text/html");
  parsed.body.querySelectorAll("br").forEach((lineBreak) => {
    lineBreak.replaceWith(parsed.createTextNode("\n"));
  });
  parsed.body
    .querySelectorAll("p, li, h1, h2, h3, h4, h5, h6, pre, blockquote, tr")
    .forEach((block) => {
      if (block.nextSibling) block.append(parsed.createTextNode("\n"));
    });
  return (parsed.body.textContent ?? "")
    .replaceAll("\u00a0", " ")
    .replace(/\r\n?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/\n$/, "");
}

export function codeBlockClipboardText(clipboardData: DataTransfer | null) {
  if (!clipboardData) return "";
  const copiedBlocks = parseNodiClipboardBlocks(clipboardData);
  if (copiedBlocks) {
    return clipboardBlocksPlainText(copiedBlocks);
  }

  const plainText = clipboardData.getData("text/plain").replace(/\r\n?/g, "\n");

  // BlockNote keeps hard breaks in its HTML payload even when a browser's
  // text/plain representation flattens a multi-line selection.
  for (const mimeType of ["blocknote/html", "text/html"]) {
    const richText = clipboardHTMLWithLineBreaksToText(
      clipboardData.getData(mimeType),
    );
    if (richText.includes("\n")) return richText;
  }
  return plainText;
}

function parseFencedCodeClipboard(value: string): PartialBlock | null {
  const normalized = value.replace(/\r\n?/g, "\n");
  const lines = normalized.split("\n");
  while (lines.length > 0 && lines[0].trim() === "") lines.shift();
  while (lines.length > 0 && lines.at(-1)?.trim() === "") lines.pop();
  if (lines.length < 2) return null;

  const opening = lines[0].match(
    /^ {0,3}(`{3,}|~{3,})(?:[ \t]*([^\s`~]+))?[ \t]*$/,
  );
  const closing = lines.at(-1)?.match(/^ {0,3}(`{3,}|~{3,})[ \t]*$/);
  if (!opening || !closing) return null;
  if (opening[1][0] !== closing[1][0] || closing[1].length < opening[1].length)
    return null;

  return {
    type: "codeBlock",
    props: { language: resolveCodeBlockLanguage(opening[2] ?? "") },
    content: lines.slice(1, -1).join("\n"),
  } as PartialBlock;
}

export function pasteFencedCodeClipboard(
  activeEditor: BlockNoteEditor<any, any, any>,
  clipboardData: DataTransfer | null,
) {
  const plainText = clipboardData?.getData("text/plain");
  if (!plainText) return false;
  const codeBlock = parseFencedCodeClipboard(plainText);
  return codeBlock ? pasteClipboardBlocks(activeEditor, [codeBlock]) : false;
}

export function pasteStructuredMarkdownClipboard(
  activeEditor: BlockNoteEditor<any, any, any>,
  clipboardData: DataTransfer | null,
) {
  const plainText = clipboardData?.getData("text/plain");
  if (!plainText) return false;

  const markdown = plainText.replace(/\r\n?/g, "\n");
  const hasBlockSyntax = [
    /(?:^|\n) {0,3}#{1,6}[ \t]+\S/,
    /(?:^|\n) {0,3}(?:`{3,}|~{3,})[^\n]*\n/,
    /(?:^|\n)[ \t]{0,5}(?:[-+*]|\d+\.)[ \t]+\S/,
    /(?:^|\n) {0,3}>[ \t]+\S/,
    /(?:^|\n) {0,3}(?:-{3,}|\*{3,}|_{3,})[ \t]*(?:\n|$)/,
    /(?:^|\n)[ \t]*\|[^\n]+\|[ \t]*\n[ \t]*\|?[ :|-]+\|/,
  ].some((pattern) => pattern.test(markdown));
  if (!hasBlockSyntax) return false;

  activeEditor.pasteMarkdown(markdown);
  return true;
}
