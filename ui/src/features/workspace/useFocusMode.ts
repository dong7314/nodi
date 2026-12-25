import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { isComposingKey } from "../../ime";
import type { useWorkspacePanels } from "./useWorkspacePanels";

export function useFocusMode(
  pageId: string,
  panels: ReturnType<typeof useWorkspacePanels>,
) {
  const [focused, setFocused] = useState(false);
  const { editorStageRef } = panels;
  const restoreMemo = useRef<(() => void) | null>(null);
  const toggleFocus = useCallback(() => {
    const stage = editorStageRef.current;
    if (stage?.classList.contains("is-home") && stage.scrollTop > 0) {
      // The heading moves outside the scrolling memo when focus mode ends.
      // Keep the same line in view, or stay pinned to the end while writing.
      const atEnd =
        stage.scrollHeight - stage.clientHeight - stage.scrollTop <= 2;
      const bounds = stage.getBoundingClientRect();
      const line = document
        .elementFromPoint(bounds.left + bounds.width / 2, bounds.top + 16)
        ?.closest(".bn-block-content");
      const offset = line ? line.getBoundingClientRect().top - bounds.top : 0;
      restoreMemo.current = () => {
        if (!stage.isConnected || !stage.classList.contains("is-home")) return;
        if (atEnd) stage.scrollTop = stage.scrollHeight;
        else if (line && stage.contains(line)) {
          stage.scrollTop +=
            line.getBoundingClientRect().top -
            stage.getBoundingClientRect().top -
            offset;
        }
      };
    }
    setFocused((value) => !value);
  }, [editorStageRef]);
  useLayoutEffect(() => {
    restoreMemo.current?.();
    restoreMemo.current = null;
  }, [focused]);
  useEffect(() => {
    setFocused(false);
  }, [pageId, panels.workspaceSection, panels.sidebarOpen, panels.compact]);
  useEffect(() => {
    if (!focused) return;
    const escape = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        isComposingKey(event)
      )
        return;
      if (
        document.querySelector(
          '[role="dialog"],[role="menu"],[role="listbox"],.bn-suggestion-menu,.nodi-context-menu',
        )
      )
        return;
      toggleFocus();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [focused, toggleFocus]);
  return { focused, toggleFocus };
}
