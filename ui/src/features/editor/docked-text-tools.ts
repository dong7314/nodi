import type { FloatingUIOptions } from "@blocknote/react";

export const dockedTextTools = {
  elementProps: { className: "docked-formatting" },
  // Escape belongs to the open picker or link form inside the fixed toolbar.
  useDismissProps: { escapeKey: false },
  useFloatingOptions: { middleware: [], transform: false },
  useTransitionStylesProps: { duration: 0 },
  useTransitionStatusProps: { duration: 0 },
} satisfies FloatingUIOptions;
