import { expect, test, type Page } from "@playwright/test";
import type { ServerCommentThread } from "../src/server-api";
import { documentEditor, mockWorkspace } from "./workspace-fixture";

function paragraphs(prefix: string) {
  return Array.from({ length: 30 }, (_, index) => ({
    id: prefix + index,
    type: "paragraph",
    content:
      "참여자가 평소에 메모하는 모습을 관찰하고, 메모를 찾고 공유하는 과정에서 어떤 어려움을 겪는지 알아봅니다.",
  }));
}

async function openChildPreview(page: Page, longTitles = false) {
  const server = await mockWorkspace(page);
  const parent = server.pages["page-1"];
  const child = server.pages["page-2"];
  child.parentId = parent.id;
  if (longTitles) {
    parent.title = "인터뷰 자료와 회의 기록 ".repeat(8).trim();
    child.title = "사용성 테스트 진행 가이드 ".repeat(8).trim();
  }
  parent.blocks.push({
    id: "child-link",
    type: "childPage",
    props: { pageId: child.id, title: child.title },
  } as never);
  await page.goto("/?page=page-1");
  await page.locator(".child-page-block").click();
  const preview = page.getByRole("dialog", { name: /페이지 미리보기$/ });
  await expect(preview).toContainText("PAGE TWO ORIGINAL");
  return { server, preview };
}

test("opening an edited child in a tab preserves its edits and reuses the active tab", async ({
  page,
}) => {
  const { server, preview } = await openChildPreview(page);
  await preview.locator(".bn-editor[contenteditable=true]").click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.insertText(" CHILD EDIT");
  await expect(preview).toContainText("CHILD EDIT");

  const openInTab = preview.getByRole("button", { name: "탭에서 열기" });
  const tab = page.getByRole("button", { name: "페이지 2 탭", exact: true });
  await openInTab.click();
  await expect(page.locator(".page-preview-layer")).toHaveCount(0);
  await expect(tab).toHaveAttribute("aria-current", "page");
  await expect(documentEditor(page)).toContainText("CHILD EDIT");

  await page
    .locator('[data-sidebar-page-id="page-2"]')
    .first()
    .click({ button: "right" });
  await page.getByRole("menuitem", { name: "옆에서 열기" }).click();
  await openInTab.click();
  await expect(page.locator(".page-preview-layer")).toHaveCount(0);
  await expect(tab).toHaveCount(1);
  await expect(tab).toHaveAttribute("aria-current", "page");
  await expect(documentEditor(page)).toContainText("CHILD EDIT");
  expect(JSON.stringify(server.pages["page-1"].blocks)).not.toContain(
    "CHILD EDIT",
  );
  expect(server.failures).toEqual([]);
});

test("a split preview resizes, remembers its width and returns to the parent", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const { server, preview } = await openChildPreview(page);
  const handle = preview.getByRole("separator", {
    name: "페이지 미리보기 너비 조절",
  });
  await expect(preview).toHaveAttribute("aria-modal", "false");
  await expect
    .poll(() =>
      preview.evaluate((panel) => {
        const left = document
          .querySelector(".main-area")!
          .getBoundingClientRect();
        const right = panel.getBoundingClientRect();
        return [
          Math.round(right.x - left.right),
          right.y - left.y,
          right.height - left.height,
        ];
      }),
    )
    .toEqual([10, 0, 0]);
  const initial = Number(await handle.getAttribute("aria-valuenow"));
  await handle.press("ArrowLeft");
  await expect(handle).toHaveAttribute("aria-valuenow", String(initial + 24));
  await handle.hover();
  const box = (await handle.boundingBox())!;
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 60, box.y + box.height / 2, {
    steps: 5,
  });
  await page.mouse.up();
  await expect(preview).toHaveAttribute("aria-modal", "true");
  const preferred = await handle.getAttribute("aria-valuenow");
  expect(Number(preferred)).toBeGreaterThan(initial + 60);
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(handle).toBeHidden();
  await expect(preview).toHaveCSS("width", "390px");
  // Keep room for the Home tab next to the current one after restoring the width.
  await page.setViewportSize({ width: 1600, height: 800 });
  await expect(preview).toHaveCSS("width", preferred + "px");
  await preview.getByRole("button", { name: /상위 페이지로 돌아가기/ }).click();
  await expect(preview).toHaveCount(0);
  await page.locator(".child-page-block").click();
  await expect(preview).toHaveCSS("width", preferred + "px");
  await page.getByRole("button", { name: "홈 메모 탭", exact: true }).click();
  await expect(preview).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "홈 메모 탭", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  expect(server.failures).toEqual([]);
});

