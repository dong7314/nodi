import { test, expect } from "@playwright/test";
import {
  documentEditor,
  editDocument,
  makePage,
  mockWorkspace,
  openPage,
  savedPages,
} from "./workspace-fixture";

test("home filters and list view keep all notes reachable without replacing the memo", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  for (let n = 3; n <= 6; n++) {
    const doc = makePage("note-" + n, "기록 " + n, "본문 미리보기 " + n);
    doc.updatedAt = "2026-10-0" + n + "T00:00:00Z";
    doc.settings.cover = "none";
    if (n === 5) doc.favoritedAt = doc.updatedAt;
    server.pages[doc.id] = doc;
  }
  await page.goto("/");
  const library = page.getByRole("region", { name: "내 페이지" });
  const previews = library.locator(".note-summary, .home-thumbnail, time");
  await expect(library.locator('[data-sidebar-page-id="page-1"]')).toHaveText(
    "페이지 1",
  );
  await expect(previews).toHaveCount(0);
  await library.getByRole("button", { name: "최근 페이지" }).click();
  const items = library.locator(".home-library-items button");
  await expect(items).toHaveCount(4);
  await expect(items.first()).toHaveText("기록 6");
  await expect(previews).toHaveCount(0);
  await library.getByRole("button", { name: "카드로 보기" }).click();
  await expect(items.first().locator(".note-summary")).toContainText(
    "본문 미리보기 6",
  );
  await library.getByRole("button", { name: /즐겨찾기 1/ }).click();
  await expect(items).toHaveCount(1);
  await expect(items).toContainText("기록 5");
  await library.getByRole("button", { name: "목록으로 보기" }).click();
  await expect(items).toHaveText("기록 5");
  await expect(previews).toHaveCount(0);
  await library.getByRole("button", { name: "최근 페이지" }).click();
  await expect(
    library.getByRole("button", { name: "카드로 보기" }),
  ).toBeVisible();
  await expect(items).toHaveCount(4);
  await library.getByRole("button", { name: "전체 보기" }).click();
  await expect(items).toHaveCount(6);
  await page.getByRole("button", { name: "메모 시작" }).click();
  await expect(documentEditor(page)).toBeFocused();
  await expect(documentEditor(page)).toContainText("HOME ORIGINAL");
  await items.filter({ hasText: "페이지 2" }).click();
  await expect(documentEditor(page)).toContainText("PAGE TWO ORIGINAL");
  expect(server.failures).toEqual([]);
});

test("notebook cards show each preview once, preserve cover position and keep titles accessible", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  const stamp = new Date().toISOString();
  server.folders.research = {
    id: "research",
    title: "인터뷰 자료실",
    parentId: null,
    order: 1,
    collapsed: false,
    createdAt: stamp,
    updatedAt: stamp,
  };
  const title = "긴 제목과 공백 없는 본문을 가진 첫 인터뷰 원문 기록";
  const note = makePage("interview", title, "미리보기내용".repeat(60));
  note.folderId = "research";
  note.favoritedAt = note.updatedAt = stamp;
  note.settings.cover = "calm-sail";
  note.settings.coverPosition = 73;
  server.pages[note.id] = note;
  const child = makePage("child", "하위 노트", "첫 문장입니다.");
  child.settings.cover = "none";
  child.parentId = note.id;
  child.favoritedAt = child.updatedAt;
  child.blocks.unshift({ type: "heading", content: child.title });
  server.pages[child.id] = child;
  const empty = makePage("empty", "", "");
  empty.settings.cover = "none";
  empty.favoritedAt = empty.updatedAt;
  server.pages[empty.id] = empty;
  await page.addInitScript(() =>
    localStorage.setItem("nodi:show-covers", "true"),
  );
  await page.goto("/?page=page-1");
  const library = page.getByRole("region", { name: "내 페이지" });
  await library.getByRole("button", { name: "즐겨찾기 3" }).click();
  await library.getByRole("button", { name: "카드로 보기" }).click();
  const card = library.getByRole("button", { name: title, exact: true });
  await expect(card.locator(".home-thumbnail")).toHaveCSS(
    "background-position",
    "50% 73%",
  );
  await expect(card.locator(".notebook-card-location")).toHaveText(
    "인터뷰 자료실",
  );
  await expect(card.locator("time")).toHaveText(/\d+:\d\d/);
  const childCard = library.getByRole("button", {
    name: child.title,
    exact: true,
  });
  await expect(childCard.locator(".notebook-card-location")).toHaveText(title);
  await expect(childCard.locator(".note-summary")).toHaveText("첫 문장입니다.");
  await expect(
    childCard.getByText("첫 문장입니다.", { exact: true }),
  ).toHaveCount(1);
  const blank = library.getByRole("button", { name: "제목 없음", exact: true });
  await expect(blank.locator(".page-glyph")).toHaveCount(1);
  await expect(blank.locator(".home-thumbnail, .note-summary")).toHaveCount(0);
  await card.hover();
  await expect(page.getByRole("tooltip")).toHaveText(title);
  await card.press("ArrowDown");
  await expect(childCard).toBeFocused();
  await expect(documentEditor(page)).toHaveText("PAGE ONE ORIGINAL");
  await childCard.press("Enter");
  await expect(documentEditor(page)).toContainText("첫 문장입니다.");
  await expect(childCard).toHaveAttribute("aria-current", "page");
  expect(server.failures).toEqual([]);
});

test("switching a long notebook between cards and list keeps the open note in view", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1100, height: 620 });
  const server = await mockWorkspace(page);
  for (let n = 1; n <= 20; n++) {
    const doc = makePage("note-" + n, "기록 " + n, "본문 " + n);
    doc.updatedAt = new Date(2026, 10, n).toISOString();
    server.pages[doc.id] = doc;
  }
  await page.goto("/?page=page-1");
  const library = page.getByRole("region", { name: "내 페이지" });
  await library.getByRole("button", { name: "최근 페이지" }).click();
  await library.getByRole("button", { name: "전체 보기" }).click();
  const note = library.getByRole("button", { name: "기록 5", exact: true });
  await note.click();
  await expect(documentEditor(page)).toContainText("본문 5");
  await library.getByRole("button", { name: "카드로 보기" }).click();
  await expect(note).toBeInViewport({ ratio: 0.99 });
  await expect(note.locator(".home-thumbnail")).toHaveCount(0);
  await expect(note.locator(".note-summary")).toHaveText("본문 5");
  await library.getByRole("button", { name: "목록으로 보기" }).click();
  await expect(note).toBeInViewport({ ratio: 0.99 });
  await expect(note).toHaveText("기록 5");
  expect(server.failures).toEqual([]);
});

test("folder headers expand inline and retain keyboard focus without changing the document", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  const stamp = new Date().toISOString();
  server.folders.notes = {
    id: "notes",
    title: "자료실",
    parentId: null,
    order: 1,
    collapsed: false,
    createdAt: stamp,
    updatedAt: stamp,
  };
  server.pages["page-2"].folderId = "notes";
  await page.goto("/?page=page-1");
  const folder = page.getByRole("button", { name: "자료실", exact: true });
  const child = page.locator('[data-sidebar-page-id="page-2"]');
  await expect(folder).toBeVisible();
  await expect(child).toHaveCount(0);
  const url = page.url();
  await folder.press("Space");
  await expect(folder).toHaveAttribute("aria-expanded", "true");
  await expect(folder).toBeFocused();
  await folder.press("ArrowRight");
  await expect(child).toBeFocused();
  await expect(child.locator(".note-name")).toHaveText("페이지 2");
  await expect(page.locator('[data-sidebar-page-id="page-1"]')).toBeVisible();
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  await expect(page).toHaveURL(url);
  await child.press("ArrowLeft");
  await expect(folder).toBeFocused();
  await folder.press("Enter");
  await expect(folder).toHaveAttribute("aria-expanded", "false");
  await expect(child).toHaveCount(0);
  await folder.press("Enter");
  await expect(child).toBeVisible();
  await child.click();
  await expect(documentEditor(page)).toContainText("PAGE TWO ORIGINAL");
  expect(server.failures).toEqual([]);
});

