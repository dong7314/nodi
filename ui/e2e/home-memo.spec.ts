import { expect, test, type Page } from "@playwright/test";
import {
  documentEditor,
  makePage,
  mockWorkspace,
  openPage,
} from "./workspace-fixture";

test("home tasks use the memo editor, update progress and persist across navigation", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  await page.goto("/");
  const editor = documentEditor(page);
  await expect(editor).toContainText("HOME ORIGINAL");
  const progress = page.getByRole("progressbar", { name: "홈 메모 할 일" });
  await expect(progress).toHaveCount(0);
  await page.getByRole("button", { name: "할 일 추가" }).click();
  await expect(editor).toBeFocused();
  await page.keyboard.insertText("주간 보고서 검토");
  await expect(editor).toContainText("주간 보고서 검토");
  await expect(progress).toHaveAttribute("aria-valuetext", "1개 중 0개 완료");
  await editor.getByRole("checkbox").check();
  await expect(progress).toHaveAttribute("aria-valuetext", "1개 중 1개 완료");
  await page.getByRole("button", { name: "페이지 1 노트 열기" }).click();
  await expect(editor).toContainText("PAGE ONE ORIGINAL");
  await expect(progress).toHaveCount(0);
  await expect
    .poll(() => server.pages["quick-note"].blocks)
    .toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: "checkListItem",
          props: expect.objectContaining({ checked: true }),
          content: expect.arrayContaining([
            expect.objectContaining({ text: "주간 보고서 검토" }),
          ]),
        }),
      ]),
    );
  await openPage(page, "quick-note", "HOME ORIGINAL");
  await expect(editor).toContainText("주간 보고서 검토");
  await expect(editor.getByRole("checkbox")).toBeChecked();
  expect(server.failures).toEqual([]);
});

test("home lists separate personal, starred and incoming notes and skip archived items", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  const own = server.pages["page-1"];
  own.favoritedAt = own.updatedAt;
  server.pages.old = { ...makePage("old", "보관된 문서", ""), archived: true };
  const member = {
    id: own.ownerId,
    name: "테스트",
    email: "test@example.invalid",
    role: "member",
    avatarColor: "purple",
  };
  const owner = {
    ...member,
    id: "00000000-0000-4000-8000-000000000002",
    name: "김민지",
    email: "minji@example.invalid",
  };
  server.pages.received = {
    ...makePage("received", "팀 일정", "팀 일정 본문"),
    ownerId: owner.id,
    permission: "view",
  };
  await page.route("**/api/shares", (route) =>
    route.fulfill({
      json: {
        data: [
          {
            pageId: "received",
            owner,
            permission: "view",
            updatedAt: own.updatedAt,
            members: [
              { user: member, permission: "view", sharedAt: own.updatedAt },
            ],
          },
        ],
      },
    }),
  );
  await page.goto("/");
  const notes = page.getByRole("region", { name: "홈 노트 목록" });
  const links = notes.getByRole("button", { name: /노트 열기$/ });
  await expect(links).toHaveCount(2);
  await notes.getByRole("button", { name: "즐겨찾기" }).click();
  await expect(links).toHaveCount(1);
  await expect(links).toContainText("페이지 1");
  await notes.getByRole("button", { name: "공유받음" }).click();
  await expect(links).toHaveCount(1);
  await expect(links).toContainText("팀 일정");
  await expect(documentEditor(page)).toContainText("HOME ORIGINAL");
  await links.click();
  await expect(page).toHaveURL(/page=received/);
  await expect(page.locator(".bn-editor").first()).toContainText(
    "팀 일정 본문",
  );
  expect(server.failures).toEqual([]);
});

