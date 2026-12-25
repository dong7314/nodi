import { SideMenuController, type FloatingUIOptions } from "@blocknote/react";

const menuOptions = {
  elementProps: { className: "editor-side-menu" },
  useFloatingOptions: {
    placement: "left-start",
    middleware: [
      {
        name: "firstLine",
        fn({ elements, rects, y }) {
          const reference = elements.reference;
          const block =
            reference instanceof Element ? reference : reference.contextElement;
          // The block can include nested blocks. Measure only its own first
          // line, which exists even for a heading showing a placeholder.
          const line = block?.querySelector<HTMLElement>(
            ":scope > .bn-block-content .bn-inline-content",
          );
          if (!block) return {};
          if (!line) {
            const title = block.querySelector<HTMLElement>(
              ":scope > .node-database .database-block-head, :scope > .bn-block-content .database-block-head",
            );
            if (!title) return {};
            const rect = title.getBoundingClientRect();
            return {
              y:
                y +
                rect.top -
                block.getBoundingClientRect().top +
                (rect.height - rects.floating.height) / 2,
            };
          }

          const lineHeight = parseFloat(getComputedStyle(line).lineHeight);
          if (!Number.isFinite(lineHeight)) return {};
          const inset =
            line.getBoundingClientRect().top -
            block.getBoundingClientRect().top;
          return { y: y + inset + (lineHeight - rects.floating.height) / 2 };
        },
      },
    ],
  },
  // Never leave a fading, non-interactive copy on the previous block.
  useTransitionStylesProps: { duration: 0 },
  useTransitionStatusProps: { duration: 0 },
} satisfies FloatingUIOptions;

export function EditorSideMenu() {
  return <SideMenuController floatingUIOptions={menuOptions} />;
}
