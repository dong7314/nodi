import { useEffect, useRef } from "react";
import { isComposingKey } from "../../ime";
import { BLOCK_TRANSFORM_OPTIONS } from "./selection-model";

const shortNames: Record<string, string> = {
  paragraph: "본문",
  bulletListItem: "글머리",
  numberedListItem: "번호",
  checkListItem: "할 일",
};

export function blockTypeLabel(kind: string) {
  return (
    shortNames[kind] ??
    BLOCK_TRANSFORM_OPTIONS.find((item) => item.key === kind)?.label ??
    "혼합"
  );
}

export { navigate } from "../../components/ui/button-navigation";

export function useToolbarShortcut(dom: HTMLElement | null) {
  const toolbar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const focusToolbar = (event: globalThis.KeyboardEvent) => {
      if (
        (event.target !== dom &&
          !(
            event.target instanceof HTMLElement &&
            event.target.matches(".bn-editor")
          )) ||
        !event.altKey ||
        event.key !== "F10" ||
        isComposingKey(event)
      )
        return;
      const first = Array.from(
        toolbar.current
          ?.closest(".desk-footer, .preset-formatting")
          ?.querySelectorAll<HTMLButtonElement>("button:enabled") ?? [],
      ).find((button) => button.getClientRects().length);
      if (!first) return;
      event.preventDefault();
      first.focus();
    };
    dom?.addEventListener("keydown", focusToolbar);
    return () => dom?.removeEventListener("keydown", focusToolbar);
  }, [dom]);

  return toolbar;
}
