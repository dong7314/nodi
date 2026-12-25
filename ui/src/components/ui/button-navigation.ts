import type { KeyboardEvent } from "react";
import { isComposingKey } from "../../ime";

export function navigate(
  event: KeyboardEvent<HTMLDivElement>,
  vertical = false,
  columns = 1,
) {
  if (
    isComposingKey(event.nativeEvent) ||
    !event.currentTarget.contains(event.target as Node)
  )
    return;
  const buttons = Array.from(
    event.currentTarget.querySelectorAll<HTMLButtonElement>("button:enabled"),
  );
  const visible = buttons.filter((button) => button.getClientRects().length);
  const index = visible.indexOf(event.target as HTMLButtonElement);
  let next: number;
  switch (event.key) {
    case vertical ? "ArrowDown" : "ArrowRight":
      next = index + columns;
      break;
    case vertical ? "ArrowUp" : "ArrowLeft":
      next = index - columns;
      break;
    case "ArrowRight":
    case "ArrowLeft":
      if (columns === 1) return;
      next = index + (event.key === "ArrowRight" ? 1 : -1);
      break;
    case "Home":
      next = 0;
      break;
    case "End":
      next = visible.length - 1;
      break;
    default:
      return;
  }
  event.preventDefault();
  visible[(next + visible.length) % visible.length]?.focus();
}
