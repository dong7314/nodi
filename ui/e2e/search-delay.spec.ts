import { expect, test, type Page } from "@playwright/test";
import { withDatabase } from "./database-fixture";
import { documentEditor, mockWorkspace } from "./workspace-fixture";

async function pauseClock(page: Page) {
  await page.clock.install();
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 150);
}

test("a quick Enter opens only the latest matching note", async ({ page }) => {
  await mockWorkspace(page);
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toHaveText("PAGE ONE ORIGINAL");
  await page.getByRole("button", { name: /노트 검색/ }).click();
  const input = page.getByRole("textbox", { name: "검색어", exact: true });
  await input.fill("ONE");
  await expect(
    page.getByRole("heading", { name: "검색 결과 1건" }),
  ).toBeVisible();
  await input.fill("TWO");
  await input.press("Enter");
  await expect(documentEditor(page)).toHaveText("PAGE TWO ORIGINAL");
});

test("trash keeps the last list until the delay and cancels on clear", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  server.pages["page-2"].archived = true;
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toHaveText("PAGE ONE ORIGINAL");
  await page.getByRole("button", { name: /^휴지통/ }).click();
  const input = page.getByRole("textbox", { name: "휴지통에서 검색" });
  const rows = page.locator(".trash-row");
  await expect(rows).toHaveCount(1);
  await pauseClock(page);
  await input.fill("없음");
  await page.clock.runFor(249);
  await expect(rows).toHaveCount(1);
  await page.clock.runFor(1);
  await expect(rows).toHaveCount(0);
  await input.fill("페이지");
  await input.fill("");
  await expect(rows).toHaveCount(1);
  await page.clock.runFor(300);
  await expect(page.getByRole("status", { name: "휴지통 요약" })).toHaveText(
    "1",
  );
});

test("database search updates records and counts together, independently per view", async ({
  page,
}) => {
  const { database } = await withDatabase(page);
  database.state.views.push({ id: "second", name: "두 번째", type: "table" });
  await page.goto("/?page=page-1");
  const cell = page.getByRole("textbox", { name: "이름 값", exact: true });
  await expect(cell).toHaveValue("ORIGINAL CELL");
  await page
    .getByRole("button", { name: "데이터베이스 검색", exact: true })
    .click();
  const input = page.getByRole("textbox", { name: "데이터베이스 검색어" });
  await expect(input).toBeFocused();
  await pauseClock(page);
  await input.fill("없는 값");
  await page.clock.runFor(249);
  await expect(cell).toHaveCount(1);
  await page.clock.runFor(1);
  await expect(cell).toHaveCount(0);
  await expect(page.locator(".database-search-popover small")).toHaveText(
    "검색 결과 0개",
  );
  await page.clock.resume();
  await input.press("Escape");
  await page.getByRole("tab", { name: "두 번째" }).click();
  await expect(cell).toHaveValue("ORIGINAL CELL");
  await page.getByRole("tab", { name: "테이블", exact: true }).click();
  await expect(cell).toHaveCount(0);
  await page
    .getByRole("button", { name: "데이터베이스 검색", exact: true })
    .click();
  await expect(input).toHaveValue("없는 값");
  await input.fill("");
  await expect(cell).toHaveValue("ORIGINAL CELL");
});

test("code language search delays filtering and flushes before arrow navigation", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  server.pages["page-1"].blocks!.push({
    id: "code",
    type: "codeBlock",
    props: { language: "text" },
    content: "hello",
  });
  await page.goto("/?page=page-1");
  const trigger = page.getByRole("combobox", {
    name: "코드 언어",
    exact: true,
  });
  await trigger.click({ timeout: 6000 });
  const input = page.getByRole("searchbox", { name: "코드 언어 검색" });
  await expect(input).toBeFocused();
  const options = page.getByRole("option");
  await pauseClock(page);
  await input.fill("TypeScript");
  await page.clock.runFor(249);
  expect(await options.count()).toBeGreaterThan(1);
  await page.clock.runFor(1);
  await expect(options).toHaveCount(1);
  await expect(options).toContainText("TypeScript");
  await input.fill("Python");
  await input.press("ArrowDown");
  await expect(options).toContainText("Python");
  await expect(options).toBeFocused();
  await page.clock.resume();
  await page.keyboard.press("Enter");
  await expect(trigger).toHaveText("Python");
});
