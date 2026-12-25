import { test, expect, type Page } from "@playwright/test";
import { withDatabase } from "./database-fixture";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const tab = (page: Page, name: string) =>
  page.getByRole("tab", { name, exact: true });
const dialog = (page: Page) => page.locator(".db-record-dialog");
async function setup(page: Page, readOnly = false, collaborative = false) {
  const fixture = await withDatabase(page);
  if (collaborative) fixture.server.pages["page-1"].permission = "edit";
  if (readOnly) fixture.server.pages["page-1"].permission = "view";
  const { state } = fixture.database;
  state.properties.push(
    {
      id: "status",
      type: "status",
      name: "상태",
      options: [
        { id: "doing", name: "진행 중", color: "blue" },
        { id: "done", name: "완료", color: "green" },
      ],
    },
    { id: "date", type: "date", name: "일정", options: [] },
    { id: "person", type: "text", name: "담당자", options: [] },
  );
  state.records[0].values = {
    name: "메뉴 정리",
    status: "doing",
    person: "김민지",
  };
  state.records.push({
    id: "record-2",
    values: { name: "표 검토", status: "done", person: "이서연" },
  });
  state.views.push(
    { id: "board", type: "board", name: "보드" },
    { id: "calendar", type: "calendar", name: "캘린더" },
    { id: "timeline", type: "timeline", name: "타임라인" },
  );
  await page.goto("/?page=page-1");
  await expect(tab(page, "보드")).toBeVisible();
  return fixture;
}

test("a new sheet has four useful starting points, and views share fields and records", async ({
  page,
}) => {
  const { database, server } = await withDatabase(page);
  Object.assign(database.state, {
    properties: [],
    records: [],
    views: [],
    activeViewId: null,
  });
  await page.goto("/?page=page-1");
  await expect(page.locator(".db-start button")).toHaveCount(4);
  await button(page, "보드").click();
  await button(page, "진행 중에 항목 추가").click();
  await expect(dialog(page).getByRole("combobox")).toHaveText("진행 중");
  await dialog(page).getByRole("textbox", { name: "이름 값" }).fill("검수");
  await dialog(page).getByRole("button", { name: "추가", exact: true }).click();
  await expect(
    page.locator(".database-board-column[aria-label='진행 중']"),
  ).toContainText("검수");
  await button(page, "새 탭 추가").click();
  await page.getByRole("menuitem", { name: "테이블", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "이름 값" })).toHaveValue(
    "검수",
  );
  await expect.poll(() => database.state.views.length).toBe(2);
  expect(database.state.properties.map((p) => p.type)).toEqual([
    "text",
    "status",
    "date",
  ]);
  expect(database.state.records).toHaveLength(1);
  expect(server.failures).toEqual([]);
});

test("board move and record dialog edits persist through a view switch and reload", async ({
  page,
}) => {
  const { database, server } = await setup(page);
  await tab(page, "보드").click();
  const done = page.locator(".database-board-column[aria-label='완료']");
  await page
    .locator(".database-board-card")
    .filter({ hasText: "메뉴 정리" })
    .dragTo(done);
  await expect(done).toContainText("메뉴 정리");
  await done
    .locator(".database-board-card")
    .filter({ hasText: "메뉴 정리" })
    .click();
  await dialog(page)
    .getByRole("textbox", { name: "이름 값" })
    .fill("메뉴 검토");
  await dialog(page).getByRole("button", { name: "저장" }).click();
  await tab(page, "테이블").click();
  await expect
    .poll(() => database.state.records[0].values)
    .toMatchObject({ name: "메뉴 검토", status: "done", person: "김민지" });
  await expect.poll(() => database.state.activeViewId).toBe("table");
  await page.reload();
  await expect(
    page.getByRole("textbox", { name: "이름 값" }).first(),
  ).toHaveValue("메뉴 검토");
  await expect(
    page.getByRole("combobox", { name: "상태 선택" }).first(),
  ).toHaveText("완료");
  expect(server.failures).toEqual([]);
});