test("collapsing and reopening the sidebar keeps notebook text and the tab strip stable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 620 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const server = await mockWorkspace(page);
  for (let n = 0; n < 24; n++) {
    const doc = makePage(
      "note-" + n,
      "사이드바에서 확인할 긴 제목 " + n,
      "본문",
    );
    server.pages[doc.id] = doc;
  }
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");

  // The first frames after reopening used to wrap the title and search label.
  const { layouts, closing, opening } = await page.evaluate(async () => {
    await document.fonts.ready;
    const get = (selector: string) =>
      document.querySelector<HTMLElement>(selector)!;
    const sidebar = get(".sidebar");
    const tabs = get(".document-tabs");
    const list = get(".notebook .pages-section");
    list.scrollTop = 100;
    const labels = [
      ".notebook",
      ".notebook-head h2",
      ".search-trigger span",
      ".search-trigger kbd",
      ".note-name",
      ".library-compose",
    ].map(get);
    const layout = () => [
      list.scrollTop,
      ...labels.flatMap((el) => [el.offsetWidth, el.offsetHeight]),
    ];
    const layouts = [layout()];
    const track = async (selector: string) => {
      const positions = [Math.round(tabs.getBoundingClientRect().left)];
      get(selector).click();
      do {
        await new Promise(requestAnimationFrame);
        layouts.push(layout());
        positions.push(Math.round(tabs.getBoundingClientRect().left));
      } while (sidebar.getAnimations().length);
      return positions;
    };
    const closing = await track('[aria-label="사이드바 닫기"]');
    const opening = await track(".sidebar-reopen-button");
    return { layouts, closing, opening };
  });
  expect(layouts[0][0]).toBe(100);
  for (const frame of layouts) expect(frame).toEqual(layouts[0]);
  expect(closing[0]).toBeGreaterThan(closing.at(-1)!);
  expect(closing).toEqual([...closing].sort((a, b) => b - a));
  expect(opening).toEqual([...opening].sort((a, b) => a - b));
  expect(opening.at(-1)).toBe(closing[0]);
});

test("narrow navigation closes on dismissal and selecting the current page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 720 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mockWorkspace(page);
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  const open = page.getByRole("button", { name: "사이드바 열기" });
  const close = page.getByRole("button", { name: "사이드바 닫기" });
  const tabs = page.locator(".document-tabs");
  const tabBounds = await tabs.boundingBox();
  await open.click();
  await expect(close).toBeFocused();
  expect(await tabs.boundingBox()).toEqual(tabBounds);
  await page.keyboard.press("Escape");
  await expect(open).toBeVisible();
  await open.click();
  await page
    .locator(".sidebar-backdrop")
    .click({ position: { x: 328, y: 144 } });
  await expect(open).toBeVisible();
  await open.click();
  await page.locator('[data-sidebar-page-id="page-1"]').click();
  await expect(open).toBeVisible();
  await page.getByRole("button", { name: "공유", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "페이지 공유" })).toBeVisible();
});

test("cover changes update the active document and home thumbnail only", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  await page.getByRole("button", { name: "페이지 설정", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "페이지 설정" });
  await expect(panel.getByRole("tab", { name: "일반" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await panel.getByRole("tab", { name: "커버" }).click();
  const beach = panel.getByRole("button", { name: "바다", exact: true });
  await beach.hover();
  await expect(panel.locator(".cover-current .appearance-art")).toHaveCSS(
    "background-image",
    /thumbs\/beach\.webp/,
  );
  expect((await savedPages(page))["page-1"].settings.cover).toBe("paper");
  expect(server.writes.filter((w) => w.patch.settings)).toEqual([]);
  await beach.click();
  await expect(page.locator(".editor-stage .cover--beach")).toBeVisible();
  await expect(panel.getByRole("button", { name: "커버 제거" })).toBeVisible();
  await page.getByRole("button", { name: "페이지 설정 닫기" }).click();
  await page.getByRole("button", { name: "홈", exact: true }).click();
  await page.getByRole("button", { name: "최근 페이지" }).click();
  await page.getByRole("button", { name: "카드로 보기" }).click();
  const card = page
    .locator(".home-library-items button")
    .filter({ hasText: "페이지 1" });
  await expect(card.locator(".cover--beach")).toBeVisible();
  await expect.poll(() => server.pages["page-1"].settings.cover).toBe("beach");
  expect(server.pages["page-2"].settings.cover).toBe("paper");
  expect(server.failures).toEqual([]);
});

test("icon search in Korean and English updates only the selected note", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  const symbol = page.locator(".editor-stage .page-symbol");
  await symbol.click();
  const panel = page.getByRole("dialog", { name: "페이지 설정" });
  const search = panel.getByRole("textbox", { name: "아이콘 검색" });
  const rocket = panel.getByRole("button", { name: "로켓", exact: true });
  await search.fill("없는아이콘");
  await expect(rocket).toHaveCount(0);
  for (const query of ["로켓", "rocket"]) {
    await search.fill(query);
    await expect(rocket).toBeVisible();
  }
  await rocket.click();
  await panel.getByRole("button", { name: "페이지 설정 닫기" }).click();
  await expect(panel).toHaveCount(0);
  await expect(symbol).toHaveText("🚀");
  await openPage(page, "page-2", "PAGE TWO ORIGINAL");
  await expect(symbol).not.toHaveText("🚀");
  await openPage(page, "page-1", "PAGE ONE ORIGINAL");
  await expect(symbol).toHaveText("🚀");
  await expect(page.locator('[data-sidebar-page-id="page-1"]')).toContainText(
    "🚀",
  );
  await expect(page.locator(".document-tab[data-active=true]")).toContainText(
    "🚀",
  );
  await expect.poll(() => server.pages["page-1"].settings.icon).toBe("🚀");
  expect(server.pages["page-2"].settings.icon).toBe("📄");
  expect(server.failures).toEqual([]);
});

test("symbols keep their color on reload and can be reset", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  const symbol = page.locator(".editor-stage .page-symbol");
  const panel = page.getByRole("dialog", { name: "페이지 설정" });
  const choice = (name: string) =>
    panel.getByRole("button", { name, exact: true });
  await symbol.click();
  await choice("심볼").click();
  await choice("파랑").click();
  await choice("대화 댓글").click();
  await expect
    .poll(() => server.pages["page-1"].settings.icon)
    .toBe("line:comment:blue");
  await page.reload();
  await expect(symbol.locator("svg.page-line-glyph")).toHaveCSS(
    "color",
    "rgb(54, 95, 208)",
  );
  await symbol.click();
  await expect(choice("파랑")).toHaveAttribute("aria-pressed", "true");
  await choice("기본으로").click();
  await expect(symbol.locator("svg.page-glyph")).toBeVisible();
  await expect.poll(() => server.pages["page-1"].settings.icon).toBe("📄");
  expect(server.failures).toEqual([]);
});

