import { test, expect } from "@playwright/test";
import { documentEditor, mockWorkspace } from "./workspace-fixture";

test("touch navigation and browser back preserve each page's title and body", async ({ page }) => {
  const server = await mockWorkspace(page);
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  await expect(page.getByRole("button", { name: "사이드바 열기", exact: true })).toBeVisible();
  const title = page.getByRole("textbox", { name: "페이지 제목", exact: true });
  await title.tap();
  await title.fill("모바일 첫 페이지");
  await documentEditor(page).tap();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.insertText(" 모바일 내용");
  await page.getByRole("button", { name: "사이드바 열기", exact: true }).tap();
  await page.locator('[data-sidebar-page-id="page-2"]').first().tap();
  await expect(documentEditor(page)).toContainText("PAGE TWO ORIGINAL");
  await expect(page.getByRole("button", { name: "사이드바 열기", exact: true })).toBeVisible();
  await title.fill("모바일 두 번째 페이지");
  await page.goBack();
  await expect(title).toHaveValue("모바일 첫 페이지");
  await expect(documentEditor(page)).toContainText("모바일 내용");
  await expect.poll(() => server.pages["page-2"].title).toBe("모바일 두 번째 페이지");
  expect(JSON.stringify(server.pages["page-2"].blocks)).not.toContain("모바일 내용");
});

test("narrow notebook cards wrap previews and open the selected favorite on tap", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const server = await mockWorkspace(page);
  const pageTwo = server.pages["page-2"];
  pageTwo.title = "상세한 자료와 긴 이름을 가진 프로젝트 기록";
  pageTwo.favoritedAt = new Date().toISOString();
  pageTwo.blocks[0].content = "두번째노트".repeat(45);
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toHaveText("PAGE ONE ORIGINAL");
  const open = page.getByRole("button", { name: "사이드바 열기", exact: true });
  await open.tap();
  const library = page.getByRole("region", { name: "내 페이지" });
  await library.getByRole("button", { name: "즐겨찾기 1" }).tap();
  await library.getByRole("button", { name: "카드로 보기" }).tap();
  const card = library.getByRole("button", { name: pageTwo.title, exact: true });
  await expect(card).toBeInViewport({ ratio: 1 });
  for (const selector of [".note-name", ".note-summary"]) {
    const lines = await card.locator(selector).evaluate(
      (el) => el.clientHeight / parseFloat(getComputedStyle(el).lineHeight),
    );
    expect(lines).toBe(2);
  }
  expect(await card.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await card.tap();
  await expect(open).toBeVisible();
  await expect(documentEditor(page)).toContainText("두번째노트");
  expect(server.failures).toEqual([]);
});

test("sharing help toggles on tap without closing the panel", async ({ page }) => {
  const server = await mockWorkspace(page);
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toHaveText("PAGE ONE ORIGINAL");
  await page.getByRole("button", { name: "공유", exact: true }).tap();
  const panel = page.getByRole("dialog", { name: "페이지 공유" });
  const help = panel.getByRole("button", { name: "공유 안내" });
  const tip = page.getByRole("tooltip");
  await help.tap();
  await expect(tip).toContainText("멤버 권한은 하위 페이지에도 적용돼요.");
  await expect(tip).toBeInViewport({ ratio: 1 });
  await help.tap();
  await expect(tip).toHaveCount(0);
  await expect(panel).toBeVisible();
  expect(server.failures).toEqual([]);
});