test("home activity marks a notification read and opens the corresponding page", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  const item = {
    id: "n1",
    kind: "comment",
    pageId: "page-2",
    threadId: null,
    actorId: null,
    actorName: "김민지",
    title: "김민지님이 댓글을 남겼습니다",
    description: "페이지 2 · 의견 부탁드려요",
    readAt: null,
    createdAt: new Date().toISOString(),
  };
  await page.route("**/api/notifications?*", (route) =>
    route.fulfill({ json: { data: [item] } }),
  );
  await page.route("**/api/notifications/n1", (route) =>
    route.fulfill({ json: { data: { id: item.id, readAt: item.createdAt } } }),
  );
  await page.goto("/");
  const activity = page.getByRole("region", { name: "최근 소식" });
  const [read] = await Promise.all([
    page.waitForRequest("**/api/notifications/n1"),
    activity
      .getByRole("button", { name: /읽지 않음.*의견 부탁드려요/ })
      .click(),
  ]);
  expect(read.postDataJSON()).toEqual({ read: true });
  await expect(documentEditor(page)).toContainText("PAGE TWO ORIGINAL");
  await openPage(page, "quick-note", "HOME ORIGINAL");
  await expect(
    activity.getByRole("button", { name: /의견 부탁드려요/ }),
  ).not.toHaveAccessibleName(/읽지 않음/);
  expect(server.failures).toEqual([]);
});

test("home focus mode hides extra controls and narrow views keep long titles within the sheet", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  server.pages["page-1"].title = "긴제목".repeat(50);
  await page.goto("/");
  const notes = page.getByRole("region", { name: "홈 노트 목록" });
  await expect(notes).toContainText("긴제목");
  await page.getByRole("button", { name: "집중 모드", exact: true }).click();
  await expect(notes).toBeHidden();
  await expect(page.getByRole("button", { name: "할 일 추가" })).toBeHidden();
  await expect(documentEditor(page)).toContainText("HOME ORIGINAL");
  await page.keyboard.press("Escape");
  await expect(notes).toBeVisible();
  await page.setViewportSize({ width: 360, height: 780 });
  await expect
    .poll(() => notes.evaluate((node) => node.getBoundingClientRect().right))
    .toBeLessThanOrEqual(360);
  await expect
    .poll(() =>
      page
        .locator(".editor-stage")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    )
    .toBeLessThanOrEqual(1);
  await page.getByRole("button", { name: "홈에서 새 페이지 만들기" }).click();
  await expect(page).toHaveURL(/page=/);
  const id = new URL(page.url()).searchParams.get("page")!;
  await expect.poll(() => server.pages[id]?.parentId).toBeNull();
  await expect(notes).toBeHidden();
  expect(server.failures).toEqual([]);
});

test("home tasks find nested items, skip archived and completed tasks and reveal the source without checking it", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  server.pages["quick-note"].blocks = [
    {
      id: "agenda",
      type: "paragraph",
      content: "회의",
      children: [
        { id: "one", type: "checkListItem", content: "안건 정리" },
        {
          id: "two",
          type: "checkListItem",
          content: "발표",
          props: { checked: true },
        },
      ],
    },
  ];
  const doc = server.pages["page-1"];
  doc.blocks = [
    ...Array.from({ length: 52 }, (_, i) => ({
      id: "p" + i,
      type: "paragraph" as const,
      content: "참고 자료 " + i,
    })),
    { id: "finish", type: "checkListItem", content: "최종본 보내기" },
  ];
  server.pages["page-2"].archived = true;
  server.pages["page-2"].blocks = [
    { id: "skip", type: "checkListItem", content: "보관한 할 일" },
  ];
  await page.goto("/");
  const progress = page.getByRole("progressbar", { name: "홈 메모 할 일" });
  await expect(progress).toHaveAttribute("aria-valuetext", "2개 중 1개 완료");
  await page.getByRole("button", { name: "남은 할 일" }).click();
  const tasks = page.getByRole("region", { name: "남은 할 일" });
  await expect(tasks.locator(".home-activity-link")).toHaveCount(2);
  await tasks.getByRole("button", { name: /안건 정리/ }).click();
  await expect(
    documentEditor(page).getByRole("checkbox").first(),
  ).toBeFocused();
  await tasks.getByRole("button", { name: /최종본 보내기/ }).click();
  const checkbox = documentEditor(page).getByRole("checkbox");
  await expect(checkbox).toBeInViewport();
  await expect(checkbox).toBeFocused();
  await expect(checkbox).not.toBeChecked();
  await expect(page).toHaveURL(/page=page-1/);
  expect(server.failures).toEqual([]);
});

