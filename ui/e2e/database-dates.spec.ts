import { expect, test, type Locator, type Page } from "@playwright/test";
import { withDatabase } from "./database-fixture";

test.use({
  timezoneId: "America/New_York",
  viewport: { width: 1440, height: 1150 },
});

async function dateView(page: Page, type: "timeline" | "calendar") {
  // The following week crosses the daylight saving boundary.
  await page.clock.setFixedTime(new Date("2026-03-04T15:00:00Z"));
  const fixture = await withDatabase(page);
  const state = fixture.database.state;
  state.views.push({ id: type, type, name: type, datePropertyId: "due" });
  state.activeViewId = type;
  state.properties.push(
    { id: "start", name: "시작", type: "date", options: [] },
    { id: "due", name: "일정", type: "date", options: [] },
  );
  state.records = [
    {
      id: "a",
      values: {
        name: "회의",
        due: "2026-03-02..2026-03-04",
        start: "2026-02-20",
      },
    },
    { id: "b", values: { name: "설문", due: "2026-03-02" } },
    { id: "c", values: { name: "인터뷰", due: "2026-03-02" } },
    { id: "d", values: { name: "미정" } },
    { id: "e", values: { name: "다음 분기", due: "2026-06-09" } },
  ];
  await page.goto("/?page=page-1");
  return fixture;
}

async function offsetDrag(page: Page, origin: Locator, dx: number, dy: number) {
  await expect(origin).toBeVisible();
  const box = (await origin.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 8 });
  await page.mouse.up();
}

test("calendar and timeline navigation hover fills each segment up to the divider", async ({
  page,
}) => {
  for (const type of ["calendar", "timeline"] as const) {
    await dateView(page, type);
    const buttons = page
      .getByRole("group", { name: "날짜 이동" })
      .getByRole("button");
    await expect(buttons).toHaveCount(3);
    for (const [index, corners] of [
      "6px 0px 0px 6px",
      "0px",
      "0px 6px 6px 0px",
    ].entries()) {
      const button = buttons.nth(index);
      await button.hover();
      await expect(button).toHaveCSS("border-radius", corners);
      await expect(button).not.toHaveCSS(
        "background-color",
        "rgba(0, 0, 0, 0)",
      );
    }
  }
});

test("timeline titles slide with their dates and bars without moving the scroll anchor", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await dateView(page, "timeline");
  const frame = page.locator(".timeline-frame");
  const toggle = page.locator(".db-toggle-titles");
  const title = page.getByRole("button", { name: "회의 열기" });
  await expect(title).toBeVisible();
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const scroll = page.locator(".timeline-scroll");
    if (width === 390)
      await scroll.evaluate((el) => {
        el.scrollLeft = 43;
      });
    const left = await scroll.evaluate((el) => el.scrollLeft);
    const expanded = (await title.boundingBox())!.width;
    for (const open of [false, true]) {
      // Freeze the actual transition between endpoints, independent of frame rate.
      const sample = await frame.evaluate(async (el) => {
        el.closest(".timeline-view")!
          .querySelector<HTMLButtonElement>(".db-toggle-titles")!
          .click();
        await new Promise(requestAnimationFrame);
        const [motion] = el.getAnimations();
        motion.pause();
        motion.currentTime = Number(motion.effect!.getTiming().duration) / 3;
        const rect = (selector: string) =>
          el.querySelector(selector)!.getBoundingClientRect();
        const values = {
          title: rect(".timeline-header .timeline-row-label").width,
          row: rect(".timeline-row .timeline-row-label").width,
          grid: rect(".db-timeline-grid").left,
          ruler: rect(".timeline-ruler").left,
          track: rect(".timeline-track").left,
          day: rect(".timeline-ruler > div:nth-child(2)").left,
          bar: rect(".timeline-bar").left,
        };
        motion.finish();
        return values;
      });
      expect(sample.title).toBeGreaterThan(0);
      expect(sample.title).toBeLessThan(expanded);
      expect(sample.row).toEqual(sample.title);
      expect(sample.grid).toEqual(sample.ruler);
      expect(sample.track).toEqual(sample.ruler);
      expect(Math.abs(sample.day - sample.bar)).toBeLessThan(1);
      await expect(toggle).toHaveAttribute("aria-pressed", String(open));
      await expect(title).toHaveCount(open ? 1 : 0);
      expect(await scroll.evaluate((el) => el.scrollLeft)).toBe(left);
    }
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await toggle.click();
  await expect(frame.locator(".timeline-header .timeline-row-label")).toHaveCSS(
    "width",
    "0px",
  );
  expect(await frame.evaluate((el) => el.getAnimations().length)).toBe(0);
});

