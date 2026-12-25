import { expect, test, type Locator, type Page } from "@playwright/test";
import { documentEditor, mockWorkspace } from "./workspace-fixture";

async function openNote(page: Page) {
  const server = await mockWorkspace(page);
  const doc = server.pages["page-1"];
  doc.settings.cover = "none";
  doc.blocks = [
    {
      id: "first",
      type: "heading",
      props: { level: 1 },
      content: "첫 번째 제목",
    },
    {
      id: "body",
      type: "paragraph",
      content: "문장에서 일부를 선택해 봅니다.",
    },
    {
      id: "wrapped",
      type: "heading",
      props: { level: 2 },
      content:
        "폭이 좁은 화면에서도 두 줄로 표시되는 제목의 첫 줄에 도구가 맞아야 합니다.",
    },
    { id: "empty", type: "heading", props: { level: 3 }, content: "" },
    { id: "last", type: "paragraph", content: "마지막 문장" },
  ];
  await page.goto("/?page=page-1");
  const editor = documentEditor(page);
  await expect(editor).toContainText("마지막 문장");
  await page.evaluate(() => document.fonts.ready);
  return { editor, server };
}

async function checkFirstLine(line: Locator) {
  // Re-hover if the initial page snapshot replaced the block during loading.
  await expect(async () => {
    // An empty heading has zero width. Its placeholder belongs to the wrapper.
    const { x, y } = await line.evaluate((el) =>
      el.getBoundingClientRect().toJSON(),
    );
    await line.page().mouse.move(x + 3, y + 8);
    await line.page().mouse.move(x + 6, y + 10);
    const offsets = await line.evaluate((node) => {
      const center =
        node.getBoundingClientRect().top +
        parseFloat(getComputedStyle(node).lineHeight) / 2;
      return Array.from(
        document.querySelectorAll(".editor-side-menu .bn-side-menu > button"),
        (button) => {
          const rect = button.getBoundingClientRect();
          if (
            !rect.width ||
            rect.x < 0 ||
            node.getBoundingClientRect().left - rect.right < 10
          )
            return Infinity;
          return Math.abs(rect.y + rect.height / 2 - center);
        },
      );
    });
    expect(offsets).toHaveLength(2);
    expect(Math.max(...offsets)).toBeLessThan(1.5);
  }).toPass({ timeout: 6000 });
}

test("the handle clears the highlight and stays centered on a noninitial empty title", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  const doc = server.pages["page-1"];
  doc.settings.cover = "none";
  doc.blocks = [
    { id: "before", type: "paragraph", content: "위 문단" },
    { id: "heading", type: "heading", props: { level: 1 }, content: "" },
    { id: "after", type: "paragraph", content: "아래 문단" },
  ];
  await page.goto("/?page=page-1");
  const editor = documentEditor(page);
  const title = editor.locator("h1");
  await expect(editor).toContainText("아래 문단");
  await page.evaluate(() => document.fonts.ready);
  const grip = page.locator(".editor-side-menu button[draggable=true]");
  for (const width of [1280, 880, 700, 390]) {
    await page.setViewportSize({ width, height: 760 });
    await checkFirstLine(title);
    await grip.click();
    const highlight = page.locator(".block-selected-overlay");
    await expect(highlight).toBeVisible();
    await expect(async () => {
      const metrics = await title.evaluate((node) => {
        const line = node.getBoundingClientRect();
        const box = document
          .querySelector(".block-selected-overlay")!
          .getBoundingClientRect();
        const button = document
          .querySelector(".editor-side-menu button[draggable=true]")
          ?.getBoundingClientRect();
        const stage = node.closest(".editor-stage")!;
        const center = line.y + line.height / 2;
        return {
          overflow: stage.scrollWidth - stage.clientWidth,
          gap: button && box.left - button.right,
          offset: button && button.y + button.height / 2 - center,
          selectionOffset: box.y + box.height / 2 - center,
          padding: box.height - line.height,
        };
      });
      expect(metrics.overflow).toBe(0);
      expect(metrics.gap).toBeGreaterThanOrEqual(3);
      expect(metrics.gap).toBeLessThanOrEqual(5);
      expect(Math.abs(metrics.offset!)).toBeLessThan(1.5);
      expect(Math.abs(metrics.selectionOffset)).toBeLessThan(1);
      expect(metrics.padding).toBeLessThanOrEqual(8);
    }).toPass({ timeout: 3000 });
    await page.keyboard.press("Escape");
    await expect(highlight).toBeHidden();
  }
  expect(server.failures).toEqual([]);
});