test("keyboard cover previews and local visibility preserve the saved cover", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  await page.getByRole("button", { name: "페이지 설정", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "페이지 설정" });
  await panel.getByRole("tab", { name: "일반" }).press("End");
  await expect(panel.getByRole("tab", { name: "커버" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await panel
    .getByRole("button", { name: "하늘", exact: true })
    .press("ArrowRight");
  const sage = panel.getByRole("button", { name: "세이지", exact: true });
  await expect(sage).toBeFocused();
  await expect(panel.locator(".cover-caption")).toContainText(
    "세이지 미리보기",
  );
  expect(server.writes.filter((w) => w.patch.settings)).toEqual([]);
  await sage.press("Enter");
  const banner = page.locator(".editor-stage .cover--sage");
  await expect(banner).toHaveCSS("background-color", "rgb(166, 197, 179)");
  await expect.poll(() => server.pages["page-1"].settings.cover).toBe("sage");
  const visible = panel.getByRole("checkbox", {
    name: "이 브라우저에서 문서 커버 보기",
  });
  await visible.press("Space");
  await expect(banner).toHaveCount(0);
  await visible.press("Space");
  await expect(banner).toBeVisible();
  expect(server.pages["page-1"].settings.cover).toBe("sage");
  await panel.getByRole("button", { name: "커버 제거" }).click();
  await expect.poll(() => server.pages["page-1"].settings.cover).toBe("none");
  await expect(banner).toHaveCount(0);
  await expect(panel.locator(".cover-caption")).toHaveText("수평선 미리보기");
  expect(server.failures).toEqual([]);
});

test("a shared editor can choose an icon without owner lock controls", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  server.pages["page-1"].permission = "edit";
  server.pages["page-1"].ownerId = "another-owner";
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  await expect.poll(() => server.sockets.has("page-1")).toBe(true);
  await page.getByRole("button", { name: "페이지 설정", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "페이지 설정" });
  await expect(
    panel.getByRole("checkbox", { name: "페이지 잠금" }),
  ).toHaveCount(0);
  await panel.getByRole("button", { name: "아이콘 변경" }).click();
  await panel.getByRole("textbox", { name: "아이콘 검색" }).fill("rocket");
  await panel.getByRole("button", { name: "로켓", exact: true }).click();
  await expect.poll(() => server.pages["page-1"].settings.icon).toBe("🚀");
  expect(server.pages["page-1"].settings.lockPage).toBe(false);
  expect(server.failures).toEqual([]);
});

test("Escape closes a property menu before the settings drawer", async ({
  page,
}) => {
  await mockWorkspace(page);
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  await page.getByRole("button", { name: "페이지 설정", exact: true }).click();
  const drawer = page.getByRole("dialog", { name: "페이지 설정", exact: true });
  await drawer.getByRole("combobox", { name: "페이지 상태" }).click();
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(drawer).toBeVisible();
  await drawer.getByRole("button", { name: "페이지 날짜" }).click();
  await expect(page.locator(".shadcn-date-content")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".shadcn-date-content")).toHaveCount(0);
  await expect(drawer).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
});

test("cover visibility is local and page details collapse when switching documents", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  const doc = server.pages["page-1"];
  doc.settings.showProperties = true;
  doc.settings.cover = "ocean";
  server.pages["page-2"].settings.showProperties = true;
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  const status = page.getByRole("combobox", { name: "페이지 상태" });
  await expect(status).toBeHidden();
  await page.locator(".document-metadata summary").press("Enter");
  await expect(status).toBeVisible();
  const tools = page.getByRole("button", { name: "더 보기", exact: true });
  await tools.click();
  await page.getByRole("button", { name: "문서 커버 보기" }).click();
  await expect(page.locator(".cover--ocean")).toBeVisible();
  await page.locator('[data-sidebar-page-id="page-2"]').click();
  await expect(documentEditor(page)).toContainText("PAGE TWO ORIGINAL");
  await expect(status).toBeHidden();
  await expect(page.locator(".cover--paper")).toBeVisible();
  await tools.click();
  await page.getByRole("button", { name: "문서 커버 숨기기" }).click();
  await page.reload();
  await expect(documentEditor(page)).toContainText("PAGE TWO ORIGINAL");
  await expect(page.locator(".cover")).toHaveCount(0);
  expect(server.pages["page-1"].settings.cover).toBe("ocean");
  expect(server.pages["page-2"].settings.cover).toBe("paper");
  expect(server.writes.filter((w) => w.patch.settings)).toEqual([]);
});

test("sidebar favorites are accessible without repeating the page tree by default", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  server.pages["page-1"].favoritedAt = new Date().toISOString();
  await page.goto("/?page=page-2");
  await expect(documentEditor(page)).toContainText("PAGE TWO ORIGINAL");
  const favorites = page.getByRole("button", {
    name: "즐겨찾기 1",
    exact: true,
  });
  await expect(favorites).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("[data-sidebar-page-id]")).toHaveCount(2);
  await favorites.press("Space");
  await expect(page.locator("[data-sidebar-page-id]")).toHaveCount(0);
  await expect(favorites).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("region", { name: "내 페이지" })
    .getByRole("button", { name: "페이지 1" })
    .click();
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  await page.getByRole("button", { name: "페이지 아이콘 설정" }).click();
  await expect(page.getByRole("tab", { name: "아이콘" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(
    page.getByRole("textbox", { name: "아이콘 검색" }),
  ).toBeVisible();
});

test("a fresh guest note starts blank and typing survives a refresh", async ({
  page,
}) => {
  await page.route("**/api/**", (route) =>
    route.fulfill({
      status: 401,
      json: { error: { code: "INVALID_SESSION" } },
    }),
  );
  await page.goto("/");
  const editor = documentEditor(page);
  await expect(editor).toHaveText("");
  await expect(page.locator(".cover")).toHaveCount(0);
  await editor.click();
  await page.keyboard.insertText("첫 번째 기록");
  await expect(editor).toHaveText("첫 번째 기록");
  await page.keyboard.press("ControlOrMeta+s");
  await page.reload();
  await expect(editor).toHaveText("첫 번째 기록");
  await page.locator(".topbar").getByRole("button", { name: "저장됨" }).hover();
  await expect(page.getByRole("tooltip")).toContainText("이 브라우저에만 저장");
});

test("document tools open keyboard help and export the current document", async ({
  page,
}) => {
  await mockWorkspace(page);
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  await page
    .getByRole("button", { name: "더 보기", exact: true })
    .press("Enter");
  const tools = page.getByRole("dialog", { name: "문서 메뉴" });
  await tools.getByText("편집 도움말").press("Space");
  await expect(tools.getByText("블록 추가")).toBeVisible();
  const downloaded = page.waitForEvent("download");
  await tools.getByRole("button", { name: /내보내기/ }).click();
  const file = await downloaded;
  // WebKit on macOS can return a canonically decomposed Korean filename.
  expect(file.suggestedFilename().normalize("NFC")).toBe("페이지 1.json");
  const stream = await file.createReadStream();
  let contents = "";
  stream.setEncoding("utf8");
  for await (const chunk of stream) contents += chunk;
  const exported = JSON.parse(contents);
  expect(exported.title).toBe("페이지 1");
  expect(JSON.stringify(exported.blocks)).toContain("PAGE ONE ORIGINAL");
  await expect(tools).toBeHidden();
});

test("document tools animate both ways and respect reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await mockWorkspace(page);
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toHaveText("PAGE ONE ORIGINAL");
  const trigger = page.getByRole("button", { name: "더 보기", exact: true });
  const menu = page.getByRole("dialog", { name: "문서 메뉴" });
  const completed = await page.evaluateHandle(() => {
    const states: string[] = [];
    document.addEventListener(
      "animationend",
      (event) => {
        const el = event.target;
        if (el instanceof HTMLElement && el.matches(".document-tools")) {
          states.push(el.dataset.state!);
        }
      },
      true,
    );
    return states;
  });
  const expected: string[] = [];
  for (const close of [
    () => trigger.click(),
    () => page.keyboard.press("Escape"),
    () => documentEditor(page).click(),
  ]) {
    await trigger.click();
    expected.push("open");
    await expect.poll(() => completed.jsonValue()).toEqual(expected);
    await close();
    await expect(menu).toHaveCount(0);
    expected.push("closed");
    expect(await completed.jsonValue()).toEqual(expected);
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await trigger.click();
  await expect(menu).toHaveCSS("animation-name", "none");
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();
  expect(await completed.jsonValue()).toEqual(expected);
});

test("document tools expand and collapse editing help in place, respecting reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await mockWorkspace(page);
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toHaveText("PAGE ONE ORIGINAL");
  await page.getByRole("button", { name: "더 보기", exact: true }).click();
  const menu = page.getByRole("dialog", { name: "문서 메뉴" });
  const toggle = menu.getByRole("button", { name: "편집 도움말" });
  const content = menu.locator(".editing-tips-content");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toHaveAttribute(
    "aria-controls",
    await content.evaluate((el) => el.id),
  );
  await expect(content).toHaveCSS("height", "0px");
  const completed = await content.evaluateHandle((el) => {
    const expanded: boolean[] = [];
    el.addEventListener("transitionend", (event) => {
      if (
        event instanceof TransitionEvent &&
        event.target === el &&
        event.propertyName === "grid-template-rows"
      )
        expanded.push(el.getBoundingClientRect().height > 0);
    });
    return expanded;
  });
  await toggle.click();
  await expect.poll(() => completed.jsonValue()).toEqual([true]);
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await toggle.press("Space");
  await expect.poll(() => completed.jsonValue()).toEqual([true, false]);
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(menu).toBeVisible();

  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const expanded of [true, false]) {
    await toggle.click();
    expect(await content.evaluate((el) => el.getAnimations().length)).toBe(0);
    expect(
      await content.evaluate((el) => el.getBoundingClientRect().height > 0),
    ).toBe(expanded);
  }
  await expect(menu).toBeVisible();
});