test("touch users can scroll to an earlier tab and close it without a menu", async ({ page }) => {
  const server = await mockWorkspace(page);
  server.pages["page-1"].title = "사용자 인터뷰 계획과 회의 안건";
  server.pages["page-2"].title = "지난주 회의에서 결정한 사항";
  await page.goto("/?page=page-1");
  const editor = documentEditor(page);
  await expect(editor).toContainText("PAGE ONE ORIGINAL");
  await page.getByRole("button", { name: "사이드바 열기", exact: true }).tap();
  await page.locator('[data-sidebar-page-id="page-2"]').first().tap();
  await expect(editor).toContainText("PAGE TWO ORIGINAL");
  const tabs = page.getByRole("navigation", { name: "열린 노트" });
  const strip = tabs.locator(".document-tab-strip");
  const active = strip.locator(".document-tab[data-active=true]");
  await expect(active).toBeInViewport({ ratio: 0.99 });
  await expect(strip).toHaveAttribute("data-fade-left", "true");
  await expect(strip).toHaveCSS("overflow-x", "auto");
  const first = strip.getByRole("button", { name: "사용자 인터뷰 계획과 회의 안건 탭", exact: true });
  await first.evaluate((button) => button.scrollIntoView({ inline: "center", block: "nearest" }));
  await expect(strip).toHaveAttribute("data-fade-right", "true");
  await first.tap();
  await expect(editor).toContainText("PAGE ONE ORIGINAL");
  await expect(first).toHaveAttribute("aria-current", "page");
  await expect(active).toBeInViewport({ ratio: 0.99 });
  await strip.getByRole("button", { name: "사용자 인터뷰 계획과 회의 안건 탭 닫기" }).tap();
  await expect(first).toHaveCount(0);
  await expect(editor).toContainText("PAGE TWO ORIGINAL");
  await expect(active).toBeInViewport({ ratio: 0.99 });
  expect(server.failures).toEqual([]);
});

test("page settings keep all date actions reachable on a narrow screen", async ({ page }) => {
  await mockWorkspace(page);
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  await page.getByRole("button", { name: "페이지 설정", exact: true }).tap();
  await page.getByRole("button", { name: "페이지 날짜" }).tap();
  const calendar = page.locator(".shadcn-date-content");
  for (const name of ["오늘", "지우기", "적용"]) {
    const action = calendar.getByRole("button", { name, exact: true });
    // Chromium may round a fully visible fractional box to 0.9999996.
    await expect(action).toBeInViewport({ ratio: 0.999 });
    expect(await action.evaluate((button) => {
      const { left, top, right, bottom } = button.getBoundingClientRect();
      return left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight;
    })).toBe(true);
    await expect(action).toHaveJSProperty("offsetHeight", 44);
  }
  await calendar.getByRole("button", { name: "오늘", exact: true }).tap();
  await calendar.getByRole("button", { name: "적용" }).tap();
  await expect(calendar).toHaveCount(0);
  await expect(page.getByRole("button", { name: "페이지 날짜" })).not.toHaveText("날짜 선택");
});