test("a long note keeps its place when a child opens and after scrolling the parent", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const server = await mockWorkspace(page);
  server.pages["page-2"].parentId = "page-1";
  server.pages["page-1"].blocks = [
    ...paragraphs("before"),
    {
      id: "link",
      type: "childPage",
      props: { pageId: "page-2", title: "페이지 2" },
    } as never,
    ...paragraphs("after"),
  ];
  await page.goto("/?page=page-1");
  const link = page.locator(".child-page-block");
  await expect(link).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  // Wait for the sidebar's initial layout. Otherwise Playwright can scroll
  // the link to the top while retrying its click before the panel even opens.
  await link.click({ trial: true });
  await link.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const top = (await link.boundingBox())!.y;
  await link.click();
  await expect(page.locator(".page-preview-layer")).toHaveAttribute(
    "data-docked",
    "true",
  );
  await expect(page.locator(".page-preview-layer")).toHaveCSS(
    "margin-right",
    "10px",
  );
  await expect
    .poll(async () => Math.abs((await link.boundingBox())!.y - top))
    .toBeLessThan(2);
  const reading = page.locator('.editor-stage [data-id="after16"]').first();
  await reading.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const middle = (await reading.boundingBox())!.y;
  await page.getByRole("button", { name: "페이지 미리보기 닫기" }).click();
  await expect(page.locator(".page-preview-layer")).toHaveCount(0);
  await expect
    .poll(async () => Math.abs((await reading.boundingBox())!.y - middle))
    .toBeLessThan(2);
  expect(server.failures).toEqual([]);
});

async function watchEditorWidth(page: Page) {
  const main = page.locator(".main-area");
  const width = async () => (await main.boundingBox())!.width;
  const initial = await width();
  const monitor = await main.evaluateHandle((el) => {
    let max = el.getBoundingClientRect().width;
    const observer = new ResizeObserver(() => {
      max = Math.max(max, el.getBoundingClientRect().width);
    });
    observer.observe(el);
    return { max: () => max, stop: () => observer.disconnect() };
  });
  return {
    initial,
    width,
    async expectNoJump(otherWidth: number) {
      const max = await monitor.evaluate((watch) => watch.max());
      expect(max).toBeLessThanOrEqual(Math.max(initial, otherWidth) + 1);
    },
    stop: () => monitor.evaluate((watch) => watch.stop()),
  };
}

test("switching between side panels never reopens the full notebook in between", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  const { server, preview } = await openChildPreview(page);
  const layer = page.locator(".page-preview-layer");
  await expect(layer).toHaveCSS("margin-right", "10px");
  await page.keyboard.press("Escape");
  await expect(preview).toHaveCount(0);
  const editor = documentEditor(page);
  await editor.locator(".bn-inline-content").first().click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "블록에 댓글 달기" }).click();
  const comments = page.getByRole("dialog", { name: "블록 댓글" });
  await expect(comments).toHaveCSS("margin-right", "10px");
  const monitor = await watchEditorWidth(page);
  await page.locator(".child-page-block").first().click();
  await expect(comments).toHaveCount(0);
  await expect(layer).toHaveCSS("margin-right", "10px");
  const previewWidth = await monitor.width();
  expect(previewWidth).toBeLessThan(monitor.initial);
  await monitor.expectNoJump(previewWidth);
  await page.getByRole("button", { name: "페이지 설정", exact: true }).click();
  await expect(preview).toHaveCount(0);
  const settings = page.getByRole("dialog", { name: "페이지 설정" });
  await expect(settings).toHaveCSS("margin-right", "10px");
  await expect(settings).toHaveAttribute("aria-modal", "false");
  await expect(settings.locator(".side-panel-header")).toHaveJSProperty(
    "offsetHeight",
    (await page.locator(".topbar").boundingBox())!.height,
  );
  const settingsWidth = await monitor.width();
  await page.locator(".child-page-block").first().click();
  await expect(settings).toHaveCount(0);
  await expect(layer).toHaveCSS("margin-right", "10px");
  expect(await monitor.width()).toBe(previewWidth);
  await monitor.expectNoJump(settingsWidth);
  await monitor.stop();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.keyboard.press("Escape");
  await expect(preview).toHaveCount(0);
  await page.locator(".child-page-block").first().click();
  await expect(layer).toHaveCSS("margin-right", "10px");
  expect(await layer.evaluate((el) => el.getAnimations().length)).toBe(0);
  expect(server.failures).toEqual([]);
});