test("switching and closing note tabs, then using history, keeps edits isolated", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  await page.goto("/?page=page-2");
  const editor = documentEditor(page);
  const tabs = page.getByRole("navigation", { name: "열린 노트" });
  await expect(editor).toContainText("PAGE TWO ORIGINAL");
  await editDocument(page, " 두 번째 기록");
  await page.locator('[data-sidebar-page-id="page-1"]').click();
  await expect(editor).toContainText("PAGE ONE ORIGINAL");
  await editDocument(page, " 첫 번째 기록");
  await tabs.getByRole("button", { name: "페이지 2 탭", exact: true }).click();
  await expect(editor).toContainText("두 번째 기록");
  await expect(editor).not.toContainText("첫 번째 기록");
  await tabs.getByRole("button", { name: "페이지 2 탭 닫기" }).click();
  await expect(editor).toContainText("첫 번째 기록");
  await expect(
    tabs.getByRole("button", { name: "페이지 2 탭", exact: true }),
  ).toHaveCount(0);
  await page.goBack();
  await expect(editor).toContainText("두 번째 기록");
  await expect(editor).not.toContainText("첫 번째 기록");
  await expect
    .poll(() => JSON.stringify(server.pages["page-2"].blocks))
    .toContain("두 번째 기록");
  await expect
    .poll(() => JSON.stringify(server.pages["page-1"].blocks))
    .toContain("첫 번째 기록");
  expect(JSON.stringify(server.pages["page-2"].blocks)).not.toContain(
    "첫 번째 기록",
  );
  expect(JSON.stringify(server.pages["page-1"].blocks)).not.toContain(
    "두 번째 기록",
  );
  expect(server.failures).toEqual([]);
});

test("save feedback keeps the header stable through an error and recovery", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const server = await mockWorkspace(page);
  let rejectSave = true;
  let releaseSave!: () => void;
  const pending = new Promise<void>((resolve) => {
    releaseSave = resolve;
  });
  await page.route("**/api/pages/page-1", async (route) => {
    if (route.request().method() !== "PATCH" || !rejectSave)
      return route.fallback();
    await pending;
    return route.fulfill({
      status: 503,
      json: {
        error: { code: "UNAVAILABLE", message: "잠시 후 다시 시도해 주세요" },
      },
    });
  });
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  const status = page.locator(".topbar").getByRole("status");
  const indicator = status.getByRole("button");
  const title = page.getByRole("textbox", { name: "페이지 제목", exact: true });
  await expect(status).toHaveText("저장됨");
  const check = indicator.locator(".save-check");
  await expect(check).toHaveCSS("opacity", "1");
  const drawn = await check.evaluateHandle((path) => {
    const completed: string[] = [];
    path.addEventListener("transitionend", (event) => {
      completed.push((event as TransitionEvent).propertyName);
    });
    return completed;
  });
  const bounds = await status.boundingBox();
  const next = await page.locator(".topbar .focus-trigger").boundingBox();
  expect(bounds).toMatchObject({ width: 32, height: 32, y: next!.y });
  expect(next!.x - bounds!.x - bounds!.width).toBeCloseTo(4, 1);
  try {
    await title.fill("프로젝트 회의");
    await expect(status).toHaveText("저장 중");
    await expect(check).toHaveCSS("opacity", "0");
    await expect(indicator.locator(".save-arrow")).toHaveCSS(
      "animation-name",
      "save-upload",
    );
    await expect(indicator.locator("svg")).toHaveCSS("animation-name", "none");
    expect(await status.boundingBox()).toEqual(bounds);
    await indicator.focus();
    await expect(page.getByRole("tooltip")).toContainText("저장하고 있어요");
  } finally {
    releaseSave();
  }
  await expect(status).toHaveText("저장 실패");
  await expect(indicator.locator(".save-alert")).toHaveCSS(
    "animation-name",
    "save-alert-pop",
  );
  expect(await drawn.jsonValue()).toEqual([]);
  expect(await status.boundingBox()).toEqual(bounds);
  await expect(indicator).toBeFocused();
  await expect(page.getByRole("tooltip")).toContainText("저장하지 못했어요");
  await page.keyboard.press("Escape");
  await expect(page.locator(".nodi-tooltip")).toHaveCount(0);

  rejectSave = false;
  await title.fill("프로젝트 회의록");
  await expect(status).toHaveText("저장됨");
  await expect.poll(() => drawn.jsonValue()).toContain("stroke-dashoffset");
  await expect(check).toHaveCSS("opacity", "1");
  await expect(indicator).toHaveCSS("color", "rgb(22, 130, 82)");
  expect(await status.boundingBox()).toEqual(bounds);
  expect(server.pages["page-1"].title).toBe("프로젝트 회의록");
  await indicator.hover();
  await expect(page.getByRole("tooltip")).toContainText("자동으로 저장");
  expect(server.failures).toEqual([]);
});

test("save feedback stays static with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mockWorkspace(page);
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toHaveText("PAGE ONE ORIGINAL");
  const status = page.locator(".topbar").getByRole("status");
  const title = page.getByRole("textbox", { name: "페이지 제목", exact: true });
  await title.fill("수정한 제목");
  await expect(status).toHaveText("저장 중");
  await expect(status.locator(".save-arrow")).toHaveCSS(
    "animation-name",
    "none",
  );
  await expect(status).toHaveText("저장됨");
  const check = status.locator(".save-check");
  await expect(check).toHaveCSS("stroke-dasharray", "none");
  await expect(check).toHaveCSS("opacity", "1");
});

