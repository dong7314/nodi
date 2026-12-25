import type { StoredPage } from "../../page-store";
import { blockPlainText } from "../editor/clipboard";

export function noteExcerpt(page: StoredPage) {
  const lines: string[] = [];
  for (const block of page.blocks.slice(0, 8)) {
    // Don't append a new section heading to the end of a short introduction.
    if (lines.length && block.type === "heading") break;
    const text = blockPlainText(block)
      .trim()
      .slice(0, 160)
      .replace(/\s+/g, " ");
    if (!text || text === page.title.trim() || text === lines[0]) continue;
    lines.push(text);
    if (lines.length === 2 || text.length >= 80) break;
  }
  return lines.join("\n");
}