test("page settings toggle beside the editor and overlay it on narrower screens", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  const server = await mockWorkspace(page);
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toHaveText("PAGE ONE ORIGINAL");
  const trigger = page.getByRole("button", {
    name: "페이지 설정",
    exact: true,
  });
  const panel = page.getByRole("dialog", { name: "페이지 설정" });
  const main = page.locator(".main-area");
  await trigger.click();
  await expect(panel).toHaveCSS("margin-right", "10px");
  const editor = (await main.boundingBox())!;
  expect((await panel.boundingBox())!.x - editor.x - editor.width).toBeCloseTo(
    10,
    0,
  );
  await trigger.click();
  await expect(panel).toHaveCount(0);

  await page.setViewportSize({ width: 1050, height: 800 });
  // Resizing also changes the library's clamped width over a CSS transition.
  await page.locator(".sidebar").evaluate(async (el) => {
    await Promise.allSettled(
      el.getAnimations().map((animation) => animation.finished),
    );
  });
  const width = (await main.boundingBox())!.width;
  await trigger.click();
  await expect(panel).toHaveAttribute("aria-modal", "true");
  await expect(panel).toBeInViewport({ ratio: 0.99 });
  expect((await main.boundingBox())!.width).toBe(width);
  const tags = panel.getByRole("button", { name: "태그 편집" });
  await tags.click();
  await expect(page.locator(".tag-picker-menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tags).toBeFocused();
  const date = panel.getByRole("button", { name: "페이지 날짜" });
  await date.click();
  await expect(page.locator(".shadcn-date-content")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(date).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  expect((await main.boundingBox())!.width).toBe(width);
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  expect(server.failures).toEqual([]);
});

test("long titles leave both preview actions reachable on a narrow screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 740 });
  const { server, preview } = await openChildPreview(page, true);
  const header = preview.locator("header").first();
  const close = header.getByRole("button", { name: "페이지 미리보기 닫기" });
  await expect(close).toBeInViewport({ ratio: 0.99 });
  await expect(
    header.getByRole("button", { name: "탭에서 열기" }),
  ).toBeInViewport({ ratio: 0.99 });
  expect(
    await header.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
  await close.click();
  await expect(preview).toHaveCount(0);
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  expect(server.failures).toEqual([]);
});

async function mockCommentThread(page: Page) {
  const server = await mockWorkspace(page);
  const owner = {
    id: server.pages["page-1"].ownerId,
    name: "테스트",
    email: "test@example.invalid",
  };
  const colleague = {
    id: "colleague",
    name: "동료",
    email: "colleague@example.invalid",
  };
  const now = new Date().toISOString();
  const share = {
    pageId: "page-1",
    owner,
    permission: "owner",
    updatedAt: now,
    members: [{ user: colleague, permission: "edit", sharedAt: now }],
  };
  const root = {
    id: "root",
    parentId: null,
    body: "이 자료를 공유해 주실 수 있나요?",
    authorId: colleague.id,
    authorName: colleague.name,
    authorEmail: colleague.email,
    createdAt: now,
    updatedAt: now,
  };
  const thread: ServerCommentThread = {
    id: "thread",
    pageId: "page-1",
    blockId: "page-1-block",
    blockPreview: "PAGE ONE ORIGINAL",
    resolvedAt: null,
    resolvedBy: null,
    createdAt: now,
    updatedAt: now,
    messages: [
      root,
      { ...root, id: "reply", parentId: root.id, body: "메일로 부탁드려요." },
    ],
  };
  await page.route("**/api/shares", (route) =>
    route.fulfill({ json: { data: [share] } }),
  );
  await page.route("**/api/comments?*", (route) =>
    route.fulfill({ json: { data: [thread] } }),
  );
  return { server, thread, owner, root, now };
}

test("a shared block opens its conversation, accepts a reply and closes with Escape", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const { server, thread, owner, root, now } = await mockCommentThread(page);
  server.pages["page-1"].blocks.unshift(...paragraphs("lead"));
  server.pages["page-1"].blocks.push(...paragraphs("tail"));
  await page.route("**/api/comments/thread/messages", async (route) => {
    const request = route.request();
    expect(request.method()).toBe("POST");
    const message = request.postDataJSON();
    expect(message).toMatchObject({
      body: "메일로 보냈습니다.",
      parentId: root.id,
    });
    thread.messages.push({
      ...message,
      authorId: owner.id,
      authorName: owner.name,
      authorEmail: owner.email,
      createdAt: now,
      updatedAt: now,
    });
    await route.fulfill({ json: { data: thread } });
  });
  await page.goto("/?page=page-1");
  const source = page.locator('.editor-stage [data-id="page-1-block"]').first();
  await expect(source).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await source.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const top = (await source.boundingBox())!.y;
  await page.getByRole("button", { name: "댓글 2개 열기" }).click();
  const panel = page.getByRole("dialog", { name: "블록 댓글" });
  await expect(panel).toContainText("메일로 부탁드려요.");
  await expect(panel).not.toContainText(/PAGE ONE ORIGINAL|페이지 1|명 참여/);
  await expect(panel).toHaveCSS("margin-right", "10px");
  await expect
    .poll(async () => Math.abs((await source.boundingBox())!.y - top))
    .toBeLessThan(2);
  const monitor = await watchEditorWidth(page);
  await page.getByRole("button", { name: "페이지 설정", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "페이지 설정" });
  await expect(settings).toHaveCSS("margin-right", "10px");
  await expect(panel).toHaveCount(0);
  const settingsWidth = await monitor.width();
  await page.getByRole("button", { name: "댓글 2개 열기" }).click();
  await expect(settings).toHaveCount(0);
  await expect(panel).toHaveCSS("margin-right", "10px");
  await monitor.expectNoJump(settingsWidth);
  await monitor.stop();
  await panel
    .getByRole("button", { name: "답글", exact: true })
    .first()
    .click();
  const input = panel.getByRole("textbox", { name: "답글 입력" });
  await expect(input).toBeFocused();
  const apple = process.platform === "darwin";
  await expect(panel.locator(".block-comment-send kbd")).toHaveText(
    apple ? "⌘ ↵" : "Ctrl+Enter",
  );
  await input.fill("메일로 보냈습니다.");
  await input.press("ControlOrMeta+Enter");
  await expect(
    panel.getByText("메일로 보냈습니다.", { exact: true }),
  ).toBeVisible();
  const conversation = panel.locator(".block-comment-thread");
  await expect(conversation.locator(".is-reply")).toHaveCount(2);
  const connectors = await conversation.evaluate((element) => {
    const line = getComputedStyle(element, "::before");
    const replies = element.querySelectorAll(".is-reply");
    return {
      lineWidth: line.borderLeftWidth,
      endInset: line.bottom,
      threadPadding: getComputedStyle(element).paddingBottom,
      branches: Array.from(replies).some((reply) =>
        ["::before", "::after"].some(
          (pseudo) => getComputedStyle(reply, pseudo).content !== "none",
        ),
      ),
    };
  });
  expect(connectors.lineWidth).toBe("1px");
  expect(connectors.endInset).toBe(connectors.threadPadding);
  expect(connectors.branches).toBe(false);
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "댓글 3개 열기" }),
  ).toBeVisible();
  await expect(source).toHaveText("PAGE ONE ORIGINAL");
  await expect
    .poll(async () => Math.abs((await source.boundingBox())!.y - top))
    .toBeLessThan(2);
  expect(server.failures).toEqual([]);
});

