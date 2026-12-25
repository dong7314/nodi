import { expect, test, type Page } from "@playwright/test";
import { withDatabase } from "./database-fixture";
import { documentEditor, mockWorkspace } from "./workspace-fixture";

async function selectBlocks(page: Page) {
  const server = await mockWorkspace(page);
  const doc = server.pages["page-1"];
  doc.permission = "edit";
  doc.settings.cover = "none";
  doc.blocks = Array.from({ length: 7 }, (_, i) => ({
    id: "item-" + i,
    type: "bulletListItem" as const,
    content: "항목 " + (i + 1),
  }));
  await page.goto("/?page=page-1");
  const editor = documentEditor(page);
  await expect(editor).toContainText("항목 7");
  await expect.poll(() => server.sockets.has(doc.id)).toBe(true);
  await editor.getByText("항목 1").click({ button: "right" });
  for (let i = 0; i < 5; i++) await page.keyboard.press("Shift+ArrowDown");
  const selection = page.getByRole("toolbar", { name: "6개 블록 선택됨" });
  const trigger = selection.getByRole("button", { name: "선택한 블록 삭제" });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "블록 삭제" });
  await expect(dialog).toBeVisible();
  return { server, editor, selection, trigger, dialog };
}

test("block confirmation keeps the selection on cancel and deletes only on explicit confirmation", async ({
  page,
}) => {
  const { server, editor, selection, trigger, dialog } =
    await selectBlocks(page);
  const heading = dialog.getByRole("heading", {
    name: "블록 6개를 삭제할까요?",
  });
  const close = dialog.getByRole("button", { name: "블록 삭제 닫기" });
  const cancel = dialog.getByRole("button", { name: "취소" });
  const confirm = dialog.getByRole("button", { name: "삭제", exact: true });
  await expect(cancel).toBeFocused();
  await expect(dialog).toHaveAccessibleDescription(
    /되돌릴 수 있어요.*실행 취소/,
  );
  const shortcuts = dialog.locator(".confirm-shortcuts kbd:visible");
  const undo = process.platform === "darwin" ? "⌘ Z" : "Ctrl+Z";
  await expect(shortcuts).toHaveText([undo]);
  const headingGap = await dialog.evaluate((el) => {
    const title = el.querySelector("h2")!.getBoundingClientRect();
    return el.querySelector("p")!.getBoundingClientRect().top - title.bottom;
  });
  expect(Math.abs(headingGap - 12)).toBeLessThan(1);
  const [messageBottom, shortcutTop] = await dialog
    .locator("p > span:first-child, .confirm-shortcuts kbd")
    .evaluateAll(([message, shortcut]) => [
      message.getBoundingClientRect().bottom,
      shortcut.getBoundingClientRect().top,
    ]);
  expect(shortcutTop).toBeGreaterThanOrEqual(messageBottom);
  for (const button of [cancel, confirm]) {
    const [width, height] = await button.evaluate((el) => {
      const { offsetWidth, offsetHeight } = el as HTMLButtonElement;
      return [offsetWidth, offsetHeight];
    });
    expect(width).toBeLessThanOrEqual(56);
    expect(height).toBe(32);
  }
  const [title, control] = await Promise.all([
    heading.boundingBox(),
    close.boundingBox(),
  ]);
  expect(
    Math.abs(title!.y + title!.height / 2 - control!.y - control!.height / 2),
  ).toBeLessThan(1);
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(selection).toBeVisible();
  await expect(editor).toContainText("항목 1");

  await trigger.click();
  await expect(cancel).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(confirm).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await trigger.click();
  await confirm.click();
  await expect(dialog).toHaveCount(0);
  await expect(editor).toHaveText("항목 7");
  await expect(page.locator(".toast")).toContainText(`실행 취소 ${undo}`);
  await expect(editor).toBeFocused();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(editor).toContainText("항목 1");
  await expect(editor).toContainText("항목 6");
  expect(server.failures).toEqual([]);
});