test("add and drag stay on the first line of large, wrapped and empty headings", async ({
  page,
}) => {
  await page.setViewportSize({ width: 610, height: 820 });
  const { editor, server } = await openNote(page);
  expect(
    await editor
      .locator("h2")
      .evaluate(
        (line) =>
          line.getBoundingClientRect().height >
          parseFloat(getComputedStyle(line).lineHeight),
      ),
  ).toBe(true);
  for (const line of [
    editor.locator("h1"),
    editor.locator("p").first(),
    editor.locator("h2"),
    editor.locator("h3"),
  ]) {
    await checkFirstLine(line);
  }
  await page.locator(".editor-side-menu button[draggable=true]").click();
  await expect(
    page.getByRole("toolbar", { name: "1개 블록 선택됨" }),
  ).toContainText("제목 3");
  await page.keyboard.press("Escape");
  await checkFirstLine(editor.locator("h1"));
  await page
    .locator(".editor-side-menu .bn-side-menu > button")
    .first()
    .click();
  await expect(page.locator(".bn-suggestion-menu")).toBeVisible();
  expect(server.failures).toEqual([]);
});

test("the footer replaces the floating block bar and returns focus after an action", async ({
  page,
}) => {
  const { editor, server } = await openNote(page);
  const footer = page.locator(".desk-footer");
  const original = await footer.boundingBox();
  const title = editor.locator("h1");
  await title.click({ button: "right" });
  const bar = footer.getByRole("toolbar", { name: "1개 블록 선택됨" });
  await expect(bar).toBeVisible();
  await expect(page.getByRole("toolbar", { name: "본문 서식" })).toHaveCount(0);
  await expect(
    page.locator(".block-selection-toolbar, .bn-formatting-toolbar"),
  ).toHaveCount(0);
  expect(await footer.boundingBox()).toMatchObject({
    y: original!.y,
    height: original!.height,
  });
  await page.keyboard.press("Alt+F10");
  const transform = bar.getByRole("button", { name: "선택한 블록 전환" });
  await expect(transform).toBeFocused();
  await page.keyboard.press("Enter");
  await page.getByRole("menuitemradio", { name: "제목 2" }).click();
  await expect(editor.locator("h2").first()).toHaveText("첫 번째 제목");
  await expect(page.locator(".block-editor-context-target")).toBeFocused();
  await page.keyboard.press("ControlOrMeta+d");
  await expect(
    editor.locator("h2").filter({ hasText: "첫 번째 제목" }),
  ).toHaveCount(2);
  await bar.getByRole("button", { name: "선택한 블록 색상 변경" }).click();
  await page.getByRole("menuitemradio", { name: "글자 색 파랑" }).click();
  await expect(editor.locator('[data-text-color="blue"] h2')).toHaveText(
    "첫 번째 제목",
  );
  await expect(page.locator(".block-editor-context-target")).toBeFocused();
  await expect(page.locator(".toast")).toBeVisible();
  expect(
    await page
      .locator(".toast")
      .evaluate((n) => n.getBoundingClientRect().bottom),
  ).toBeLessThanOrEqual(original!.y);
  await page.keyboard.press("Shift+ArrowDown");
  await expect(
    footer.getByRole("toolbar", { name: "2개 블록 선택됨" }),
  ).toBeVisible();
  await expect(
    footer.getByRole("button", { name: "블록에 댓글 달기" }),
  ).toBeDisabled();
  const covered = await footer.getByRole("button").evaluateAll((buttons) =>
    buttons
      .filter((button) => {
        const rect = button.getBoundingClientRect();
        const hit = document.elementFromPoint(
          rect.x + rect.width / 2,
          rect.y + rect.height / 2,
        );
        return !button.contains(hit);
      })
      .map((button) => button.getAttribute("aria-label")),
  );
  expect(covered).toEqual([]);
  await footer.getByRole("button", { name: "블록 선택 해제" }).click();
  await expect(
    footer.getByRole("toolbar", { name: "본문 서식" }),
  ).toBeVisible();
  await expect(editor).toBeFocused();
  expect(server.failures).toEqual([]);
});