test("focus mode, notebook collapse and mobile switching preserve the current editor", async ({
  page,
}) => {
  await mockWorkspace(page);
  await page.goto("/?page=page-1");
  const editor = documentEditor(page);
  await expect(editor).toContainText("PAGE ONE ORIGINAL");
  await editDocument(page, " 작성 중");
  await page.getByRole("button", { name: "집중 모드", exact: true }).click();
  await expect(page.locator(".sidebar")).toBeHidden();
  await expect(page.locator(".writing-toolbar")).toBeHidden();
  await expect(editor).toContainText("작성 중");
  await page.keyboard.press("Escape");
  await expect(page.locator(".writing-toolbar")).toBeVisible();
  await page.getByRole("button", { name: "사이드바 닫기" }).click();
  await expect(
    page.getByRole("navigation", { name: "바로가기" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "홈", exact: true }).click();
  await expect(editor).toContainText("HOME ORIGINAL");
  await page.setViewportSize({ width: 360, height: 740 });
  const tabs = page.getByRole("navigation", { name: "열린 노트" });
  const previous = tabs.getByRole("button", {
    name: "페이지 1 탭",
    exact: true,
  });
  await previous.click();
  await expect(editor).toContainText("작성 중");
  await expect(previous).toHaveAttribute("aria-current", "page");
  await previous.click();
  await expect(page.getByRole("dialog", { name: "열린 탭" })).toHaveCount(0);
});

test("workspace search shows the count above results and opens the previewed page", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toHaveText("PAGE ONE ORIGINAL");
  await page.getByRole("button", { name: /노트 검색/ }).click();
  const dialog = page.getByRole("dialog", { name: "워크스페이스 검색" });
  const input = dialog.getByRole("textbox", { name: "검색어" });
  const results = dialog.getByRole("listbox");
  const summary = dialog.getByRole("status");
  const preview = dialog.getByLabel("선택한 페이지 미리보기");
  await input.fill("PAGE");
  await expect(dialog.locator(".workspace-search-header")).not.toContainText(
    /결과|건/,
  );
  await expect(summary.getByRole("heading")).toHaveText("검색 결과 2건");
  await expect(results.getByRole("option")).toHaveCount(2);
  await expect(preview.locator("button, footer")).toHaveCount(0);
  await expect(preview).toContainText("PAGE ONE ORIGINAL");
  await input.press("ArrowDown");
  await expect(preview).toContainText("PAGE TWO ORIGINAL");
  await input.press("ArrowUp");
  await expect(preview).toContainText("PAGE ONE ORIGINAL");
  await input.fill("TWO");
  await expect(summary.getByRole("heading")).toHaveText("검색 결과 1건");
  await input.fill("일치하지 않는 검색어");
  await expect(results).toContainText("검색 결과가 없어요");
  await expect(preview).toHaveCount(0);
  await dialog.getByRole("button", { name: "검색어 지우기" }).click();
  await expect(input).toBeFocused();
  await expect(summary).toBeEmpty();
  await input.fill("TWO");
  await expect(summary.getByRole("heading")).toHaveText("검색 결과 1건");
  await results.getByRole("option").click();
  await expect(dialog).toBeHidden();
  await expect(documentEditor(page)).toHaveText("PAGE TWO ORIGINAL");
  expect(server.failures).toEqual([]);
});

test("workspace search keeps the total in view while scrolling capped results", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  for (let n = 1; n <= 81; n++) {
    const doc = makePage(`note-${n}`, `회의록 ${n}`, "본문");
    server.pages[doc.id] = doc;
  }
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toHaveText("PAGE ONE ORIGINAL");
  await page.getByRole("button", { name: /노트 검색/ }).click();
  const dialog = page.getByRole("dialog", { name: "워크스페이스 검색" });
  const input = dialog.getByRole("textbox", { name: "검색어" });
  await input.fill("회의록");
  const heading = dialog.getByRole("heading");
  await expect(heading).toHaveText("검색 결과 81건 중 80건 표시");
  const options = dialog.getByRole("option");
  await expect(options).toHaveCount(80);
  await input.press("ArrowUp");
  await expect(options.last()).toBeInViewport();
  await expect(heading).toBeInViewport();
  expect(server.failures).toEqual([]);
});

test("guest search opens locally and the writing toolbar preserves text across block changes", async ({
  page,
}) => {
  await page.route("**/api/**", (route) =>
    route.fulfill({
      status: 401,
      json: { error: { code: "INVALID_SESSION" } },
    }),
  );
  await page.goto("/");
  const editor = documentEditor(page);
  await editor.click();
  await page.keyboard.insertText("로컬 작업 기록");
  const toolbar = page.getByRole("toolbar", { name: "본문 서식" });
  await toolbar
    .getByRole("button", { name: "할 일 목록", exact: true })
    .click();
  await expect(
    editor.locator('[data-content-type="checkListItem"]'),
  ).toHaveText("로컬 작업 기록");
  await toolbar.getByRole("button", { name: /블록 유형/ }).click();
  await page
    .getByRole("dialog", { name: "블록 유형" })
    .getByRole("button", { name: "제목 2", exact: true })
    .click();
  await expect(editor.locator("h2")).toHaveText("로컬 작업 기록");
  await page.getByRole("button", { name: /노트 검색/ }).click();
  await page.locator(".workspace-search-input").fill("로컬 작업 기록");
  await expect(page.getByRole("dialog")).toContainText("내 메모");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(editor.locator("h2")).toHaveText("로컬 작업 기록");
});

test("narrowing the notebook keeps every tab in a scrollable strip with directional fades", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  for (let n = 3; n <= 7; n++)
    server.pages["page-" + n] = makePage(
      "page-" + n,
      "매우 긴 노트 이름과 제목 " + n,
      "내용 " + n,
    );
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  for (let n = 2; n <= 7; n++) {
    await page.locator('[data-sidebar-page-id="page-' + n + '"]').click();
  }
  await expect(documentEditor(page)).toContainText("내용 7");
  await page.setViewportSize({ width: 851, height: 730 });
  const tabs = page.getByRole("navigation", { name: "열린 노트" });
  const strip = tabs.locator(".document-tab-strip");
  const active = strip.locator(".document-tab[data-active=true]");
  const first = strip.getByRole("button", { name: "페이지 1 탭", exact: true });
  const add = tabs.getByRole("button", { name: "새 노트 탭 만들기" });
  await expect(tabs.getByRole("button", { name: "열린 탭 보기" })).toHaveCount(
    0,
  );
  await expect(strip.locator(".document-tab")).toHaveCount(8);
  await expect(active).toHaveText("매우 긴 노트 이름과 제목 7");
  await expect(active).toBeInViewport({ ratio: 0.99 });
  await expect(first).not.toBeInViewport();
  await expect(strip).toHaveAttribute("data-fade-left", "true");
  await expect(strip).not.toHaveAttribute("data-fade-right", "true");
  await expect(strip).toHaveCSS("mask-image", /linear-gradient/);
  await expect(add).toBeInViewport({ ratio: 0.99 });

  await strip.hover();
  await page.mouse.wheel(0, -120);
  await expect(strip).toHaveAttribute("data-fade-right", "true");
  await expect(strip).toHaveAttribute("data-fade-left", "true");
  await expect(documentEditor(page)).toContainText("내용 7");
  await strip.evaluate((el) => el.scrollTo({ left: 0 }));
  await expect(strip).not.toHaveAttribute("data-fade-left", "true");
  await expect(strip).toHaveAttribute("data-fade-right", "true");
  await expect(first).toBeInViewport({ ratio: 0.99 });
  await first.click();
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  await expect(active).toBeInViewport({ ratio: 0.99 });

  await add.click();
  await expect(active).toHaveText("제목 없음");
  await expect(active).toBeInViewport({ ratio: 0.99 });
  await tabs.getByRole("button", { name: "제목 없음 탭 닫기" }).click();
  await expect(documentEditor(page)).toContainText("내용 7");
  await expect(active).toBeInViewport({ ratio: 0.99 });
  await page.setViewportSize({ width: 2400, height: 800 });
  await expect(strip).not.toHaveAttribute("data-fade-left", "true");
  await expect(strip).not.toHaveAttribute("data-fade-right", "true");
  await expect(strip).toHaveCSS("mask-image", "none");
  await expect(first).toBeInViewport({ ratio: 0.99 });
  expect(server.failures).toEqual([]);
});

function seedNestedFolders(server: Awaited<ReturnType<typeof mockWorkspace>>) {
  const now = new Date().toISOString();
  for (const [id, title, parentId] of [
    ["project", "프로젝트", null],
    ["research", "리서치", "project"],
    ["interview", "인터뷰", "research"],
  ] as const) {
    server.folders[id] = {
      id,
      title,
      parentId,
      order: 2,
      collapsed: false,
      createdAt: now,
      updatedAt: now,
    };
  }
  server.pages["page-2"].folderId = "interview";
}

