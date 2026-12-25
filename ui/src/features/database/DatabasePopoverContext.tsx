import {
  createContext,
  useContext,
  useRef,
  type Dispatch,
  type SetStateAction,
} from "react";
import { isComposingKey } from "../../ime";

export type DatabasePopoverController = {
  openPopoverId: string | null;
  setOpenPopoverId: Dispatch<SetStateAction<string | null>>;
};

export const DatabasePopoverContext =
  createContext<DatabasePopoverController | null>(null);

export function useDatabasePopover(id: string) {
  const controller = useContext(DatabasePopoverContext);
  if (!controller)
    throw new Error(
      "Database popovers must be rendered inside DatabasePopoverContext.",
    );
  return {
    open: controller.openPopoverId === id,
    onOpenChange: (nextOpen: boolean) =>
      controller.setOpenPopoverId((current) =>
        nextOpen ? id : current === id ? null : current,
      ),
  };
}

export function useToolbarPopover(id: string) {
  const popover = useDatabasePopover(id);
  const condition = useRef<HTMLElement | null>(null);
  const escaped = useRef(false);

  const focusProps = {
    onOpenAutoFocus(event: Event) {
      escaped.current = false;
      const active = document.activeElement;
      condition.current =
        active instanceof HTMLElement && active.matches(".db-condition-edit")
          ? active
          : null;
      // Skip the reset action when opening a configured rule.
      const field =
        event.target instanceof HTMLElement &&
        event.target.querySelector<HTMLElement>(
          ".database-rule-fields :is(input, button):enabled",
        );
      if (field) {
        event.preventDefault();
        field.focus({ preventScroll: true });
      }
    },
    onEscapeKeyDown(event: KeyboardEvent) {
      if (isComposingKey(event)) event.preventDefault();
      escaped.current = !event.defaultPrevented;
    },
    onCloseAutoFocus(event: Event) {
      // Closing animations can outlast a click into another field or popover.
      if (!escaped.current || document.activeElement !== document.body) {
        event.preventDefault();
      } else if (condition.current?.isConnected) {
        event.preventDefault();
        condition.current.focus({ preventScroll: true });
      }
      // Otherwise Radix restores its trigger, including when a chip was removed.
    },
  };
  return { ...popover, focusProps };
}

export function pointIsInsideElement(
  element: Element,
  clientX: number,
  clientY: number,
) {
  const rect = element.getBoundingClientRect();
  return (
    clientX >= rect.left &&
    clientX <= rect.right &&
    clientY >= rect.top &&
    clientY <= rect.bottom
  );
}

export function keepParentPopoverOpenForNestedSelect(event: {
  target: EventTarget | null;
  currentTarget: EventTarget | null;
  detail?: { originalEvent?: Event };
  preventDefault: () => void;
}) {
  const target = event.target instanceof Element ? event.target : null;
  if (
    target?.closest(
      ".database-rule-popover, .database-settings-popover, .shadcn-select-content",
    )
  ) {
    event.preventDefault();
    return;
  }

  const parentPopover =
    event.currentTarget instanceof Element ? event.currentTarget : null;
  const originalEvent = event.detail?.originalEvent;
  if (
    parentPopover &&
    originalEvent &&
    "clientX" in originalEvent &&
    "clientY" in originalEvent &&
    typeof originalEvent.clientX === "number" &&
    typeof originalEvent.clientY === "number" &&
    pointIsInsideElement(
      parentPopover,
      originalEvent.clientX,
      originalEvent.clientY,
    )
  ) {
    event.preventDefault();
  }
}
