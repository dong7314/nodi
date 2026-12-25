import { expect, test } from "@playwright/test";
import { withDatabase } from "./database-fixture";
import { documentEditor } from "./workspace-fixture";

test("dragging across the column gap leaves no editor drop cursor when the board grows", async ({
  page,
}) => {
  const { database, server } = await withDatabase(page);
  const { state } = database;
  state.properties.push({
    id: "status",
    type: "status",
    name: "상태",
    options: [
      { id: "doing", name: "진행 중", color: "blue" },
      { id: "done", name: "완료", color: "green" },
    ],
  });
  state.records = [
    { id: "move", values: { name: "대상 카드", status: "doing" } },
    { id: "other", values: { name: "회의", status: "done" } },
    { id: "another", values: { name: "검토", status: "done" } },
  ];
  state.views.push({ id: "board", type: "board", name: "보드" });
  state.activeViewId = "board";
  await page.goto("/?page=page-1");

  const board = page.locator(".database-board");
  const card = board.getByRole("button", { name: "대상 카드" });
  const doing = board.getByRole("region", { name: "진행 중" });
  const done = board.getByRole("region", { name: "완료" });
  const cursor = page.locator(
    ".prosemirror-dropcursor-block, .prosemirror-dropcursor-inline",
  );
  const start = (await card.boundingBox())!;
  const from = (await doing.boundingBox())!;
  const to = (await done.boundingBox())!;
  const gapX = (from.x + from.width + to.x) / 2;
  const y = to.y + to.height - 22;

  // A direct dragTo can skip the gutter where BlockNote sees a dragover.
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(start.x + start.width * 0.7, y, { steps: 8 });
  await page.mouse.move(gapX, y);
  await page.mouse.move(gapX + 1, y);
  await page.mouse.move(to.x + 40, y, { steps: 4 });
  await expect(done).toHaveAttribute("data-drop", "true");
  expect(await cursor.count()).toBe(0);
  await page.mouse.up();

  await expect(done).toContainText("대상 카드");
  expect((await done.boundingBox())!.height).toBeGreaterThan(to.height);
  expect(await cursor.count()).toBe(0);
  await expect(done).not.toHaveAttribute("data-drop");
  await expect.poll(() => database.state.records[0].values.status).toBe("done");

  // An external drag has no local dragstart, so stale source state would
  // suppress ordinary text insertion hints after a card has been remounted.
  await documentEditor(page)
    .getByText("PAGE ONE ORIGINAL")
    .last()
    .evaluate((node) => {
      const rect = node.getBoundingClientRect();
      const dataTransfer = new DataTransfer();
      dataTransfer.setData("text/plain", "새 문장");
      node.dispatchEvent(
        new DragEvent("dragover", {
          bubbles: true,
          cancelable: true,
          clientX: rect.x + 5,
          clientY: rect.y + 6,
          dataTransfer,
        }),
      );
    });
  await expect(cursor).toHaveCount(1);
  expect(server.failures).toEqual([]);
});