test("home task shortcut reuses a trailing blank, avoids duplicates and supports undo", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  server.pages["quick-note"].blocks.push({
    id: "end",
    type: "paragraph",
    content: "",
  });
  await page.goto("/");
  const editor = documentEditor(page);
  await expect(editor).toContainText("HOME ORIGINAL");
  const add = page.getByRole("button", { name: "할 일 추가" });
  await add.click();
  await add.click();
  await expect(editor.getByRole("checkbox")).toHaveCount(1);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(editor.getByRole("checkbox")).toHaveCount(0);
  await expect(editor).toContainText("HOME ORIGINAL");
  await expect(
    page.getByRole("progressbar", { name: "홈 메모 할 일" }),
  ).toHaveCount(0);
  expect(server.failures).toEqual([]);
});

test("home layouts only appear on a blank memo and support writing and undo", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  server.pages["quick-note"].blocks = [
    { id: "empty", type: "paragraph", content: "" },
  ];
  await page.goto("/");
  const layouts = page.getByRole("group", { name: "홈 메모 양식" });
  const editor = documentEditor(page);
  await expect(page.getByRole("textbox", { name: "홈 제목" })).toHaveValue(
    "테스트의 홈",
  );
  await expect(layouts.getByRole("button")).toHaveCount(3);
  for (const [label, heading] of [
    ["오늘의 계획", "오늘 할 일"],
    ["아이디어", "떠오른 생각"],
  ]) {
    await layouts
      .getByRole("button", { name: label + " 양식으로 시작" })
      .click();
    await expect(editor).toContainText(heading);
    await expect(layouts).toBeHidden();
    await page.keyboard.press("ControlOrMeta+z");
    await expect(layouts).toBeVisible();
  }
  await layouts.getByRole("button", { name: "회의록 양식으로 시작" }).click();
  await expect(editor).toBeFocused();
  await page.keyboard.insertText("우리 팀 일정");
  await expect(
    editor.locator('[data-content-type="bulletListItem"]').first(),
  ).toHaveText("우리 팀 일정");
  await expect(editor).toContainText("결정 사항");
  await expect(layouts).toBeHidden();
  expect(server.failures).toEqual([]);
});

test("home writing shortcut appends below the existing blocks and leaves headings intact", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  server.pages["quick-note"].blocks = [
    {
      id: "heading",
      type: "heading",
      content: "원래 제목",
      props: { level: 2 },
    },
  ];
  await page.goto("/");
  const editor = documentEditor(page);
  await expect(editor).toContainText("원래 제목");
  await expect(page.getByRole("group", { name: "홈 메모 양식" })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "메모 시작" }).click();
  await page.keyboard.insertText("새 본문");
  await expect(editor.locator("h2")).toHaveText("원래 제목");
  await expect(editor.locator("p").last()).toHaveText("새 본문");
  expect(server.failures).toEqual([]);
});

