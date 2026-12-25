import { useEditorDOMElement } from "@blocknote/react";
import { useEffect } from "react";
import { TextSelection } from "prosemirror-state";
import type { NodiEditor } from "./editor-schema";

// Firefox can place the caret before focus but deliver selectionchange after
// ProseMirror's focus timer. Preserve that first click before the timer can
// restore the old position, including when the click is inside a table cell.
export function usePointerCaret(editor: NodiEditor) {
  const dom = useEditorDOMElement(editor);
  useEffect(() => {
    if (!dom) return;
    let clickedLine: HTMLElement | null = null;
    const reset = () => {
      clickedLine = null;
    };
    const rememberLine = (event: MouseEvent) => {
      reset();
      if (
        event.button !== 0 ||
        event.detail !== 1 ||
        event.shiftKey ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        dom.ownerDocument.activeElement === dom ||
        !(event.target instanceof HTMLElement) ||
        !event.target.isContentEditable
      )
        return;
      clickedLine = event.target.closest(".bn-inline-content, td, th");
    };
    const syncCaret = () => {
      const line = clickedLine;
      reset();
      const native = dom.ownerDocument.getSelection();
      if (
        !line ||
        !native?.isCollapsed ||
        !native.anchorNode ||
        !line.contains(native.anchorNode)
      )
        return;
      const view = editor.prosemirrorView;
      if (!view.editable || view.composing || !view.hasFocus()) return;
      const pos = view.posAtDOM(native.anchorNode, native.anchorOffset);
      const { state } = view;
      if (pos < 0 || !state.doc.resolve(pos).parent.inlineContent) return;
      const caret = TextSelection.create(state.doc, pos);
      if (!caret.eq(state.selection)) {
        view.dispatch(state.tr.setSelection(caret).setMeta("pointer", true));
      }
    };
    dom.addEventListener("mousedown", rememberLine, true);
    dom.addEventListener("focus", syncCaret);
    dom.ownerDocument.addEventListener("mouseup", reset, true);
    return () => {
      dom.removeEventListener("mousedown", rememberLine, true);
      dom.removeEventListener("focus", syncCaret);
      dom.ownerDocument.removeEventListener("mouseup", reset, true);
    };
  }, [dom, editor]);
}
