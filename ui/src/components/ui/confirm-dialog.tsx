import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { isComposingKey } from "../../ime";
import { Button } from "./button";
import { DialogCloseButton } from "./dialog-close-button";
import { DialogFocus } from "./dialog-focus";

type ConfirmDialogProps = {
  ariaLabel: string;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  variant?: "danger" | "primary";
  onCancel: () => void;
  onConfirm: () => void;
};

export function ConfirmDialog({
  ariaLabel,
  title,
  description,
  confirmLabel,
  variant = "danger",
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const [isClosing, setIsClosing] = useState(false);
  const titleId = useId();
  const descriptionId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const closeTimerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    },
    [],
  );

  const closeWithAnimation = (afterClose: () => void) => {
    if (closeTimerRef.current !== null) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      afterClose();
      return;
    }
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      afterClose();
    }, 140);
  };

  return createPortal(
    <div
      className={`confirm-layer${isClosing ? " is-closing" : ""}`}
      role="presentation"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || isComposingKey(event.nativeEvent)) return;
        event.preventDefault();
        event.stopPropagation();
        closeWithAnimation(onCancel);
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) closeWithAnimation(onCancel);
      }}
    >
      <DialogFocus initialFocusRef={cancelRef} closing={isClosing}>
        <div
          className="confirm-dialog"
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          aria-describedby={`${titleId} ${descriptionId}`}
          onPointerDown={(event) => event.stopPropagation()}
        >
          <header>
            <h2 id={titleId}>{title}</h2>
            {/* Explicit tab stops keep all three actions reachable in WebKit. */}
            <DialogCloseButton
              label={`${ariaLabel} 닫기`}
              tabIndex={0}
              disabled={isClosing}
              onClick={() => closeWithAnimation(onCancel)}
            />
          </header>
          <p id={descriptionId}>{description}</p>
          <footer className="dialog-actions">
            <Button
              ref={cancelRef}
              tabIndex={0}
              className="dialog-action confirm-cancel"
              disabled={isClosing}
              onClick={() => closeWithAnimation(onCancel)}
            >
              취소
            </Button>
            <Button
              className="dialog-action"
              variant={variant}
              tabIndex={0}
              disabled={isClosing}
              onClick={() => closeWithAnimation(onConfirm)}
            >
              {confirmLabel}
            </Button>
          </footer>
        </div>
      </DialogFocus>
    </div>,
    document.body,
  );
}