test("home expands activity and recent notes in small groups, then collapses them", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  for (let index = 0; index < 8; index++) {
    const note = makePage("task-" + index, "나의 노트 " + index, "");
    note.blocks = [
      {
        id: "task-item-" + index,
        type: "checkListItem",
        content: "계획 " + index,
      },
    ];
    server.pages[note.id] = note;
  }
  await page.goto("/");
  const notes = page.getByRole("region", { name: "홈 노트 목록" });
  const tasks = page.getByRole("region", { name: "남은 할 일" });
  for (const [region, step, total] of [
    [notes, 5, 10],
    [tasks, 3, 8],
  ] as const) {
    const entries = region.locator(".home-activity-link, .home-note-link");
    await expect(entries).toHaveCount(step);
    for (let target = step; target < total; target += step) {
      await region.getByRole("button", { name: "더 보기" }).click();
      await expect(entries).toHaveCount(Math.min(target + step, total));
    }
    await region.getByRole("button", { name: "접기" }).click();
    await expect(entries).toHaveCount(step);
  }
  await notes.getByRole("button", { name: "워크스페이스 검색 열기" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(server.failures).toEqual([]);
});

async function openLongHome(page: Page, extraNotices = 0) {
  const server = await mockWorkspace(page);
  server.pages["quick-note"].blocks = [
    { id: "check-first", type: "checkListItem", content: "지출 내역 정리" },
    ...Array.from({ length: 80 }, (_, i) => ({
      id: "memo-" + i,
      type: "paragraph" as const,
      content: "이번 주 기록 " + i,
    })),
  ];
  for (let i = 0; i < 13; i++) {
    const doc = makePage("archive-" + i, "팀 일정 " + i, "오늘의 기록");
    doc.blocks = [
      { type: "checkListItem", id: "task-" + i, content: "일정 확인 " + i },
    ];
    server.pages[doc.id] = doc;
  }
  await page.route("**/api/notifications?*", (route) =>
    route.fulfill({
      json: {
        data: [
          {
            id: "notice-1",
            kind: "comment",
            pageId: "page-1",
            title: "새로운 댓글이 있어요",
            description: "방문 일정",
            createdAt: new Date().toISOString(),
            readAt: null,
          },
          {
            id: "notice-2",
            kind: "comment",
            pageId: "page-2",
            title: "댓글을 남겼어요",
            description: "지난 의견",
            createdAt: new Date(Date.now() - 100000).toISOString(),
            readAt: new Date().toISOString(),
          },
          ...Array.from({ length: extraNotices }, (_, index) => ({
            id: "earlier-" + index,
            kind: "comment",
            pageId: "page-1",
            title: "회의록에 새 댓글이 있어요",
            description: "회의 자료 " + index,
            createdAt: new Date(
              Date.now() - (index + 1) * 3600000,
            ).toISOString(),
            readAt: new Date().toISOString(),
          })),
        ],
      },
    }),
  );
  await page.goto("/");
  await expect(documentEditor(page)).toContainText("이번 주 기록 79");
  await expect(page.locator(".home-unread")).toBeAttached();
  const stage = page.locator(".editor-stage");
  const library = page.locator(".home-library");
  const tools = page.locator(".home-tools");
  const jumps = tools.getByRole("group", { name: "메모 내 이동" });
  await expect(jumps).toBeInViewport();
  const buttons = (await jumps.boundingBox())!;
  const toolbar = (await tools.boundingBox())!;
  expect(buttons.x + buttons.width).toBeCloseTo(toolbar.x + toolbar.width, 0);
  expect(buttons.y + buttons.height).toBeLessThan(
    (await stage.boundingBox())!.y,
  );
  const up = jumps.getByRole("button", { name: "메모 맨 위로" });
  const bottom = jumps.getByRole("button", { name: "메모 맨 아래로" });
  await expect(up).toBeDisabled();
  const initialY = (await library.boundingBox())!.y;
  await bottom.click();
  await expect
    .poll(() =>
      stage.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop),
    )
    .toBeLessThan(2);
  await expect(bottom).toBeDisabled();
  await expect(up).toBeEnabled();
  expect((await library.boundingBox())!.y).toBe(initialY);
  await expect(
    documentEditor(page).getByText("이번 주 기록 79", { exact: true }),
  ).toBeInViewport();
  return { server, stage, top: await stage.evaluate((el) => el.scrollTop) };
}

