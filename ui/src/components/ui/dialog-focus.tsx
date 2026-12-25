import { useFocusGuards } from "@radix-ui/react-focus-guards";
import { FocusScope } from "@radix-ui/react-focus-scope";
import type { ReactElement, RefObject } from "react";

/** Existing dialog shells share Radix's focus stack with nested popovers. */
export function DialogFocus({
  children,
  initialFocusRef,
  closing = false,
  modal = true,
}: {
  children: ReactElement;
  initialFocusRef?: RefObject<HTMLElement | null>;
  closing?: boolean;
  modal?: boolean;
}) {
  useFocusGuards();
  return (
    <FocusScope
      asChild
      loop={modal && !closing}
      trapped={modal && !closing}
      inert={closing}
      onUnmountAutoFocus={(event) => {
        // The user may already have clicked into the editor during the exit animation.
        if (document.activeElement && document.activeElement !== document.body) {
          event.preventDefault();
        }
      }}
      onMountAutoFocus={(event) => {
        if (initialFocusRef?.current) {
          event.preventDefault();
          initialFocusRef.current.focus({ preventScroll: true });
        }
      }}
    >
      {children}
    </FocusScope>
  );
}