test("smaller text and full width remain independent per-page choices", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  await page.setViewportSize({ width: 1440, height: 850 });
  await page.goto("/?page=page-1");
  const editor = documentEditor(page);
  const width = () =>
    page.locator(".note-page").evaluate((el) => el.clientWidth);
  await expect(editor).toContainText("PAGE ONE ORIGINAL");
  await expect(editor.locator("p").first()).toHaveCSS("font-size", "15px");
  const initial = await width();
  await page.getByRole("button", { name: "페이지 설정", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "페이지 설정" });
  await panel.getByRole("button", { name: "작게", exact: true }).click();
  await panel.getByRole("button", { name: "전체 너비", exact: true }).click();
  await page.getByRole("button", { name: "페이지 설정 닫기" }).click();
  await expect(editor.locator("p").first()).toHaveCSS("font-size", "14px");
  await expect.poll(width).toBeGreaterThan(initial);
  await page.locator('[data-sidebar-page-id="page-2"]').click();
  await expect(editor).toContainText("PAGE TWO ORIGINAL");
  await expect(editor.locator("p").first()).toHaveCSS("font-size", "15px");
  await expect.poll(width).toBe(initial);
  expect(server.failures).toEqual([]);
});

test("nested folder history preserves focus, long titles, drafts and the active path", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  seedNestedFolders(server);
  const title = "모바일 첫 사용 경험에 관한 심층 인터뷰 결과 보고서";
  server.pages["page-2"].title = title;
  server.folders.research.collapsed = true;
  await page.goto("/?page=page-1");
  const project = page.locator("[data-sidebar-folder-row-id=project]");
  await expect(project).toBeVisible();
  await editDocument(page, " pending");
  const url = page.url();
  await expect(project.locator(".folder-count")).toHaveText("1");
  await project.press("ArrowRight");
  await project.press("ArrowDown");
  await expect(
    page.locator("[data-sidebar-folder-row-id=research]"),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowRight");
  await expect(
    page.locator("[data-sidebar-folder-row-id=interview]"),
  ).toBeFocused();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowDown");
  const child = page.locator('[data-sidebar-page-id="page-2"]');
  await expect(child).toBeFocused();
  await expect(page.getByRole("tooltip")).toHaveText(title);
  await expect(documentEditor(page)).toHaveText("PAGE ONE ORIGINAL pending");
  expect(page.url()).toBe(url);
  await child.click();
  await expect(documentEditor(page)).toHaveText("PAGE TWO ORIGINAL");
  await expect(child).toHaveAttribute("aria-current", "page");
  await project.click();
  await expect(child).toHaveCount(0);
  await expect(
    page.locator("[data-sidebar-folder-id=project]"),
  ).toHaveAttribute("data-active-path", "true");
  await project.click();
  await expect(child).toBeVisible();
  await expect(
    page.locator("[data-sidebar-folder-row-id=research]"),
  ).toHaveAttribute("aria-expanded", "true");
  await expect(child).toHaveText(title);
  await expect(project.locator(".folder-count")).toBeHidden();
  const rows = [
    page.locator('[data-sidebar-page-id="page-1"]'),
    project,
    page.locator("[data-sidebar-folder-row-id=research]"),
    page.locator("[data-sidebar-folder-row-id=interview]"),
    child,
  ];
  const positions = await Promise.all(
    rows.map((row) =>
      row.evaluate((node) => {
        const { left, width, height } = node.getBoundingClientRect();
        const titleX = node
          .querySelector(".note-name")!
          .getBoundingClientRect().left;
        return { bounds: { left, width, height }, titleX };
      }),
    ),
  );
  for (const { bounds } of positions)
    expect(bounds).toEqual(positions[0].bounds);
  const [rootX, projectX, researchX, interviewX, childX] = positions.map(
    (row) => row.titleX,
  );
  const indent = researchX - projectX;
  expect(rootX).toBe(projectX);
  expect(indent).toBeGreaterThan(0);
  expect(indent).toBeLessThanOrEqual(16);
  expect(interviewX - researchX).toBe(indent);
  expect(childX - interviewX).toBe(indent);
  const group = page.locator("[data-sidebar-folder-id=project]");
  await expect(group).toHaveCSS("box-shadow", "none");
  await expect(group).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await page.goBack();
  await expect(documentEditor(page)).toHaveText("PAGE ONE ORIGINAL pending");
  expect(server.folders.research.collapsed).toBe(true);
  expect(server.failures).toEqual([]);
});

test("folder rows never flash back to full height on close or disappear on a quick reopen", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  seedNestedFolders(server);
  await page.goto("/?page=page-2");
  const group = page.locator("[data-sidebar-folder-id=project]");
  const row = group.locator("[data-sidebar-folder-row-id=project]");
  const child = group.locator('[data-sidebar-page-id="page-2"]');
  await expect(child).toBeInViewport();
  await expect
    .poll(() =>
      group.evaluate((el) => el.getAnimations({ subtree: true }).length),
    )
    .toBe(0);

  // Sample through removal, including the frame between transition end and
  // React unmounting the rows. Checking the final height alone misses a flash.
  const heights = await row.evaluate(async (header) => {
    const group = header.parentElement!;
    const height = () => group.getBoundingClientRect().height;
    const values = [height()];
    header.click();
    do {
      await new Promise(requestAnimationFrame);
      values.push(height());
    } while (group.querySelector("[data-sidebar-page-id]"));
    return values;
  });
  expect(heights.at(-1)).toBe((await row.boundingBox())!.height);
  expect(heights).toEqual([...heights].sort((a, b) => b - a));
  await expect(row.locator(".folder-glyph")).not.toHaveAttribute("data-open");

  await row.click();
  await expect
    .poll(async () => (await group.boundingBox())!.height)
    .toBe(heights[0]);
  await row.evaluate(async (header) => {
    header.click();
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    header.click();
  });
  await expect(row.locator(".folder-glyph")).toHaveAttribute(
    "data-open",
    "true",
  );
  await expect(child).toBeInViewport();
  await expect
    .poll(async () => (await group.boundingBox())!.height)
    .toBe(heights[0]);
  await expect(child).toHaveAttribute("aria-current", "page");
  expect(server.failures).toEqual([]);
});

test("folder menus use document popover motion and keep their contents until exit", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const server = await mockWorkspace(page);
  seedNestedFolders(server);
  await page.goto("/?page=page-1");
  const row = page.locator("[data-sidebar-folder-row-id=project]");
  await expect(row).toBeVisible();
  const events = await page.evaluateHandle(() => {
    const log: { motion: string; height: number; text: string }[] = [];
    document.addEventListener(
      "animationend",
      (event) => {
        const el = event.target;
        if (
          !(el instanceof HTMLElement) ||
          !el.matches(".document-tools, .folder-jump, .sidebar-item-context")
        )
          return;
        const css = getComputedStyle(el);
        log.push({
          motion: [
            el.dataset.state,
            event.animationName,
            event.elapsedTime,
            css.animationTimingFunction,
            css.pointerEvents,
          ].join(" "),
          height: el.offsetHeight,
          text: el.textContent ?? "",
        });
      },
      true,
    );
    return log;
  });
  const triggers = [
    page.getByRole("button", { name: "더 보기", exact: true }),
    page.getByRole("button", { name: "폴더 바로가기" }),
    page.locator(
      "[data-sidebar-folder-id=project] > .folder-tools .folder-actions",
    ),
  ];
  const menus = [".document-tools", ".folder-jump", ".sidebar-item-context"];
  for (const [index, trigger] of triggers.entries()) {
    if (index === 2) await row.hover();
    await trigger.click();
    const menu = page.locator(menus[index]);
    await expect
      .poll(async () => (await events.jsonValue()).length)
      .toBe(2 * index + 1);
    if (index === 1) {
      await menu.locator("[data-jump-folder-id=project]").click();
    } else if (index === 2) {
      await expect(menu).not.toContainText("내부 페이지와 폴더");
      await menu.getByRole("menuitem", { name: "폴더 접기" }).click();
    } else {
      await page.keyboard.press("Escape");
    }
    await expect(menu).toHaveCount(0);
    if (index === 1) await expect(row).toBeFocused();
  }
  const log = await events.jsonValue();
  expect(log).toHaveLength(6);
  for (const index of [2, 4]) {
    expect(log[index].motion).toBe(log[0].motion);
    expect(log[index + 1]).toEqual({ ...log[index], motion: log[1].motion });
  }
  // Reopen during exit, before the old content has been removed.
  for (const index of [1, 2]) {
    if (index === 2) await row.hover();
    const trigger = triggers[index];
    const menu = page.locator(menus[index]);
    await trigger.click();
    await menu.evaluate((el) =>
      Promise.all(el.getAnimations().map((a) => a.finished)),
    );
    await trigger.evaluate(async (button: HTMLButtonElement) => {
      button.click();
      await new Promise(requestAnimationFrame);
      button.click();
    });
    await expect(menu).toHaveAttribute("data-state", "open");
    await expect(menu.locator("button").first()).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const index of [1, 2]) {
    if (index === 2) await row.hover();
    await triggers[index].click();
    await expect(page.locator(menus[index])).toHaveCSS(
      "animation-name",
      "none",
    );
    await page.keyboard.press("Escape");
    await expect(page.locator(menus[index])).toHaveCount(0);
    await expect(triggers[index]).toBeFocused();
  }
  expect(server.failures).toEqual([]);
});

