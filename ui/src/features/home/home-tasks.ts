import { ROOT_PAGE_ID, type StoredPage } from "../../page-store";
import { blockPlainText } from "../editor/clipboard";
import type { NodiEditor } from "../editor/editor-schema";

export type HomeTask = {
  pageId: string;
  blockId?: string;
  title: string;
  text: string;
  index: number;
};

// Reuse each unchanged page's summary when the active memo changes.
type TaskSummary = {
  done: number;
  total: number;
  pending: Pick<HomeTask, "blockId" | "text" | "index">[];
};
const summaries = new WeakMap<StoredPage["blocks"], TaskSummary>();
export function summarizeTasks(blocks: StoredPage["blocks"]) {
  const saved = summaries.get(blocks);
  if (saved) return saved;
  const result: TaskSummary = { done: 0, total: 0, pending: [] };
  const visit = (items: StoredPage["blocks"]) => {
    for (const block of items) {
      if (block.type === "checkListItem") {
        const index = result.total++;
        if (block.props?.checked) result.done++;
        else {
          const text = blockPlainText(block).trim();
          if (text) result.pending.push({ blockId: block.id, text, index });
        }
      }
      if (block.children?.length) visit(block.children);
    }
  };
  visit(blocks);
  summaries.set(blocks, result);
  return result;
}

// Stop as soon as the visible rows and one lookahead row are accounted for.
export function pendingTasks(
  home: StoredPage,
  recent: StoredPage[],
  limit: number,
) {
  const tasks: HomeTask[] = [];
  for (const page of [home, ...recent]) {
    for (const task of summarizeTasks(page.blocks).pending) {
      tasks.push({
        ...task,
        pageId: page.id,
        title:
          page.id === ROOT_PAGE_ID
            ? "홈 메모"
            : page.title.trim() || "제목 없음",
      });
      if (tasks.length === limit) return tasks;
    }
  }
  return tasks;
}

export function revealTask(container: HTMLElement, task: HomeTask) {
  const row = task.blockId
    ? container.querySelector<HTMLElement>(
        `[data-node-type="blockContainer"][data-id="${CSS.escape(task.blockId)}"] > .bn-block-content[data-content-type="checkListItem"]`,
      )
    : container.querySelectorAll<HTMLElement>(
        '.bn-block-content[data-content-type="checkListItem"]',
      )[task.index];
  if (!row) return;
  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  row.scrollIntoView({
    block: "center",
    behavior: reducedMotion ? "instant" : "smooth",
  });
  row
    .querySelector<HTMLInputElement>('input[type="checkbox"]')
    ?.focus({ preventScroll: true });
  if (!reducedMotion) {
    row.animate(
      [
        { backgroundColor: "var(--nd-tint)" },
        { backgroundColor: "var(--nd-tint)", offset: 0.55 },
        { backgroundColor: "transparent" },
      ],
      { duration: 1200, easing: "ease-out" },
    );
  }
}
