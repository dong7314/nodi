import { useEditorDOMElement, useEditorState } from "@blocknote/react";
import * as Popover from "@radix-ui/react-popover";
import {
  Bold,
  Check,
  ChevronDown,
  GripVertical,
  Italic,
  Strikethrough,
  Underline,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { isComposingKey } from "../../ime";
import { shortcuts } from "../../keyboard-shortcuts";
import {
  blockTypeLabel,
  navigate,
  useToolbarShortcut,
} from "./toolbar-navigation";
import type { NodiEditor } from "./editor-schema";
import { BLOCK_TRANSFORM_OPTIONS } from "./selection-model";

const marks = [
  { key: "bold", label: "굵게", icon: Bold },
  { key: "italic", label: "기울임꼴", icon: Italic },
  { key: "underline", label: "밑줄", icon: Underline },
  { key: "strike", label: "취소선", icon: Strikethrough },
] as const;

// Only switch between inline blocks. Converting to plain code can discard content.
const kinds = BLOCK_TRANSFORM_OPTIONS.filter(
  (item) => item.type !== "codeBlock",
);
const lists = kinds.filter(
  (item) =>
    item.type === "bulletListItem" ||
    item.type === "numberedListItem" ||
    item.type === "checkListItem",
);

function readSelection(editor: NodiEditor) {
  if (!editor.domElement || !editor.isEditable) return null;
  return editor.transact((tr) => {
    const { selection } = tr;
    if ("node" in selection || !selection.$from.parent.isTextblock) return null;
    const blocks = editor.getSelection()?.blocks ?? [
      editor.getTextCursorPosition().block,
    ];
    const keys = blocks.map((block) =>
      block.type === "heading" ? `heading-${block.props.level}` : block.type,
    );
    if (
      !keys.length ||
      !keys.every((key) => kinds.some((item) => item.key === key))
    )
      return null;
    return {
      ids: blocks.map((block) => block.id),
      kind: keys.every((key) => key === keys[0]) ? keys[0] : "mixed",
      marks: (tr.storedMarks ?? selection.$to.marks()).map(
        (mark) => mark.type.name,
      ),
    };
  });
}

export function WritingToolbar({
  editor,
  onSelectBlock,
  placement = "top",
}: {
  editor: NodiEditor;
  onSelectBlock?: () => void;
  placement?: "top" | "bottom";
}) {
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [otherField, setOtherField] = useState(false);
  const dom = useEditorDOMElement(editor);
  const selection = useEditorState({
    editor,
    selector: () => readSelection(editor),
  });
  const toolbar = useToolbarShortcut(dom ?? null);
  const blocked = otherField || !selection;
  const kind = selection?.kind ?? "paragraph";
  const label = blockTypeLabel(kind);

  useEffect(() => {
    if (blocked) setOpen(false);
  }, [blocked]);

  useEffect(() => {
    let active = true;
    const trackFocus = () => {
      if (!active) return;
      const target = document.activeElement;
      const inField =
        target instanceof HTMLElement &&
        target !== dom &&
        (target.isContentEditable ||
          target.matches("input,textarea,select,[role=textbox]"));
      setOtherField(inField);
    };
    // A preview editor can change focus synchronously while it mounts.
    const onFocusChange = () => queueMicrotask(trackFocus);
    trackFocus();
    document.addEventListener("focusin", onFocusChange);
    document.addEventListener("focusout", onFocusChange);
    return () => {
      active = false;
      document.removeEventListener("focusin", onFocusChange);
      document.removeEventListener("focusout", onFocusChange);
    };
  }, [dom]);

  const returnToEditor = () => {
    setOpen(false);
    if (
      blocked ||
      !editor.isEditable ||
      !editor.domElement ||
      editor.prosemirrorView.composing
    )
      return false;
    if (!editor.isFocused()) editor.focus();
    return true;
  };

  const convert = (item: (typeof kinds)[number], toggle = false) => {
    if (!returnToEditor()) return;
    const current = readSelection(editor);
    if (!current || (item.key === current.kind && !toggle)) return;
    editor.transact(() => {
      for (const id of current.ids) {
        if (toggle && item.key === current.kind)
          editor.updateBlock(id, { type: "paragraph" });
        else if (item.type === "heading")
          editor.updateBlock(id, { type: "heading", props: item.props });
        else editor.updateBlock(id, { type: item.type });
      }
    });
  };

  return (
    <div
      className="writing-toolbar"
      ref={toolbar}
      role="toolbar"
      aria-label="본문 서식"
      aria-keyshortcuts="Alt+F10"
      onMouseDown={(event) => {
        if (event.button === 0) event.preventDefault();
      }}
      onKeyDown={(event) => {
        if (
          event.key === "Escape" &&
          !open &&
          !isComposingKey(event.nativeEvent)
        ) {
          event.stopPropagation();
          returnToEditor();
        } else navigate(event);
      }}
    >
      {onSelectBlock && (
        <button
          type="button"
          aria-label="현재 블록 선택"
          className="touch-block-trigger"
          disabled={otherField || !dom}
          onClick={onSelectBlock}
        >
          <GripVertical size={17} aria-hidden />
        </button>
      )}
      <Popover.Root
        open={open && !blocked}
        onOpenChange={(next) => {
          if (!next || !editor.prosemirrorView.composing) setOpen(next);
        }}
      >
        <Popover.Trigger
          className="writing-kind"
          disabled={blocked}
          aria-label={`블록 유형, ${label}`}
          onClick={(event) => {
            if (open) {
              event.preventDefault();
              returnToEditor();
            }
          }}
        >
          {label} <ChevronDown size={14} strokeWidth={1.65} aria-hidden />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            ref={menu}
            className="writing-kind-menu"
            aria-label="블록 유형"
            side={placement}
            data-placement={placement}
            align="start"
            sideOffset={6}
            collisionPadding={10}
            onOpenAutoFocus={(event) => {
              const active = menu.current?.querySelector<HTMLButtonElement>(
                '[aria-pressed="true"]',
              );
              if (active) {
                event.preventDefault();
                active.focus();
              }
            }}
            onCloseAutoFocus={(event) => event.preventDefault()}
            onEscapeKeyDown={(event) => {
              event.preventDefault();
              if (!isComposingKey(event)) returnToEditor();
            }}
            onKeyDown={(event) => navigate(event, true)}
          >
            {kinds.map((item) => (
              <button
                type="button"
                key={item.key}
                aria-pressed={kind === item.key}
                onClick={() => convert(item)}
              >
                <item.icon size={16} strokeWidth={1.65} aria-hidden />
                {item.type === "paragraph" ? "본문" : item.label}
                {item.key === kind && (
                  <Check size={15} strokeWidth={1.65} aria-hidden />
                )}
              </button>
            ))}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <span aria-hidden className="writing-divider" />
      {marks.map(({ key, label, icon: Icon }) => (
        <button
          type="button"
          key={key}
          tabIndex={-1}
          aria-label={label}
          data-nodi-tooltip={`${label} (${shortcuts[key]})`}
          aria-pressed={selection?.marks.includes(key) ?? false}
          disabled={blocked}
          onClick={() => {
            if (returnToEditor() && readSelection(editor))
              editor.toggleStyles({ [key]: true });
          }}
        >
          <Icon size={16} strokeWidth={1.65} aria-hidden />
        </button>
      ))}
      <span aria-hidden className="writing-divider" />
      {lists.map((item) => (
        <button
          type="button"
          key={item.key}
          tabIndex={-1}
          aria-label={item.label}
          data-nodi-tooltip={`${item.label} (${shortcuts[item.type]})`}
          aria-pressed={item.key === kind}
          disabled={blocked}
          onClick={() => convert(item, true)}
        >
          <item.icon size={16} strokeWidth={1.65} aria-hidden />
        </button>
      ))}
    </div>
  );
}