test("an unidentified platform gets both Mac and Windows undo hints", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperties(navigator, {
      platform: { value: "" },
      userAgentData: { value: undefined },
      userAgent: { value: "Mozilla/5.0" },
    });
  });
  const { dialog } = await selectBlocks(page);
  await expect(dialog).toHaveAccessibleDescription(/Mac.*Windows/);
  await expect(dialog.locator(".confirm-shortcuts kbd")).toHaveText([
    "⌘ Z",
    "Ctrl+Z",
  ]);
  await expect(page.locator(".search-trigger kbd")).toHaveText("⌘ K / Ctrl+K");
});

test("a collaborator changing the selection cancels the pending delete", async ({
  page,
}) => {
  const { server, editor, dialog } = await selectBlocks(page);
  const doc = server.pages["page-1"];
  server.pages[doc.id] = {
    ...doc,
    revision: doc.revision + 1,
    blocks: doc.blocks!.slice(1),
  };
  server.send(doc.id, {
    type: "page.updated",
    page: server.pages[doc.id],
    actorId: "other-user",
    structural: true,
    deletedBlockIds: ["item-0"],
  });
  await expect(editor).not.toContainText("항목 1");
  await expect(dialog).toHaveCount(0);
  await expect(editor).toContainText("항목 2");
  expect(server.failures).toEqual([]);
});

test("a database confirmation keeps keyboard and clipboard events out of the editor", async ({
  page,
}) => {
  const { server, writes } = await withDatabase(page);
  await page.goto("/?page=page-1");
  const editor = documentEditor(page);
  const trigger = page.getByRole("button", {
    name: "데이터베이스 삭제",
    exact: true,
  });
  await expect(trigger).toBeEnabled();
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "데이터베이스 삭제" });
  const cancel = dialog.getByRole("button", { name: "취소" });
  await expect(cancel).toBeFocused();
  await cancel.evaluate((button) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData(
      "application/x-nodi-blocks+json",
      JSON.stringify({
        version: 1,
        blocks: [{ type: "paragraph", content: "UNWANTED PASTE" }],
      }),
    );
    button.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  await expect(editor).not.toContainText("UNWANTED PASTE");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeEnabled();
  expect(writes).toHaveLength(0);
  expect(server.failures).toEqual([]);
});

test("Escape closes only the top confirmation and restores the settings controls", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  await page.goto("/?page=page-1");
  await page.getByRole("button", { name: "프로필 설정 열기" }).click();
  const settings = page.getByRole("dialog", { name: "설정", exact: true });
  const logout = settings.getByRole("button", {
    name: "로그아웃",
    exact: true,
  });
  await logout.focus();
  await logout.press("Enter");
  const dialog = page.getByRole("dialog", { name: "로그아웃" });
  await expect(dialog.getByRole("button", { name: "취소" })).toBeFocused();
  await page.keyboard.press("ControlOrMeta+k");
  await expect(page.locator(".workspace-search-dialog")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(logout).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(settings).toHaveCount(0);
  expect(server.failures).toEqual([]);
});

test("page confirmation handles long names and warns about child pages", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  server.pages["page-1"].title = "기록".repeat(80);
  server.pages["page-2"].parentId = "page-1";
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?page=page-1");
  await page
    .locator('[data-sidebar-page-id="page-1"]')
    .first()
    .click({ button: "right" });
  await page
    .getByRole("menuitem", { name: "페이지 삭제", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "페이지 삭제" });
  await expect(dialog).toContainText("하위 페이지");
  await page.setViewportSize({ width: 320, height: 360 });
  await expect(
    dialog.getByRole("button", { name: "휴지통으로 이동" }),
  ).toBeVisible();
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await page.mouse.click(6, 8);
  await expect(dialog).toHaveCount(0);
  expect(server.pages["page-1"].archived).toBe(false);
  expect(server.failures).toEqual([]);
});