test("touch settings can lock and unlock the page without losing content", async ({ page }) => {
  await mockWorkspace(page);
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  await expect(page.getByRole("button", { name: "사이드바 열기", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "페이지 설정", exact: true }).tap();
  await page.locator(".setting-toggle").filter({ hasText: "페이지 잠금" }).tap();
  await page.getByRole("button", { name: "페이지 설정 닫기" }).tap();
  await expect(page.getByRole("dialog", { name: "페이지 설정", exact: true })).not.toBeVisible();
  await expect(page.locator(".bn-editor").first()).toHaveAttribute("contenteditable", "false");
  await page.getByRole("button", { name: "페이지 설정", exact: true }).tap();
  await page.locator(".setting-toggle").filter({ hasText: "페이지 잠금" }).tap();
  await page.getByRole("button", { name: "페이지 설정 닫기" }).tap();
  await expect(page.getByRole("dialog", { name: "페이지 설정", exact: true })).not.toBeVisible();
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
});

test("page appearance tabs and pickers fit a 320px touch screen", async ({ page }) => {
  const server = await mockWorkspace(page);
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  await page.getByRole("button", { name: "페이지 설정", exact: true }).tap();
  const panel = page.getByRole("dialog", { name: "페이지 설정" });
  await expect(panel).toBeInViewport({ ratio: 0.99 });
  const tabs = panel.getByRole("tab");
  await expect(tabs).toHaveCount(3);
  const fits = await tabs.evaluateAll((buttons) => {
    const rects = buttons.map((el) => el.getBoundingClientRect());
    return rects.every((rect, i) => rect.left >= 0 && rect.right <= innerWidth &&
      (!i || (rect.left >= rects[i - 1].right && rect.top === rects[i - 1].top)));
  });
  expect(fits).toBe(true);
  for (const name of ["아이콘", "커버"]) {
    const tab = panel.getByRole("tab", { name, exact: true });
    await tab.tap();
    await expect(tab).toHaveAttribute("aria-selected", "true");
    if (name === "아이콘") await panel.getByRole("textbox", { name: "아이콘 검색" }).fill("로켓");
    const choice = panel.getByRole("button", { name: name === "아이콘" ? "로켓" : "바다", exact: true });
    await choice.tap();
    await expect(choice).toBeInViewport({ ratio: 0.99 });
    expect(await panel.locator(".page-settings-scroll").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  await expect.poll(() => server.pages["page-1"].settings).toMatchObject({ icon: "🚀", cover: "beach" });
  await panel.getByRole("button", { name: "커버 제거" }).tap();
  await panel.getByRole("button", { name: "페이지 설정 닫기" }).tap();
  await expect(panel).toHaveCount(0);
  await expect(page.locator(".editor-stage .cover")).toHaveCount(0);
  await expect(page.locator(".editor-stage .page-symbol")).toHaveText("🚀");
  await expect.poll(() => server.pages["page-1"].settings.cover).toBe("none");
  expect(server.failures).toEqual([]);
});

test("touch navigation keeps a nested note and the folder add button reachable", async ({ page }) => {
  const server = await mockWorkspace(page);
  const stamp = new Date().toISOString();
  for (let i = 1; i <= 3; i++) {
    const id = "folder-" + i;
    server.folders[id] = {
      id, title: "폴더 " + i, parentId: i === 1 ? null : "folder-" + (i - 1),
      collapsed: false, order: 2, updatedAt: stamp, createdAt: stamp,
    };
  }
  server.pages["page-2"].title = "긴 제목이 있는 모바일 인터뷰 결과 및 사용성 개선 보고서";
  server.pages["page-2"].folderId = "folder-3";
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto("/?page=page-1");
  const open = page.getByRole("button", { name: "사이드바 열기", exact: true });
  await open.tap();
  for (let i=1; i<=3; i++) {
    const row = page.locator('[data-sidebar-folder-row-id="folder-'+i+'"]');
    await expect(row).toBeVisible();
    await row.tap();
    await expect(row).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator('[data-sidebar-page-id="page-1"]')).toBeVisible();
  }
  const note = page.locator('[data-sidebar-page-id="page-2"]');
  await expect(note).toBeVisible();
  const root = page.locator('[data-sidebar-page-id="page-1"]');
  const bounds = (await note.boundingBox())!;
  expect(bounds.height).toBeGreaterThanOrEqual(40);
  expect(bounds.width).toBe((await root.boundingBox())!.width);
  await expect(note).toHaveText(server.pages["page-2"].title);
  await expect(note.locator(".note-name")).toHaveCSS("white-space", "nowrap");
  expect(await page.locator(".pages-section").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await note.tap();
  await expect(documentEditor(page)).toContainText("PAGE TWO ORIGINAL");
  await open.tap();
  await expect(page.locator('[data-sidebar-page-id="page-1"]')).toBeVisible();
  await page.locator('[data-sidebar-folder-id="folder-3"] > .folder-tools .folder-actions').tap();
  await page.getByRole("menuitem", { name: "이 폴더에 페이지 추가" }).tap();
  await expect(open).toBeVisible();
  await expect.poll(() => Object.values(server.pages).filter((doc) => doc.folderId === "folder-3").length).toBe(2);
  expect(server.failures).toEqual([]);
});

test("touch block selection and actions work without hover or an external keyboard", async ({ page }) => {
  const server = await mockWorkspace(page);
  await page.goto("/?page=page-1");
  const editor = documentEditor(page);
  await expect(editor).toContainText("PAGE ONE ORIGINAL");
  await editor.locator("p").first().tap({ position: {x: 24, y: 10} });
  const footer = page.locator(".desk-footer");
  const select = footer.getByRole("button", { name: "현재 블록 선택" });
  await select.tap();
  const bar = footer.getByRole("toolbar", { name: "1개 블록 선택됨" });
  await expect(bar).toBeVisible();
  await bar.getByRole("button", { name: "선택한 블록 전환" }).tap();
  await page.getByRole("menuitemradio", { name: "제목 1" }).tap();
  await expect(editor.locator("h1")).toHaveText("PAGE ONE ORIGINAL");
  const more = bar.getByRole("button", { name: "블록 작업 더보기" });
  await more.tap();
  await page.getByRole("menuitem", { name: "선택한 블록 복제" }).tap();
  await expect(editor.locator("h1")).toHaveCount(2);
  const toast = page.locator(".toast");
  await expect(toast).toHaveText("블록 1개를 복제했어요");
  const notice = await toast.boundingBox();
  const tools = await footer.boundingBox();
  expect(notice!.height).toBeGreaterThanOrEqual(48);
  await expect(toast.locator(":scope > svg")).toHaveCount(0);
  expect(Math.abs(notice!.x + notice!.width / 2 - tools!.x - tools!.width / 2)).toBeLessThan(1);
  expect(notice!.y + notice!.height).toBeLessThan(tools!.y);
  await more.tap();
  await expect(toast).toBeHidden();
  await page.getByRole("menuitem", { name: "선택한 블록 삭제" }).tap();
  const confirm = page.getByRole("dialog", { name: "블록 삭제" });
  await expect(confirm).toBeVisible();
  const apple = /iPhone|iPad|iPod/.test(await page.evaluate(() => navigator.userAgent));
  await expect(confirm.locator("kbd")).toHaveText([apple ? "⌘ Z" : "Ctrl+Z"]);
  const controls = await confirm.evaluate((element) =>
    Array.from(element.querySelectorAll("footer button"), (button) => {
      const { offsetWidth, offsetHeight, offsetTop } = button as HTMLButtonElement;
      return { offsetWidth, offsetHeight, offsetTop };
    }),
  );
  expect(controls).toHaveLength(2);
  expect(controls[0].offsetHeight).toBeGreaterThanOrEqual(44);
  expect(controls[0]).toEqual(controls[1]);
  await confirm.getByRole("button", { name: "취소" }).tap();
  await expect(editor.locator("h1")).toHaveCount(2);
  await bar.getByRole("button", { name: "블록 선택 해제" }).tap();
  await expect(select).toBeVisible();
  expect(server.failures).toEqual([]);
});

test("the compact save indicator explains autosave on tap", async ({ page }) => {
  await mockWorkspace(page);
  await page.setViewportSize({ width: 390, height: 760 });
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toHaveText("PAGE ONE ORIGINAL");
  const indicator = page.locator(".topbar").getByRole("button", { name: "저장됨" });
  await expect(indicator).toBeInViewport();
  await indicator.tap();
  await expect(page.getByRole("tooltip")).toContainText("자동으로 저장");
  await indicator.tap();
  await expect(page.getByRole("tooltip")).toHaveCount(0);
});

test("touch home shortcuts stay reachable at the end of a long memo", async ({ page }) => {
  const server = await mockWorkspace(page);
  server.pages["quick-note"].blocks = Array.from({ length: 60 }, (_, i) => ({
    id: "memo-" + i, type: "paragraph" as const, content: "기록 " + i,
  }));
  await page.goto("/");
  const end = documentEditor(page).getByText("기록 59", { exact: true });
  await end.scrollIntoViewIfNeeded();
  const stage = page.locator(".editor-stage");
  const top = await stage.evaluate((el) => el.scrollTop);
  const bar = page.getByRole("complementary", { name: "홈 바로가기" });
  const link = bar.getByRole("button", { name: "페이지 1 노트 열기" });
  await expect(link).toBeInViewport();
  const news = bar.getByRole("button", { name: "최근 소식" });
  await news.tap();
  await expect(news).toHaveAttribute("aria-pressed", "true");
  await expect(link).toBeVisible();
  const empty = bar.getByText("아직 받은 알림이 없어요.");
  await empty.scrollIntoViewIfNeeded();
  await expect(empty).toBeInViewport();
  expect(await stage.evaluate((el) => el.scrollTop)).toBe(top);
  await bar.getByRole("button", { name: "최근 노트" }).tap();
  await expect(link).toBeInViewport();
  await link.tap();
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  await expect(bar).toHaveCount(0);
  expect(server.failures).toEqual([]);
});

test("touch users can switch between AI tools and presets without losing input", async ({ page }) => {
  const server = await mockWorkspace(page);
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto("/");
  await expect(documentEditor(page)).toContainText("HOME ORIGINAL");
  const tap = (name: string) => page.getByRole("button", { name, exact: true }).tap();
  await tap("사이드바 열기");
  await tap("AI 도구");
  const source = page.getByRole("textbox", { name: "원문" });
  await source.fill("이어서 쓸 글");
  await tap("사이드바 열기");
  await tap("프리셋");
  await page.getByRole("button", { name: /기본 제공/ }).tap();
  await expect(page.getByRole("article")).toBeVisible();
  await expect(page.getByRole("button", { name: "새 페이지 만들기" })).toBeInViewport();
  await tap("사이드바 열기");
  await tap("AI 도구");
  await expect(source).toHaveValue("이어서 쓸 글");
  await tap("MCP");
  await expect(page.getByLabel("MCP 서버 주소")).toBeInViewport();
  await tap("닫기");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect(server.failures).toEqual([]);
});

test("touch users import notes in the preset dialog and scroll a long document without losing the actions", async ({ page }) => {
  const server = await mockWorkspace(page);
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto("/");
  await expect(documentEditor(page)).toContainText("HOME ORIGINAL");
  const tap = (name: string) => page.getByRole("button", { name, exact: true }).tap();
  await tap("사이드바 열기");
  await tap("프리셋");
  await tap("새 프리셋");
  const panel = page.getByRole("dialog", { name: "새 프리셋", exact: true });
  await expect(panel).toBeInViewport({ ratio: 1 });
  await expect(panel.getByRole("button", { name: "편집 영역 넓게 보기" })).toBeHidden();
  await tap("내 노트에서 가져오기");
  const picker = page.getByRole("dialog", { name: "내 노트에서 가져오기", exact: true });
  await picker.getByRole("button", { name: /페이지 2/ }).tap();
  await expect(picker).toHaveCount(0);
  await expect(panel.getByLabel("프리셋 이름")).toHaveValue("페이지 2");
  await expect(panel).toContainText("PAGE TWO ORIGINAL");
  expect(await panel.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
  await panel.getByLabel("프리셋 이름").fill("모바일 양식");
  await tap("저장");
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole("article", { name: "모바일 양식 미리보기" })).toContainText("PAGE TWO ORIGINAL");
  await tap("프리셋 편집");
  const edit = page.getByRole("dialog", { name: "프리셋 편집", exact: true });
  await expect(edit.getByLabel("프리셋 이름")).toHaveValue("모바일 양식");
  await tap("취소");
  await expect(edit).toHaveCount(0);
  await expect(page.getByRole("button", { name: "새 페이지 만들기" })).toBeInViewport();
  await tap("새 프리셋");
  await panel.getByLabel("프리셋 JSON 파일").setInputFiles({
    name: "긴 노트.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ blocks: Array.from({ length: 40 }, (_, i) => ({
      type: "paragraph", content: `긴 본문 ${i}`,
    })) })),
  });
  await expect(panel.getByLabel("프리셋 이름")).toHaveValue("긴 노트");
  const scroll = panel.locator(".preset-editor-scroll");
  await scroll.evaluate(el => el.scrollTop = el.scrollHeight);
  expect(await scroll.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await expect(panel.getByText("긴 본문 39")).toBeInViewport();
  await expect(panel.getByRole("button", { name: "새 프리셋 닫기" })).toBeInViewport({ ratio: 1 });
  await expect(panel.getByRole("button", { name: "저장", exact: true })).toBeInViewport({ ratio: 1 });
  expect(server.failures).toEqual([]);
});