test("long home keeps notes, activity and editor scrolling independently", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1360, height: 780 });
  const { server, stage, top } = await openLongHome(page);
  const notes = page.getByRole("region", { name: "홈 노트 목록" });
  const activity = page.getByRole("region", { name: "최근 소식" });
  const first = notes.locator(".home-note-link").first();
  await expect(first).toBeInViewport();
  await expect(activity.getByText("방문 일정")).toBeInViewport();
  const header = page.getByRole("button", { name: "최근 소식" });
  const thumb = await page.locator(".editor-scrollbar-thumb").boundingBox();
  const noteBounds = await notes.boundingBox();
  const frame = (await stage.boundingBox())!;
  expect(frame.height).toBeGreaterThanOrEqual(340);
  expect(thumb!.y + thumb!.height).toBeLessThanOrEqual(frame.y + frame.height);
  expect(noteBounds!.y).toBeGreaterThan(frame.y + frame.height);
  expect(noteBounds!.y).toBe((await activity.boundingBox())!.y);
  expect(noteBounds!.x + noteBounds!.width).toBeLessThan(
    (await activity.boundingBox())!.x,
  );
  await expect(page.getByRole("textbox", { name: "홈 제목" })).toBeInViewport();
  // The taller memo leaves the first rows visible. Bring the remaining rows
  // into view before checking that expanding them only scrolls the list.
  await page.locator(".home-library").scrollIntoViewIfNeeded();
  const initialY = (await header.boundingBox())!.y;
  await notes.getByRole("button", { name: "더 보기" }).click();
  await expect(notes.locator(".home-note-link").nth(8)).toBeInViewport();
  await expect(first).not.toBeInViewport();
  expect((await header.boundingBox())!.y).toBe(initialY);
  await expect(activity.getByText("방문 일정")).toBeInViewport();
  await page.getByRole("button", { name: "남은 할 일" }).click();
  const remaining = page.getByRole("region", { name: "남은 할 일" });
  await remaining.getByRole("button", { name: "더 보기" }).click();
  await expect(
    remaining.locator(".home-activity-link").nth(5),
  ).toBeInViewport();
  expect(await stage.evaluate((el) => el.scrollTop)).toBe(top);
  await expect(notes.locator(".home-note-link").nth(8)).toBeInViewport();
  await notes.getByRole("button", { name: "즐겨찾기" }).click();
  expect((await header.boundingBox())!.y).toBe(initialY);
  expect(server.failures).toEqual([]);
});

test("home lists keep scrollbars clear of rows and fade only the edges with more content", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1360, height: 780 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openLongHome(page, 6);
  await page.locator(".home-library").scrollIntoViewIfNeeded();
  for (const regionName of ["홈 노트 목록", "최근 소식"]) {
    const region = page.getByRole("region", { name: regionName });
    const viewport = region.locator(".home-section-body");
    const thumb = region.locator(".sidebar-scrollbar-thumb");
    const top = region.locator(".sidebar-scroll-fade-top");
    const bottom = region.locator(".sidebar-scroll-fade-bottom");
    await expect(thumb).toHaveCount(0);
    await expect(bottom).not.toHaveClass(/is-visible/);
    await region.getByRole("button", { name: "더 보기" }).click();
    await expect(thumb).toBeVisible();
    await viewport.evaluate((el) => (el.scrollTop = 0));
    await expect(bottom).toHaveClass(/is-visible/);
    await expect(top).not.toHaveClass(/is-visible/);
    const row = (await viewport
      .locator(".home-note-list > button")
      .first()
      .boundingBox())!;
    const bar = (await thumb.boundingBox())!;
    expect(bar.x - (row.x + row.width)).toBeGreaterThanOrEqual(6);
    await viewport.evaluate((el) => (el.scrollTop = 80));
    await expect(top).toHaveClass(/is-visible/);
    await expect(bottom).toHaveClass(/is-visible/);
    await viewport.evaluate((el) => (el.scrollTop = el.scrollHeight));
    await expect(bottom).not.toHaveClass(/is-visible/);
    await expect(top).toHaveClass(/is-visible/);
    await region
      .getByRole("button", {
        name: regionName === "최근 소식" ? "안 읽음만" : "즐겨찾기",
      })
      .click();
    await expect(thumb).toHaveCount(0);
    await expect(top).not.toHaveClass(/is-visible/);
    await expect(bottom).not.toHaveClass(/is-visible/);
  }
});