test("folder actions dismiss on editor whitespace and let the same click place the caret", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  seedNestedFolders(server);
  // Leave the start of the paragraph clear of the open folder menu.
  await page.setViewportSize({ width: 1680, height: 900 });
  await page.goto("/?page=page-1");
  const editor = documentEditor(page);
  await expect(editor).toContainText("PAGE ONE ORIGINAL");
  const row = page.locator("[data-sidebar-folder-row-id=project]");
  const trigger = page.locator(
    "[data-sidebar-folder-id=project] > .folder-tools .folder-actions",
  );
  const menu = page.getByRole("menu", { name: "프로젝트 폴더 메뉴" });
  const openMenu = async () => {
    await row.hover();
    await trigger.click();
    await expect(menu).toBeVisible();
  };

  await openMenu();
  await page.locator(".block-selection-gutter.is-right").click();
  await expect(menu).toHaveCount(0);
  await expect(trigger).toHaveAttribute("aria-expanded", "false");

  await openMenu();
  await editor
    .locator("p")
    .first()
    .click({ position: { x: 1, y: 10 } });
  await expect(menu).toHaveCount(0);
  await expect(editor).toBeFocused();
  await page.keyboard.insertText("추가 ");
  await expect(editor).toHaveText("추가 PAGE ONE ORIGINAL");
  expect(server.failures).toEqual([]);
});

test("the folder actions menu keeps keyboard navigation in the library", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  seedNestedFolders(server);
  await page.goto("/?page=page-1");
  const row = page.locator("[data-sidebar-folder-row-id=project]");
  await row.press("Tab");
  await expect(
    page.locator(
      "[data-sidebar-folder-id=project] > .folder-tools .folder-add",
    ),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  const trigger = page.locator(
    "[data-sidebar-folder-id=project] .folder-actions",
  );
  await expect(trigger).toBeFocused();
  await trigger.press("Enter");
  const menu = page.getByRole("menu", { name: "프로젝트 폴더 메뉴" });
  await expect(
    menu.getByRole("menuitem", { name: "이 폴더에 페이지 추가" }),
  ).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(
    menu.getByRole("menuitem", { name: "하위 폴더 추가" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(documentEditor(page)).toHaveText("PAGE ONE ORIGINAL");
  expect(server.failures).toEqual([]);
});

test("long folder names stay on one line and the path shows the complete name", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  seedNestedFolders(server);
  const title =
    "모바일 서비스 사용자 인터뷰 기록과 신규 기능 제안 및 개선 사항";
  server.folders.project.title = title;
  await page.goto("/?page=page-1");
  const project = page.locator("[data-sidebar-folder-row-id=project]");
  await expect(project).toBeVisible();
  expect((await project.boundingBox())!.height).toBeLessThanOrEqual(44);
  const label = project.locator(".note-name");
  expect(await label.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(
    true,
  );
  await project.focus();
  await expect(page.getByRole("tooltip")).toHaveText(title);
  await project.press("Enter");
  await page.getByRole("button", { name: "폴더 바로가기" }).click();
  const fullName = page.locator("[data-jump-folder-id=project] > span");
  await expect(fullName).toHaveText(title);
  expect(
    await fullName.evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  expect(server.failures).toEqual([]);
});

test("folder creation, inline naming and the empty group action respect the selected folder", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  seedNestedFolders(server);
  await page.goto("/?page=page-1");
  await page.locator("[data-sidebar-folder-row-id=project]").hover();
  await page
    .locator("[data-sidebar-folder-id=project] .folder-actions")
    .click();
  await page.getByRole("menuitem", { name: "하위 폴더 추가" }).click();
  const input = page.getByRole("textbox", { name: "폴더 이름" });
  await expect(input).toBeFocused();
  await input.fill("기록 보관소");
  await input.press("Enter");
  const newFolder = page.getByRole("button", {
    name: "기록 보관소",
    exact: true,
  });
  await newFolder.click();
  await expect(page.locator(".empty-folder-action")).toBeVisible();
  await page.locator(".empty-folder-action").click();
  await expect(
    page.locator("[data-sidebar-page-id][aria-current=page]"),
  ).toHaveAccessibleName("제목 없음");
  await expect
    .poll(() => {
      const folder = Object.values(server.folders).find(
        (f) => f.title === "기록 보관소",
      );
      return (
        folder?.parentId === "project" &&
        Object.values(server.pages).some((doc) => doc.folderId === folder.id)
      );
    })
    .toBe(true);
  expect(server.failures).toEqual([]);
});

test("a nested folder can be opened directly, with global filters and the depth limit intact", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  seedNestedFolders(server);
  server.pages["page-2"].favoritedAt = new Date().toISOString();
  await page.goto("/?page=page-2");
  const leaf = page.locator("[data-sidebar-folder-row-id=interview]");
  await expect(leaf).toHaveAttribute("aria-expanded", "true");
  await leaf.click({ button: "right" });
  await expect(
    page.getByRole("menuitem", { name: /하위 폴더 추가/ }),
  ).toBeDisabled();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /즐겨찾기 1/ }).click();
  await expect(page.locator(".home-library-items .nav-item")).toHaveCount(1);
  await page.getByRole("button", { name: "전체 페이지", exact: true }).click();
  await expect(
    page.locator("[data-sidebar-folder-row-id=project]"),
  ).toBeVisible();
  await expect(leaf).toHaveAttribute("aria-expanded", "true");
  await expect(documentEditor(page)).toHaveText("PAGE TWO ORIGINAL");
  expect(server.failures).toEqual([]);
});

test("the move menu can send a page directly to a nested folder without switching documents", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  seedNestedFolders(server);
  await page.goto("/?page=page-1");
  const note = page.locator('[data-sidebar-page-id="page-1"]');
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  const url = page.url();
  await note.click({ button: "right" });
  await page
    .getByRole("menuitem", { name: "프로젝트 / 리서치 / 인터뷰", exact: true })
    .click();
  await expect.poll(() => server.pages["page-1"].folderId).toBe("interview");
  await expect(
    page.locator(
      '[data-folder-scope=interview] > [data-sidebar-page-id="page-1"]',
    ),
  ).toBeVisible();
  await expect(
    page.locator("[data-sidebar-folder-id=project]"),
  ).toHaveAttribute("data-active-path", "true");
  await expect(page).toHaveURL(url);
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  await page.reload();
  await expect(
    page.locator("[data-sidebar-folder-row-id=interview]"),
  ).toHaveAttribute("aria-expanded", "true");
  await expect(note).toHaveAttribute("aria-current", "page");
  expect(server.failures).toEqual([]);
});

