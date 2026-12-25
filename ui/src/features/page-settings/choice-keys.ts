import type { KeyboardEvent } from "react";

// One tab stop per group. Measure the rendered columns so arrows also work
// when a touch device or a narrow panel uses fewer columns.
export function moveChoiceFocus(event: KeyboardEvent<HTMLDivElement>) {
  if (
    ![
      "ArrowRight",
      "ArrowLeft",
      "ArrowUp",
      "ArrowDown",
      "Home",
      "End",
    ].includes(event.key)
  )
    return;
  const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
  const current = buttons.indexOf(event.target as HTMLButtonElement);
  if (current < 0) return;
  const columns = getComputedStyle(
    event.currentTarget,
  ).gridTemplateColumns.split(" ").length;
  const next = {
    ArrowRight: current + 1,
    ArrowLeft: current - 1,
    ArrowUp: current - columns,
    ArrowDown: current + columns,
    Home: 0,
    End: buttons.length - 1,
  }[event.key];
  event.preventDefault();
  if (next === undefined || !buttons[next]) return;
  buttons[next].focus({ preventScroll: true });
  buttons[next].scrollIntoView({ block: "nearest", inline: "nearest" });
}
