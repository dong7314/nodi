import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type RefObject,
} from "react";
import { isComposingKey } from "../../ime";
import { useSidePanelMotion } from "../documents/useSidePanelMotion";

import type { PageProperty as PropertyMenu } from "./page-settings";
const menus: Record<PropertyMenu, string> = {
  status: ".page-settings-status-menu",
  tags: ".tag-picker-menu",
  date: ".shadcn-date-content",
};

export function usePageSettingsPanel(
  closeRef: RefObject<(() => void) | null>,
  onClose: () => void,
) {
  const panelRef = useRef<HTMLElement>(null);
  const [openPropertyMenu, setOpenPropertyMenu] = useState<PropertyMenu | null>(
    null,
  );
  const [closing, setClosing] = useState(false);
  const dismiss = useSidePanelMotion(panelRef, ".document-metadata", onClose);
  const close = useCallback(() => {
    setOpenPropertyMenu(null);
    setClosing(true);
    dismiss();
  }, [dismiss]);
  useImperativeHandle(closeRef, () => close, [close]);

  useEffect(() => {
    if (closing) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        isComposingKey(event)
      )
        return;
      if (openPropertyMenu) {
        setOpenPropertyMenu(null);
        return;
      }
      const dialog =
        event.target instanceof Element &&
        event.target.closest('[role="dialog"]');
      if (dialog && dialog !== panelRef.current) return;
      close();
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      // Property pickers render in portals outside the drawer.
      if (openPropertyMenu) {
        if (
          target.closest(menus[openPropertyMenu]) ||
          target.closest(
            `[data-page-property-menu="${openPropertyMenu}"] button`,
          )
        )
          return;
        setOpenPropertyMenu(null);
      }
      if (
        !target.closest(".main-area, .sidebar") ||
        target.closest(
          ".document-tabs, .child-page-block, .block-comment-marker, .page-settings-trigger, .page-symbol",
        )
      )
        return;
      close();
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [close, closing, openPropertyMenu]);

  const changePropertyMenu = (menu: PropertyMenu, open: boolean) => {
    setOpenPropertyMenu((current) =>
      open ? menu : current === menu ? null : current,
    );
  };
  return { panelRef, close, closing, openPropertyMenu, changePropertyMenu };
}