test("calendar exposes overflow and undated records, then creates on the selected date field", async ({
  page,
}) => {
  const { database, server } = await dateView(page, "calendar");
  const menu = page.locator(".db-calendar-popover");
  const dialog = page.locator(".db-record-dialog");
  const day = page.getByRole("button", { name: "2026-03-02 일정 3개" });
  await expect(day).toContainText("+1개");
  await expect(page.locator(".database-calendar-event").first()).toHaveCSS(
    "border-left-width",
    "0px",
  );
  await day.click();
  await menu.getByRole("button", { name: "인터뷰" }).click();
  await expect(dialog.getByLabel("이름 값")).toHaveValue("인터뷰");
  await dialog.getByRole("button", { name: "취소" }).click();
  await page.getByRole("button", { name: "날짜 없음 1" }).click();
  await expect(menu.getByRole("button", { name: "미정" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "다음 달", exact: true }).click();
  await page.getByRole("button", { name: "2026-04-06 새 일정" }).click();
  await expect(dialog.getByRole("button", { name: "일정 날짜" })).toContainText(
    "2026. 04. 06.",
  );
  await dialog.getByLabel("이름 값").fill("보고서");
  await dialog.getByRole("button", { name: "추가", exact: true }).click();
  await expect
    .poll(
      () =>
        database.state.records.find((r) => r.values.name === "보고서")?.values
          .due,
    )
    .toBe("2026-04-06");
  expect(server.failures).toEqual([]);
});

test("calendar drops preserve the whole range across DST and ignore drops outside the grid", async ({
  page,
}) => {
  const { database, server } = await dateView(page, "calendar");
  const event = page
    .locator(".database-calendar-event")
    .filter({ hasText: "회의" });
  const week = page.locator(".db-month-week").first();
  await expect(week).toBeVisible();
  const dy = (await week.boundingBox())!.height;
  await offsetDrag(page, event, 0, dy);
  await expect
    .poll(() => database.state.records[0].values.due)
    .toBe("2026-03-09..2026-03-11");
  await offsetDrag(page, event, 0, -2 * dy);
  await expect(event).toHaveAccessibleName(/회의 · 3월 9일 – 11일/);
  await expect(page.locator(".db-record-dialog")).toHaveCount(0);
  expect(database.state.records[0].values.start).toBe("2026-02-20");
  expect(server.failures).toEqual([]);
});

test("timeline keeps names inside single-day, short and clipped ranges", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-03-04T15:00:00Z"));
  const { database } = await withDatabase(page);
  const state = database.state;
  state.properties.push(
    { id: "due", name: "일정", type: "date", options: [] },
    { id: "owner", name: "담당자", type: "text", options: [] },
  );
  state.views.push({
    id: "timeline",
    name: "타임라인",
    type: "timeline",
    datePropertyId: "due",
    timelineCardContentPropertyId: "owner",
  });
  state.activeViewId = "timeline";
  const longName = "디자인 리뷰 및 출시 담당자 김민지";
  state.records = [
    { id: "a", values: { name: "회의", due: "2026-03-04", owner: "김민지" } },
    {
      id: "b",
      values: { name: "검토", due: "2026-03-05..2026-03-06", owner: longName },
    },
    {
      id: "c",
      values: { name: "배포", due: "2026-03-14..2026-03-16", owner: "이서연" },
    },
  ];
  await page.goto("/?page=page-1");
  const items = page.locator(".db-timeline-item");
  await expect(items).toHaveCount(3);
  await expect(items.nth(1)).toHaveAttribute(
    "data-nodi-tooltip",
    new RegExp(longName),
  );
  await expect(items.nth(1)).toHaveAccessibleName(new RegExp(longName));
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const labels = await items.evaluateAll((buttons) =>
      buttons.map((button) => {
        const text = button.querySelector("span")!;
        const rect = text.getBoundingClientRect();
        const bounds = button.getBoundingClientRect();
        return {
          inside: rect.left >= bounds.left && rect.right <= bounds.right,
          truncated: text.scrollWidth > text.clientWidth,
          stripe: getComputedStyle(button.parentElement!, "::before").content,
        };
      }),
    );
    expect(labels).toEqual([
      { inside: true, truncated: false, stripe: "none" },
      { inside: true, truncated: true, stripe: "none" },
      { inside: true, truncated: false, stripe: "none" },
    ]);
  }
  // Scroll the first bar behind its pinned title. Neither resize handle
  // should intercept clicks on that title.
  const scroller = page.locator(".timeline-scroll");
  await scroller.evaluate((el) => {
    const day = el.querySelector(".timeline-ruler > div")!;
    el.scrollLeft = 4 * day.getBoundingClientRect().width;
  });
  const title = page.getByRole("button", { name: "회의 열기" });
  const handle = page.locator(".timeline-resize-handle.is-start").first();
  const bounds = (await handle.boundingBox())!;
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  expect(
    await title.evaluate(
      (button, point) =>
        button.contains(document.elementFromPoint(point.x, point.y)),
      { x, y },
    ),
  ).toBe(true);
});

test("timeline extends a single day, moves its range, and jumps to off-screen items", async ({
  page,
}) => {
  const { database, server } = await dateView(page, "timeline");
  const row = page
    .locator(".timeline-row")
    .filter({ has: page.getByRole("button", { name: "설문 열기" }) });
  const day = page.locator(".timeline-ruler > div").first();
  await expect(day).toBeVisible();
  const dx = (await day.boundingBox())!.width;
  await offsetDrag(
    page,
    row.locator(".timeline-resize-handle.is-end"),
    2 * dx,
    0,
  );
  await expect
    .poll(() => database.state.records[1].values.due)
    .toBe("2026-03-02..2026-03-04");
  await offsetDrag(page, row.locator(".db-timeline-item"), 7 * dx, 0);
  await expect
    .poll(() => database.state.records[1].values.due)
    .toBe("2026-03-09..2026-03-11");
  await expect(page.locator(".db-record-dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "다음 분기 일정으로 이동" }).click();
  await expect(page.locator(".db-timeline-item")).toHaveAccessibleName(
    /다음 분기 · 6월 9일/,
  );
  await page.locator(".db-date-today").click();
  await expect(row.locator(".db-timeline-item")).toBeVisible();
  expect(server.failures).toEqual([]);
});