test("dragging into and back out of a folder moves the intended page and folder", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  seedNestedFolders(server);
  server.folders.sibling = {
    ...server.folders.project,
    id: "sibling",
    title: "기타",
    order: 3,
  };
  await page.goto("/?page=page-1");
  const project = page.locator("[data-sidebar-folder-row-id=project]");
  const sibling = page.locator("[data-sidebar-folder-row-id=sibling]");
  const note = page.locator('[data-sidebar-page-id="page-1"]');
  const root = page.locator("[data-folder-up-target]");
  const drag = async (from: typeof note, to: typeof note, fraction = 0.5) => {
    await expect(from).toBeVisible();
    await expect(to).toBeVisible();
    const a = (await from.boundingBox())!;
    const b = (await to.boundingBox())!;
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height * fraction, {
      steps: 8,
    });
    await page.mouse.up();
  };
  await drag(sibling, project, 0.1);
  await expect
    .poll(() => server.folders.sibling.order < server.folders.project.order)
    .toBe(true);
  expect(server.folders.sibling.parentId).toBeNull();
  await drag(sibling, project);
  await expect.poll(() => server.folders.sibling.parentId).toBe("project");
  await drag(note, project);
  await expect.poll(() => server.pages["page-1"].folderId).toBe("project");
  await expect(project).toHaveAttribute("aria-expanded", "true");
  await expect(sibling).toBeVisible();
  await expect
    .poll(() =>
      project.evaluate(
        (el) => el.parentElement!.getAnimations({ subtree: true }).length,
      ),
    )
    .toBe(0);
  await drag(sibling, root);
  await expect.poll(() => server.folders.sibling.parentId).toBeNull();
  await sibling.click();
  await expect(
    page.locator("[data-folder-scope=sibling] .empty-folder-action"),
  ).toBeVisible();
  await drag(note, sibling);
  await expect.poll(() => server.pages["page-1"].folderId).toBe("sibling");
  await expect(
    page.locator(
      '[data-folder-scope=sibling] > [data-sidebar-page-id="page-1"]',
    ),
  ).toBeVisible();
  await drag(note, root);
  await expect.poll(() => server.pages["page-1"].folderId).toBeNull();
  await expect(project).toHaveAttribute("aria-expanded", "true");
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  expect(server.failures).toEqual([]);
});

test("nested folder scrolling restores the parent position without horizontal drift", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  seedNestedFolders(server);
  for (let i = 0; i < 16; i++) {
    const id = "note-" + i;
    server.pages[id] = {
      ...makePage(id, "인터뷰 기록 " + i, "본문"),
      order: i + 3,
    };
  }
  server.folders.project.order = 32;
  await page.setViewportSize({ width: 1024, height: 680 });
  await page.goto("/?page=page-1");
  const list = page.locator(".pages-section");
  const project = page.locator("[data-sidebar-folder-row-id=project]");
  const scroll = page.locator(".notebook .sidebar-scrollbar-thumb");
  await expect(scroll).toBeVisible();
  await project.scrollIntoViewIfNeeded();
  const y = await list.evaluate((el) => el.scrollTop);
  expect(y).toBeGreaterThan(0);
  const x = (await project.boundingBox())!.x;
  await project.click();
  await expect(
    page.locator("[data-sidebar-folder-row-id=research]"),
  ).toBeInViewport();
  await project.click();
  await expect(
    page.locator("[data-sidebar-folder-row-id=research]"),
  ).toHaveCount(0);
  await expect(scroll).toBeVisible();
  await expect.poll(async () => (await project.boundingBox())!.x).toEqual(x);
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toEqual(y);
  expect(server.failures).toEqual([]);
});

test("multiple folders stay expanded while switching pages and can be closed independently", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  seedNestedFolders(server);
  server.folders.archive = {
    ...server.folders.project,
    id: "archive",
    title: "기록 보관소",
    order: 3,
  };
  server.pages["page-1"].folderId = "archive";
  await page.goto("/?page=page-1");
  const project = page.locator("[data-sidebar-folder-row-id=project]");
  const archive = page.locator("[data-sidebar-folder-row-id=archive]");
  const first = page.locator('[data-sidebar-page-id="page-1"]');
  const second = page.locator('[data-sidebar-page-id="page-2"]');
  await expect(archive).toHaveAttribute("aria-expanded", "true");
  await editDocument(page, " draft");
  const jump = page.getByRole("button", { name: "폴더 바로가기" });
  await jump.click();
  await page
    .getByRole("button", { name: "프로젝트 / 리서치 / 인터뷰", exact: true })
    .click();
  await expect(
    page.locator("[data-sidebar-folder-row-id=interview]"),
  ).toBeFocused();
  await expect(project).toHaveAttribute("aria-expanded", "true");
  await expect(first).toBeVisible();
  await expect(second).toBeVisible();
  await expect(documentEditor(page)).toHaveText("PAGE ONE ORIGINAL draft");
  await second.click();
  await expect(documentEditor(page)).toHaveText("PAGE TWO ORIGINAL");
  await first.click();
  await expect(documentEditor(page)).toHaveText("PAGE ONE ORIGINAL draft");
  await expect(second).toBeVisible();
  await archive.click();
  await expect(first).toHaveCount(0);
  await expect(second).toBeVisible();
  await archive.click();
  await expect(first).toBeVisible();
  await jump.click();
  await page.getByRole("button", { name: "모두 접기" }).click();
  await expect(first).toHaveCount(0);
  await expect(second).toHaveCount(0);
  await expect(archive).toBeVisible();
  await expect(project).toBeVisible();
  await expect(documentEditor(page)).toHaveText("PAGE ONE ORIGINAL draft");
  expect(server.failures).toEqual([]);
});

test("folder shortcuts find a deeply nested group below the fold and leave the editor alone", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  seedNestedFolders(server);
  for (let i = 0; i < 20; i++) {
    const id = "collection-" + i;
    server.folders[id] = {
      ...server.folders.project,
      id,
      title: "폴더 " + i,
      order: i + 2,
    };
  }
  server.folders.project.order = 50;
  await page.setViewportSize({ width: 1060, height: 590 });
  await page.goto("/?page=page-1");
  const jump = page.getByRole("button", { name: "폴더 바로가기" });
  await jump.click();
  const search = page.getByRole("textbox", { name: "폴더 검색" });
  await search.fill("인터뷰");
  await search.press("Enter");
  const leaf = page.locator("[data-sidebar-folder-row-id=interview]");
  await expect(leaf).toBeFocused();
  await expect(leaf).toBeInViewport();
  await expect(
    page.locator('[data-sidebar-page-id="page-2"]'),
  ).toBeInViewport();
  await expect(documentEditor(page)).toHaveText("PAGE ONE ORIGINAL");
  expect(server.failures).toEqual([]);
});

test("folder quick add and global compose have unambiguous destinations with multiple groups open", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  seedNestedFolders(server);
  await page.goto("/?page=page-2");
  const parent = page.locator("[data-sidebar-folder-row-id=project]");
  await parent.hover();
  await page
    .locator("[data-sidebar-folder-id=project] > .folder-tools .folder-add")
    .click();
  await expect(
    page.locator("[data-folder-scope=project] > [aria-current=page]"),
  ).toHaveAccessibleName("제목 없음");
  await expect
    .poll(
      () =>
        Object.values(server.pages).filter((p) => p.folderId === "project")
          .length,
    )
    .toBe(1);
  await page.locator(".library-compose").click();
  await expect(
    page.locator('[data-folder-scope=""] > [aria-current=page]'),
  ).toHaveAccessibleName("제목 없음");
  await expect
    .poll(
      () =>
        Object.values(server.pages).filter(
          (p) => !p.folderId && p.title === "제목 없음",
        ).length,
    )
    .toBe(1);
  await expect(page.locator('[data-sidebar-page-id="page-2"]')).toBeVisible();
  expect(server.failures).toEqual([]);
});
