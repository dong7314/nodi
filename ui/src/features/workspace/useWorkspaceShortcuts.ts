import type { Dispatch, SetStateAction } from "react";
import { useEffect } from "react";
import { isComposingKey } from "../../ime";

type WorkspaceShortcutsOptions = {
  openWorkspaceSearch: () => void;
  setSidebarOpen: Dispatch<SetStateAction<boolean>>;
  saveDocument: (options?: { notify?: boolean }) => void;
};

export function useWorkspaceShortcuts({
  openWorkspaceSearch,
  setSidebarOpen,
  saveDocument,
}: WorkspaceShortcutsOptions) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isComposingKey(event)) return;
      // Leave modified chords such as Mod+Shift+S (strikethrough) to the editor.
      if ((!event.metaKey && !event.ctrlKey) || event.shiftKey || event.altKey)
        return;
      const key = event.key.toLowerCase();
      if (key !== "s" && key !== "k" && key !== "\\") return;
      event.preventDefault();
      if (
        document.querySelector(
          ".confirm-layer, .assistant-dialog, .preset-editor",
        )
      )
        return;
      if (key === "k") {
        event.stopPropagation();
        openWorkspaceSearch();
        window.requestAnimationFrame(() => {
          document
            .querySelector<HTMLInputElement>(".workspace-search-input")
            ?.focus();
        });
        return;
      }
      if (key === "\\") {
        event.stopPropagation();
        setSidebarOpen((open) => !open);
        return;
      }
      saveDocument({ notify: true });
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  });
}