test("compact home stacks both lists below the memo, and a task link returns to the original line", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  const { server, stage, top } = await openLongHome(page);
  const notes = page.getByRole("region", { name: "홈 노트 목록" });
  const news = page.getByRole("region", { name: "최근 소식" });
  const noteBounds = (await notes.boundingBox())!;
  const frame = (await stage.boundingBox())!;
  expect(frame.height).toBeGreaterThanOrEqual(350);
  expect(noteBounds.y).toBeGreaterThan(frame.y + frame.height);
  expect((await news.boundingBox())!.y).toBeGreaterThanOrEqual(
    noteBounds.y + noteBounds.height,
  );
  await expect(notes.locator(".home-note-link").first()).toBeInViewport();
  await news.getByText("방문 일정").scrollIntoViewIfNeeded();
  await expect(news.getByText("방문 일정")).toBeInViewport();
  expect(await stage.evaluate((el) => el.scrollTop)).toBe(top);
  await page.getByRole("button", { name: "남은 할 일" }).click();
  await page.getByRole("button", { name: /지출 내역 정리.*에서 보기/ }).click();
  await expect(documentEditor(page).getByRole("checkbox")).toBeInViewport();
  await expect(documentEditor(page).getByRole("checkbox")).not.toBeChecked();
  expect(server.failures).toEqual([]);
});

test("jump buttons, date headings and the unread filter leave other home content intact", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { server, stage } = await openLongHome(page);
  const news = page.getByRole("region", { name: "최근 소식" });
  const unread = news.getByRole("button", { name: "안 읽음만" });
  await expect(news.getByText("지난 의견")).toBeVisible();
  await unread.click();
  await expect(news.getByText("지난 의견")).toHaveCount(0);
  await expect(news.getByText("방문 일정")).toBeVisible();
  await unread.click();
  await expect(news.getByText("지난 의견")).toBeVisible();
  await page.getByRole("button", { name: "메모 맨 위로" }).click();
  await expect.poll(() => stage.evaluate((el) => el.scrollTop)).toBe(0);
  const editor = documentEditor(page);
  const date = page.getByRole("button", { name: /오늘 날짜 넣기/ });
  const label = (await date.innerText()).trim();
  const height = await stage.evaluate((el) => el.clientHeight);
  expect(height).toBeGreaterThanOrEqual(440);
  const library = page.locator(".home-library");
  const top = (await library.boundingBox())!.y;
  await date.click();
  await date.click();
  await expect(editor.locator("h2")).toHaveText([label]);
  await expect(editor).toBeFocused();
  await page.keyboard.insertText("다음 점검");
  await expect(editor.getByText("다음 점검")).toBeInViewport();
  await expect(editor).toContainText("이번 주 기록 79");
  expect(await stage.evaluate((el) => el.clientHeight)).toBe(height);
  expect((await library.boundingBox())!.y).toBe(top);
  await page.getByRole("button", { name: "집중 모드", exact: true }).click();
  await expect(library).toHaveCount(0);
  await expect
    .poll(() => stage.evaluate((el) => el.clientHeight))
    .toBeGreaterThan(height);
  await page.keyboard.press("Escape");
  await expect(library).toBeVisible();
  await expect(editor.getByText("다음 점검")).toBeInViewport();
  expect(server.failures).toEqual([]);
});

test("inserting the date on a blank memo supports undo", async ({ page }) => {
  const server = await mockWorkspace(page);
  server.pages["quick-note"].blocks = [
    { id: "empty", type: "paragraph", content: "" },
  ];
  await page.goto("/");
  await expect(page.getByRole("group", { name: "메모 내 이동" })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: /오늘 날짜 넣기/ }).click();
  await expect(documentEditor(page).locator("h2")).toHaveCount(1);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.getByRole("group", { name: "홈 메모 양식" })).toBeVisible();
  expect(server.failures).toEqual([]);
});