test("cancel leaves no empty record and nested selectors change only the draft", async ({
  page,
}) => {
  const { writes, server } = await setup(page);
  await page.locator(".database-add").click();
  await dialog(page)
    .getByRole("textbox", { name: "이름 값" })
    .fill("저장 안 함");
  await dialog(page).getByRole("combobox").click();
  await page.getByRole("option", { name: "완료" }).click();
  await dialog(page).getByRole("button", { name: "일정 날짜" }).click();
  await page
    .locator(".shadcn-date-content")
    .getByRole("button", { name: "오늘", exact: true })
    .click();
  await page
    .locator(".shadcn-date-content")
    .getByRole("button", { name: "적용" })
    .click();
  await expect(
    dialog(page).getByRole("button", { name: "일정 날짜" }),
  ).not.toHaveText("날짜 선택");
  await dialog(page).getByRole("button", { name: "취소" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.locator(".database-table tbody tr")).toHaveCount(2);
  expect(writes).toHaveLength(0);
  expect(server.failures).toEqual([]);
});

test("active rules are discoverable and can be cleared from the table", async ({
  page,
}) => {
  const { server } = await setup(page);
  await button(page, "필터").click();
  await page.locator(".db-rule-properties").getByText("상태").click();
  await expect(page.locator(".db-conditions")).toHaveCount(0);
  await expect(page.locator(".db-count")).toHaveText("2");
  await page.getByRole("combobox", { name: "필터 값" }).click();
  await page.getByRole("option", { name: "진행 중" }).click();
  await expect(page.locator(".database-table tbody tr")).toHaveCount(1);
  await expect(page.locator(".db-conditions")).toContainText("진행 중");
  // The nested select owns Escape until it hands focus back to the filter.
  await expect(page.getByRole("combobox", { name: "필터 값" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(button(page, "필터")).toBeFocused();
  const filter = button(page, "필터 수정, 상태 · 진행 중");
  await filter.click();
  await expect(page.getByRole("combobox", { name: "필터 값" })).toContainText(
    "진행 중",
  );
  await page.keyboard.press("Escape");
  await expect(filter).toBeFocused();
  await button(page, "정렬").click();
  await page.locator(".db-rule-properties").getByText("담당자").click();
  await page.keyboard.press("Escape");
  await expect(button(page, "정렬")).toBeFocused();
  const sort = button(page, "정렬 수정, 담당자 · 오름차순");
  await sort.click();
  await expect(page.getByRole("combobox", { name: "정렬 속성" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(sort).toBeFocused();
  await button(page, "필터 해제").click();
  await expect(page.locator(".database-table tbody tr")).toHaveCount(2);
  await button(page, "정렬 해제").click();
  await expect(page.locator(".db-conditions")).toHaveCount(0);
  expect(server.failures).toEqual([]);
});

test("keyboard sorting keeps focus in the panel and visibility can be restored together", async ({
  page,
}) => {
  const { server } = await setup(page);
  const sort = button(page, "정렬");
  const properties = page.locator(".db-rule-properties");
  await sort.press("Enter");
  await expect(properties.getByRole("button", { name: "이름" })).toBeFocused();
  await page.keyboard.press("End");
  await expect(
    properties.getByRole("button", { name: "담당자" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("combobox", { name: "정렬 속성" })).toBeFocused();
  await button(page, "내림차순").click();
  await expect(button(page, "내림차순")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(
    page.getByRole("textbox", { name: "담당자 값" }).first(),
  ).toHaveValue("이서연");
  await button(page, "정렬 제거").click();
  await expect(properties.getByRole("button", { name: "이름" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(sort).toBeFocused();
  await button(page, "보기 설정").click();
  const menu = page.locator(".database-property-visibility");
  for (const name of ["담당자", "일정"]) {
    await menu.getByRole("button", { name }).click();
    await expect(button(page, name + " 속성 설정")).toHaveCount(0);
  }
  await menu.getByRole("button", { name: "모두 표시" }).click();
  await expect(button(page, "담당자 속성 설정")).toBeVisible();
  await expect(button(page, "일정 속성 설정")).toBeVisible();
  expect(server.failures).toEqual([]);
});

test("board grouping and date navigation keep their left anchor on view changes", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-29T12:00:00Z"));
  const { server } = await setup(page);
  for (const width of [1440, 375, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await tab(page, "보드").click();
    const group = (await page
      .locator(".database-board-controls")
      .boundingBox())!;
    const positions = [];
    for (const name of ["캘린더", "타임라인"]) {
      await tab(page, name).click();
      const nav = (await page.locator(".db-date-navigation").boundingBox())!;
      expect(Math.abs(nav.x - group.x)).toBeLessThan(1);
      const today = button(page, "오늘");
      const { x, y } = (await today.boundingBox())!;
      positions.push({ x, y });
      await button(page, name === "캘린더" ? "다음 달" : "다음 기간").click();
      await expect(today).toBeVisible();
      const after = (await today.boundingBox())!;
      expect(Math.abs(after.x - x)).toBeLessThan(1);
    }
    expect(positions[0]).toEqual(positions[1]);
  }
  expect(server.failures).toEqual([]);
});

test("search can be edited from its chip and Escape returns to the opener", async ({
  page,
}) => {
  await setup(page);
  const search = button(page, "데이터베이스 검색");
  const query = page.getByRole("textbox", { name: "데이터베이스 검색어" });
  await search.click();
  await expect(query).toBeFocused();
  await query.fill("메뉴");
  const chip = button(page, "검색 수정, 메뉴");
  await expect(chip).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(search).toBeFocused();
  await chip.click();
  await expect(query).toBeFocused();
  await expect(query).toHaveValue("메뉴");
  await query.clear();
  await expect(chip).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(search).toBeFocused();
  await button(page, "보기 설정").click();
  await expect(
    page.locator(".database-settings-popover input").first(),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(button(page, "보기 설정")).toBeFocused();
});

test("read-only visitors navigate tabs and inspect cards without writing", async ({
  page,
}) => {
  const { server, writes } = await setup(page, true);
  await expect(button(page, "메뉴 정리 더 보기")).toHaveCount(0);
  await button(page, "메뉴 정리 열기").click();
  await expect(
    dialog(page).getByRole("textbox", { name: "이름 값" }),
  ).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  await tab(page, "테이블").focus();
  await page.keyboard.press("ArrowRight");
  await expect(tab(page, "보드")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".database-board-add")).toHaveCount(0);
  await page.locator(".database-board-card").first().click();
  await expect(
    dialog(page).getByRole("textbox", { name: "이름 값" }),
  ).toBeDisabled();
  await expect(dialog(page).getByRole("button", { name: "저장" })).toHaveCount(
    0,
  );
  await page.keyboard.press("Escape");
  await tab(page, "캘린더").click();
  await expect(page.locator(".database-calendar")).toBeVisible();
  await tab(page, "타임라인").click();
  await expect(page.locator(".timeline-view")).toBeVisible();
  expect(writes).toHaveLength(0);
  expect(server.failures).toEqual([]);
});

test("the table keeps both dates visible across years and reveals clipped text on hover", async ({
  page,
}) => {
  const { database } = await withDatabase(page);
  const longName = "회의 정리와 일정 확인 후 전달할 업무 목록 ".repeat(3);
  database.state.properties.push({
    id: "due",
    name: "날짜",
    type: "date",
    options: [],
  });
  database.state.records[0].values = {
    name: longName,
    due: "2026-12-30..2027-01-15",
  };
  database.state.views[0].columnWidths = { name: 160 };
  await page.goto("/?page=page-1");
  const date = page.locator(".database-table .shadcn-date-trigger span");
  await expect(date).toHaveText("2026.12.30 – 2027.1.15");
  expect(
    await date.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
  await page.getByRole("textbox", { name: "이름 값" }).hover();
  await expect(page.getByRole("tooltip")).toHaveText(longName);
});

test("narrow sheets scroll horizontally and keep the row actions reachable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { server } = await setup(page);
  const scroller = page.locator(".database-table-wrap");
  const open = button(page, "메뉴 정리 더 보기");
  await expect(open).toBeVisible();
  const left = (await open.boundingBox())!.x;
  const bounds = (await scroller.boundingBox())!;
  expect(left).toBeLessThan(bounds.x + bounds.width);
  await scroller.evaluate((node) => (node.scrollLeft = 160));
  await expect
    .poll(() => scroller.evaluate((node) => node.scrollLeft))
    .toBeGreaterThan(0);
  expect(Math.abs((await open.boundingBox())!.x - left)).toBeLessThan(2);
  await open.click();
  const menu = page.locator(".record-actions-menu");
  await expect(menu).toBeVisible();
  await expect
    .poll(async () => {
      const trigger = (await open.boundingBox())!;
      const panel = (await menu.boundingBox())!;
      return Math.abs(panel.y - trigger.y - trigger.height - 5);
    })
    .toBeLessThan(1);
  await button(page, "항목 열기").click();
  await expect(
    dialog(page).getByRole("textbox", { name: "담당자 값" }),
  ).toHaveValue("김민지");
  await page.keyboard.press("Escape");
  const tabWidths = () =>
    page
      .locator(".db-tabs [role=tab]")
      .evaluateAll((tabs) => tabs.map((tab) => tab.clientWidth));
  const initialWidths = await tabWidths();
  for (const name of ["보드", "캘린더", "타임라인", "테이블"]) {
    await tab(page, name).click();
    await expect(tab(page, name)).toHaveAttribute("aria-selected", "true");
    expect(await tabWidths()).toEqual(initialWidths);
    expect(
      await page
        .locator(".database-block")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
  }
  expect(server.failures).toEqual([]);
});

test("long property names and status options stay inside narrow popovers", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.setViewportSize({ width: 375, height: 812 });
  const { database } = await withDatabase(page);
  const name = "릴리스 전 최종 승인 여부".repeat(8);
  database.state.properties.push({
    id: "status",
    name,
    type: "status",
    options: [
      { id: "doing", name: "테스트 진행 중".repeat(12), color: "blue" },
    ],
  });
  await page.goto("/?page=page-1");
  const checkMenu = async (selector: string) => {
    const menu = page.locator(selector);
    await expect(menu).toBeVisible();
    expect(
      await menu.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
  };
  const heading = button(page, name + " 속성 설정");
  await heading.focus();
  await heading.press("Enter");
  await checkMenu(".database-property-popover");
  await expect(heading).toBeFocused();
  await button(page, "보기 설정").click();
  await checkMenu(".database-settings-popover");
  await button(page, "필터").click();
  await page.locator(".db-rule-properties").getByText(name).click();
  await checkMenu(".database-rule-popover");
  expect(pageErrors).toEqual([]);
});

test("changing the filtered cell keeps focus until the user finishes typing", async ({
  page,
}) => {
  const { database } = await setup(page);
  await button(page, "데이터베이스 검색").click();
  await page.getByRole("textbox", { name: "데이터베이스 검색어" }).fill("메뉴");
  await expect(page.locator(".database-table tbody tr")).toHaveCount(1);
  await page.keyboard.press("Escape");
  const input = page.getByRole("textbox", { name: "이름 값", exact: true });
  await input.fill("나");
  await input.pressSequentially("123");
  await expect(input).toHaveValue("나123");
  await input.press("Enter");
  await expect(page.locator(".database-table tbody tr")).toHaveCount(0);
  await expect.poll(() => database.state.records[0].values.name).toBe("나123");
});

test("editing a record asks about concurrent changes and preserves unrelated fields", async ({
  page,
}) => {
  const { database, server } = await setup(page, false, true);
  await expect.poll(() => server.sockets.has("page-1")).toBe(true);
  await button(page, "메뉴 정리 더 보기").click();
  await button(page, "항목 열기").click();
  await dialog(page).getByRole("textbox", { name: "이름 값" }).fill("내 문구");
  database.state.records[0].values = {
    name: "다른 문구",
    person: "이지훈",
    status: "done",
  };
  database.revision++;
  server.send("page-1", {
    type: "database.updated",
    actorId: "other-user",
    database: database as never,
  });
  await expect(dialog(page).getByRole("alert")).toContainText("다른 문구");
  await expect(
    dialog(page).getByRole("button", { name: "저장" }),
  ).toBeDisabled();
  await button(page, "내 입력 유지").click();
  await dialog(page).getByRole("button", { name: "저장" }).click();
  await expect
    .poll(() => database.state.records[0].values)
    .toEqual({ name: "내 문구", person: "이지훈", status: "done" });
  expect(server.failures).toEqual([]);
});

test("closing a record with Escape returns keyboard focus to its opener", async ({
  page,
}) => {
  await setup(page);
  const opener = button(page, "메뉴 정리 더 보기");
  await opener.focus();
  await page.keyboard.press("Enter");
  await expect(button(page, "항목 열기")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    dialog(page).getByRole("textbox", { name: "이름 값" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();
});

test("removing a field from all views requires confirmation", async ({
  page,
}) => {
  const { database, writes } = await setup(page);
  const field = button(page, "담당자 속성 설정");
  const confirm = page.getByRole("dialog", { name: "데이터베이스 속성 삭제" });
  await field.click();
  await button(page, "속성 삭제").click();
  await expect(confirm).toContainText("담당자");
  await confirm.getByRole("button", { name: "취소" }).click();
  await expect(confirm).toHaveCount(0);
  await expect(field).toBeVisible();
  expect(writes).toHaveLength(0);
  await field.click();
  await button(page, "속성 삭제").click();
  await confirm.getByRole("button", { name: "삭제", exact: true }).click();
  await expect(field).toHaveCount(0);
  await expect
    .poll(() => database.state.properties.some((p) => p.id === "person"))
    .toBe(false);
  expect(database.state.records[0].values).toEqual({
    name: "메뉴 정리",
    status: "doing",
  });
});