test("block notices stay anchored when footer tooltips and menus open", async ({
  page,
}) => {
  const { editor, server } = await openNote(page);
  const bar = page.locator(".block-toolbar");
  const toast = page.locator(".toast");
  const duplicate = bar.getByRole("button", { name: "선택한 블록 복제" });
  const move = bar.getByRole("button", { name: "선택한 블록 아래로 이동" });
  const checkPosition = async () => {
    await expect(async () => {
      const { offset, gap, height } = await toast.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        const footer = document
          .querySelector(".desk-footer")!
          .getBoundingClientRect();
        return {
          offset: footer.right - rect.right,
          gap: footer.top - rect.bottom,
          height: rect.height,
        };
      });
      expect(offset).toBeCloseTo(24, 0);
      expect(gap).toBeCloseTo(44, 0);
      expect(height).toBeGreaterThanOrEqual(44);
    }).toPass({ timeout: 1500 });
  };
  await editor.locator("h1").click({ button: "right" });
  await bar.getByRole("button", { name: "선택한 블록 위로 이동" }).click();
  await expect(toast).toContainText("더 이동할 수 없어요");
  await expect(toast.locator("svg.lucide-check")).toHaveCount(0);
  await duplicate.click();
  await expect(toast).toHaveText("블록 1개를 복제했어요");
  await expect(toast.locator(":scope > svg")).toHaveCount(0);
  await checkPosition();
  const initial = await toast.boundingBox();
  await move.hover();
  const hint = page.locator(".nodi-tooltip");
  await expect(hint).toBeVisible();
  expect(await toast.boundingBox()).toEqual(initial);
  expect(
    await toast.evaluate((el) => el.getBoundingClientRect().bottom),
  ).toBeLessThan(await hint.evaluate((el) => el.getBoundingClientRect().top));
  await move.click();
  await expect(toast).toHaveText("블록 1개를 이동했어요");
  await checkPosition();
  await bar.getByRole("button", { name: "선택한 블록 색상 변경" }).click();
  const colors = page.getByRole("menu", { name: "블록 색상" });
  await expect(colors).toBeVisible();
  await expect(toast).toBeVisible();
  expect((await toast.boundingBox())!.x).toBeGreaterThan(
    await colors.evaluate((el) => el.getBoundingClientRect().right),
  );
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "사이드바 닫기" }).click();
  await expect(page.locator(".sidebar")).not.toHaveClass(/is-open/);
  await editor.locator("h1").first().click({ button: "right" });
  await duplicate.click();
  await checkPosition();
  const close = toast.getByRole("button", { name: "알림 닫기" });
  await close.click();
  await expect(toast).toHaveCount(0);
  await expect(bar).toBeVisible();
  expect(server.failures).toEqual([]);
});

test("repeating a block action renews the same notice", async ({ page }) => {
  const { editor, server } = await openNote(page);
  await editor.locator("h1").click({ button: "right" });
  const toast = page.locator(".toast");
  await page.clock.install();
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 150);
  await page.keyboard.press("ControlOrMeta+d");
  await expect(toast).toHaveText("블록 1개를 복제했어요");
  await page.clock.runFor(1600);
  await page.keyboard.press("ControlOrMeta+d");
  await expect(editor.locator("h1")).toHaveCount(3);
  await page.clock.runFor(1200);
  await expect(toast).toHaveCount(1);
  await expect(toast).not.toHaveClass(/is-leaving/);
  // Let React commit the fade and schedule removal before advancing again.
  await page.clock.runFor(1000);
  await expect(toast).toHaveClass(/is-leaving/);
  await page.clock.runFor(150);
  await expect(toast).toHaveCount(0);
  expect(server.failures).toEqual([]);
});

