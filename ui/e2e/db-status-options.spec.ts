import { test, expect, type Page } from "@playwright/test";
import { withDatabase } from "./database-fixture";

async function setup(page: Page, readOnly = false) {
  const fixture = await withDatabase(page);
  if (readOnly) fixture.server.pages["page-1"].permission = "view";
  const state = fixture.database.state;
  state.properties.push(
    {
      id: "status",
      name: "상태",
      type: "status",
      options: [
        { id: "doing", name: "진행 중", color: "blue" },
        { id: "done", name: "완료", color: "green" },
      ],
    },
    { id: "team", name: "분류", type: "select", options: [] },
  );
  state.records[0].values = { name: "초안", status: "doing" };
  state.records.push({ id: "b", values: { name: "검토", status: "진행 중" } });
  state.trash.push({ id: "c", values: { name: "보류", status: "진행 중" } });
  state.views.push({
    type: "board",
    id: "board",
    name: "보드",
    groupPropertyId: "status",
  });
  await page.goto("/?page=page-1");
  const status = page.getByRole("combobox", { name: "상태 선택" });
  const menu = page.locator(".db-choice-menu[data-state=open]");
  await expect(status.first()).toHaveText("진행 중");
  return { ...fixture, status, menu };
}

test("a new table status is selected once and stays in its column across edits, views and reload", async ({
  page,
}) => {
  const { status, menu, database, server } = await setup(page);
  const trigger = status.first();
  await trigger.click();
  const input = menu.getByRole("textbox", { name: "상태 검색 또는 추가" });
  await expect(input).toBeFocused();
  await input.fill("  검토 대기  ");
  await input.dispatchEvent("keydown", {
    key: "Enter",
    isComposing: true,
    bubbles: true,
  });
  await expect(menu).toBeVisible();
  await expect(
    menu.getByRole("button", { name: "검토 대기 추가" }),
  ).toBeVisible();
  await input.press("Enter");
  await expect(trigger).toHaveText("검토 대기");
  await trigger.click();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("");
  await expect.poll(() => database.state.properties[1].options).toHaveLength(3);
  const id = database.state.properties[1].options[2].id;
  expect(database.state.records[0].values.status).toBe(id);
  await menu.getByRole("button", { name: "검토 대기 수정" }).click();
  const name = menu.getByRole("textbox", { name: "상태 이름" });
  await name.fill(" 완료 ");
  await expect(menu.getByRole("button", { name: "저장" })).toBeDisabled();
  await name.fill("승인 요청");
  await menu.getByRole("button", { name: "주황" }).click();
  await menu.getByRole("button", { name: "저장" }).click();
  await expect(trigger.locator("[data-tone=orange]")).toHaveText("승인 요청");
  await input.press("Escape");
  await expect(trigger).toBeFocused();
  await page.getByRole("tab", { name: "보드" }).click();
  await expect(
    page.locator('.database-board-column[aria-label="승인 요청"]'),
  ).toContainText("초안");
  await page.getByRole("tab", { name: "테이블" }).click();
  await expect
    .poll(() => database.state.properties[1].options[2])
    .toEqual({ id, name: "승인 요청", color: "orange" });
  await expect.poll(() => database.state.activeViewId).toBe("table");
  await page.reload();
  await expect(trigger).toHaveText("승인 요청");
  await expect(status.nth(1)).toHaveText("진행 중");
  await trigger.click();
  await menu.getByRole("option", { name: "승인 요청", selected: true }).click();
  await expect(trigger).toHaveText("선택");
  expect(server.failures).toEqual([]);
});

test("legacy status labels follow a rename and removal clears matching records, trash and filters", async ({
  page,
}) => {
  const { status, menu, database } = await setup(page);
  await page.getByRole("button", { name: "필터", exact: true }).click();
  await page.locator(".db-rule-properties").getByText("상태").click();
  await page.getByRole("combobox", { name: "필터 값" }).click();
  await page.getByRole("option", { name: "진행 중" }).click();
  await expect(page.getByRole("combobox", { name: "필터 값" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "필터", exact: true }),
  ).toBeFocused();
  await expect(page.locator(".db-conditions")).toContainText("진행 중");
  await status.nth(1).click();
  await menu.getByRole("button", { name: "진행 중 수정" }).click();
  await menu.getByRole("textbox", { name: "상태 이름" }).fill("수정 중");
  await menu.getByRole("button", { name: "저장" }).click();
  await expect(status).toHaveText(["수정 중", "수정 중"]);
  await expect(page.locator(".db-conditions")).toContainText("수정 중");
  await menu.getByRole("button", { name: "수정 중 수정" }).click();
  await menu.getByRole("button", { name: "삭제" }).click();
  await expect(menu).toContainText("모든 보기");
  await menu.getByRole("button", { name: "삭제" }).click();
  await expect(status).toHaveText(["선택", "선택"]);
  await expect(page.locator(".db-conditions")).toHaveCount(0);
  await expect.poll(() => database.state.trash[0].values.status).toBe("");
  expect(database.state.properties[1].options.map((o) => o.id)).toEqual([
    "done",
  ]);
});

test("empty select columns support a first option, keyboard selection and duplicate prevention on a narrow screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 820 });
  const { database, menu } = await setup(page);
  const triggers = page.getByRole("combobox", { name: "분류 선택" });
  await triggers.first().press("ArrowDown");
  const input = menu.getByRole("textbox", { name: "옵션 검색 또는 추가" });
  await expect(input).toBeFocused();
  await input.fill("Design");
  await menu.getByRole("button", { name: "Design 추가" }).click();
  await expect(triggers.first()).toHaveText("Design");
  await triggers.nth(1).click();
  await input.fill(" design ");
  await input.press("ArrowDown");
  await expect(menu.getByRole("option", { name: "Design" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(triggers.nth(1)).toHaveText("Design");
  await expect.poll(() => database.state.records[1].values.team).toBeTruthy();
  expect(database.state.properties[2].options).toHaveLength(1);
});

test("switching cells while searching resets the query and keeps focus in the new menu", async ({
  page,
}) => {
  const { status, menu, writes } = await setup(page);
  const input = menu.getByRole("textbox", { name: "상태 검색 또는 추가" });
  await status.nth(1).click();
  await input.fill("미정");
  await status.first().click();
  await expect(
    page.locator('.db-choice-menu[data-state="closed"]'),
  ).toHaveCount(0);
  await expect(input).toHaveValue("");
  await expect(input).toBeFocused();
  await status.first().click();
  await expect(page.locator(".db-choice-menu")).toHaveCount(0);
  expect(writes).toEqual([]);
});

test("read-only tables do not offer status or option mutations", async ({
  page,
}) => {
  const { status, menu, writes } = await setup(page, true);
  await expect(status.first()).toBeDisabled();
  await expect(
    page.getByRole("combobox", { name: "분류 선택" }).first(),
  ).toBeDisabled();
  await expect(menu).toHaveCount(0);
  expect(writes).toEqual([]);
});