test("replies keep their direct parent through retry, reload and branch deletion", async ({
  page,
}) => {
  const { server, thread, owner, root } = await mockCommentThread(page);
  const reply = thread.messages[1];
  Object.assign(reply, {
    authorId: owner.id,
    authorName: owner.name,
    authorEmail: owner.email,
  });
  thread.messages.push({
    ...root,
    id: "sibling",
    parentId: root.id,
    body: "별도 요청입니다.",
  });
  const body = "보낼 주소를 확인해주세요.";
  let attempts = 0;
  await page.route("**/api/comments/thread/messages", async (route) => {
    const message = route.request().postDataJSON();
    expect(message).toMatchObject({ parentId: reply.id, body });
    if (++attempts === 1) {
      return route.fulfill({
        status: 503,
        json: { error: { code: "UNAVAILABLE", message: "저장 실패" } },
      });
    }
    thread.messages.push({ ...reply, ...message });
    await route.fulfill({ json: { data: thread } });
  });
  await page.route("**/api/comments/thread/messages/reply", async (route) => {
    expect(route.request().method()).toBe("DELETE");
    thread.messages = thread.messages.filter(
      (message) => message.id !== reply.id && message.parentId !== reply.id,
    );
    await route.fulfill({ status: 204 });
  });

  await page.goto("/?page=page-1");
  await page.getByRole("button", { name: "댓글 3개 열기" }).click();
  const panel = page.getByRole("dialog", { name: "블록 댓글" });
  const parent = panel.locator('[data-message-id="reply"]');
  const nested = panel.locator('[data-depth="3"]');
  const answer = { name: "답글", exact: true };
  await parent.getByRole("button", answer).click();
  await expect(panel.locator(".block-comment-reply-target")).toContainText(
    owner.name + "님에게 답글",
  );
  const input = panel.getByRole("textbox", { name: "답글 입력" });
  await input.fill(body);
  await input.press("ControlOrMeta+Enter");
  await expect(panel.getByText("저장 실패", { exact: true })).toBeVisible();
  await expect(input).toHaveValue(body);
  await panel.getByRole("button", { name: "댓글 보내기" }).click();
  await expect(nested).toContainText(body);
  await expect(nested.getByRole("button", answer)).toHaveCount(0);
  await expect(panel.getByRole("button", answer)).toHaveCount(3);
  expect(attempts).toBe(2);

  await page.reload();
  await page.getByRole("button", { name: "댓글 4개 열기" }).click();
  await expect(nested).toContainText(body);
  await page.setViewportSize({ width: 320, height: 720 });
  const list = panel.locator(".block-comment-messages");
  await expect(list.locator("article p")).toHaveText([
    root.body,
    reply.body,
    body,
    "별도 요청입니다.",
  ]);
  const layout = await list.evaluate((element) => ({
    offsets: Array.from(
      element.querySelectorAll("article"),
      (article) => article.getBoundingClientRect().left,
    ),
    guideWidths: Array.from(
      element.querySelectorAll(".block-comment-branch"),
      (branch) => {
        const line = getComputedStyle(branch, "::before");
        return line.content === "none" ? "0px" : line.borderLeftWidth;
      },
    ),
    overflow: element.scrollWidth - element.clientWidth,
  }));
  const [first, second, third, sibling] = layout.offsets;
  expect(third).toBeGreaterThan(second);
  expect(second).toBeGreaterThan(first);
  expect(sibling).toBe(second);
  // DOM order is the parent reply, its nested reply, then its sibling.
  expect(layout.guideWidths).toEqual(["1px", "0px", "0px"]);
  expect(layout.overflow).toBe(0);

  await parent.getByRole("button", answer).click();
  await input.fill("작성 중인 답글");
  await parent.getByRole("button", { name: "답글 삭제" }).click();
  const dialog = page.getByRole("dialog", { name: "답글 삭제" });
  await expect(dialog).toContainText("하위 답글 1개");
  await dialog.getByRole("button", { name: "삭제", exact: true }).click();
  await expect(list.locator("article p")).toHaveText([
    root.body,
    "별도 요청입니다.",
  ]);
  await expect(panel.getByText("답글을 달 댓글이 삭제됐어요.")).toBeVisible();
  await expect(input).toHaveValue("작성 중인 답글");
  await expect(
    panel.getByRole("button", { name: "댓글 보내기" }),
  ).toBeDisabled();
  await list
    .locator('[data-message-id="sibling"]')
    .getByRole("button", answer)
    .click();
  await expect(input).toHaveValue("작성 중인 답글");
  await expect(
    panel.getByRole("button", { name: "댓글 보내기" }),
  ).toBeEnabled();
  expect(server.failures).toEqual([]);
});

test("the owner of a private note can open sharing from the empty comment panel", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toHaveText("PAGE ONE ORIGINAL");
  await documentEditor(page).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "블록에 댓글 달기" }).click();
  const panel = page.getByRole("dialog", { name: "블록 댓글" });
  await panel.getByRole("button", { name: "공유 설정" }).click();
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "페이지 공유" })).toBeVisible();
  expect(server.failures).toEqual([]);
});