test("narrow block actions fit, close in order and respond to resizing", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 460 });
  const { editor, server } = await openNote(page);
  await editor.locator("h1").click({ button: "right" });
  const bar = page.getByRole("toolbar", { name: "1개 블록 선택됨" });
  const more = bar.getByRole("button", { name: "블록 작업 더보기" });
  await expect(more).toBeVisible();
  expect(await bar.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await more.click();
  const menu = page.getByRole("menu", { name: "블록 작업" });
  await expect(menu).toBeInViewport({ ratio: 1 });
  await menu.getByRole("menuitem", { name: "선택한 블록 복제" }).click();
  await expect(editor.locator("h1")).toHaveCount(2);
  const toast = page.locator(".toast");
  await expect(toast).toBeVisible();
  const initial = await toast.boundingBox();
  await bar.getByRole("button", { name: "선택한 블록 색상 변경" }).hover();
  const hint = page.locator(".nodi-tooltip");
  await expect(hint).toBeVisible();
  expect(await toast.boundingBox()).toEqual(initial);
  expect(initial!.y + initial!.height).toBeLessThan(
    (await hint.boundingBox())!.y,
  );
  await more.click();
  await expect(menu).toBeVisible();
  await page.setViewportSize({ width: 1200, height: 700 });
  await expect(menu).toBeHidden();
  await expect(
    bar.getByRole("button", { name: "선택한 블록 복제" }),
  ).toBeVisible();
  await bar.getByRole("button", { name: "선택한 블록 색상 변경" }).click();
  await expect(page.getByRole("menu", { name: "블록 색상" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu", { name: "블록 색상" })).toBeHidden();
  await expect(
    bar.getByRole("button", { name: "선택한 블록 색상 변경" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(bar).toBeHidden();
  expect(server.failures).toEqual([]);
});

test("text selection keeps formatting and link editing in one footer", async ({
  page,
}) => {
  const { editor, server } = await openNote(page);
  const para = editor.locator("p").first();
  await para.click({ position: { x: 16, y: 12 } });
  await page.keyboard.press("Shift+ArrowRight");
  const footer = page.locator(".desk-footer");
  const tools = footer.locator(".bn-formatting-toolbar");
  await expect(tools).toBeVisible();
  await expect(footer.getByRole("toolbar")).toHaveCount(1);
  await tools.locator('[data-test="bold"]').click();
  await expect(para.locator("strong")).toBeVisible();
  await tools.locator('[data-test="colors"]').click();
  const colors = footer.locator(".bn-color-picker-dropdown");
  await expect(colors).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(colors).toBeHidden();
  await expect(tools).toBeVisible();
  await tools.locator('[data-test="createLink"]').click();
  const input = footer.locator(".bn-form-popover input").first();
  await expect(input).toBeVisible();
  await input.fill("https://example.org/notes");
  await input.press("Enter");
  await expect(para.locator("a")).toHaveAttribute(
    "href",
    "https://example.org/notes",
  );
  await editor.locator("h1").click();
  await expect(tools).toBeHidden();
  await expect(
    footer.getByRole("toolbar", { name: "본문 서식" }),
  ).toBeVisible();
  expect(server.failures).toEqual([]);
});

test("a delayed Firefox selectionchange cannot redirect the first keystroke", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "firefox", "Firefox places the caret before focus");
  const { editor, server } = await openNote(page);
  const line = editor.locator("p").last();
  // Reproduce a main thread so busy that the focus timer runs first.
  await page.evaluate(() => {
    const delay = (event: Event) => event.stopImmediatePropagation();
    document.addEventListener("selectionchange", delay, true);
    document.addEventListener(
      "focusin",
      () => {
        window.setTimeout(() => {
          document.removeEventListener("selectionchange", delay, true);
          document.dispatchEvent(new Event("selectionchange"));
          document.body.dataset.selectionResumed = "true";
        }, 60);
      },
      { once: true },
    );
  });
  await line.click();
  await expect(page.locator("body")).toHaveAttribute(
    "data-selection-resumed",
    "true",
  );
  await page.keyboard.insertText("여기");
  await expect(line).toContainText("여기");
  await expect(editor.locator("h1")).toHaveText("첫 번째 제목");
  expect(server.failures).toEqual([]);
});

test("focus mode exposes block actions only for an active selection", async ({
  page,
}) => {
  const { editor, server } = await openNote(page);
  await page.getByRole("button", { name: "집중 모드", exact: true }).click();
  await expect(page.locator(".desk-footer")).toBeHidden();
  await editor.locator("h1").click();
  await page.keyboard.press("ControlOrMeta+a");
  await expect(page.locator(".desk-footer .block-toolbar")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".desk-footer")).toBeHidden();
  await expect(page.locator(".bn-formatting-toolbar")).toBeHidden();
  await expect(page.locator(".desk.is-focused")).toBeVisible();
  await page.keyboard.insertText("추가");
  // The editor can retain its pre-selection caret, or place it at the end.
  const updated = await editor.locator("h1").innerText();
  expect(updated).toContain("추가");
  expect(updated.replace("추가", "")).toBe("첫 번째 제목");
  await expect(editor).toContainText("마지막 문장");
  expect(server.failures).toEqual([]);
});

test("the editor scrollbar clears both dividers and drags to the last line", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  const doc = server.pages["page-1"];
  doc.settings.cover = "none";
  doc.blocks = Array.from({ length: 100 }, (_, i) => ({
    id: "line-" + i,
    type: "paragraph",
    content: "기록 " + i,
  }));
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toContainText("기록 99");
  await page.evaluate(() => document.fonts.ready);
  const stage = page.locator(".editor-stage");
  const thumb = page.locator(".editor-scrollbar-thumb");
  await thumb.hover();
  const frame = (await stage.boundingBox())!;
  const start = (await thumb.boundingBox())!;
  const inset = 8;
  expect(Math.abs(start.y - frame.y - inset)).toBeLessThan(1);

  const x = start.x + start.width / 2;
  const y = start.y + start.height / 2;
  const travel = frame.height - 2 * inset - start.height;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + Math.ceil(travel) + 1, { steps: 8 });
  await page.mouse.up();
  await expect(async () => {
    const end = (await thumb.boundingBox())!;
    const gap = frame.y + frame.height - end.y - end.height;
    expect(Math.abs(gap - inset)).toBeLessThan(1);
    const remaining = await stage.evaluate(
      (el) => el.scrollHeight - el.clientHeight - el.scrollTop,
    );
    expect(Math.abs(remaining)).toBeLessThan(1);
  }).toPass({ timeout: 3000 });
  expect(server.failures).toEqual([]);
});

test("preview handles stay attached to the foreground editor", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  server.pages["page-1"].blocks = Array.from({ length: 30 }, (_, i) => ({
    id: "bg-" + i,
    type: "paragraph",
    content: "뒤쪽 문서 " + i,
  }));
  server.pages["page-2"].blocks = [
    {
      id: "fg",
      type: "heading",
      props: { level: 1 },
      content: "미리보기 본문",
    },
  ];
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toContainText("뒤쪽 문서 0");
  await page
    .locator('[data-sidebar-page-id="page-2"]')
    .first()
    .click({ button: "right" });
  await page
    .getByRole("menuitem", { name: "옆에서 열기", exact: true })
    .click();
  const drawer = page.locator(".page-preview-drawer");
  await expect(drawer).toBeVisible();
  await page.setViewportSize({ width: 760, height: 740 });
  await checkFirstLine(drawer.locator("h1"));
  await drawer.locator(".editor-side-menu button[draggable=true]").click();
  await expect(drawer.locator(".bn-menu-dropdown").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer.locator(".bn-menu-dropdown")).toBeHidden();
  await expect(drawer).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(documentEditor(page)).toContainText("뒤쪽 문서 29");
  expect(server.failures).toEqual([]);
});
