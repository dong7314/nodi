import { expect, test, type Page } from "@playwright/test";
import type { LocalAuthUser } from "../src/account-store";
import type { ServerCommentThread, ServerShare } from "../src/server-api";
import { documentEditor, makePage, mockWorkspace } from "./workspace-fixture";

const owner: LocalAuthUser = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "테스트",
  email: "test@example.invalid",
  role: "member",
  avatarColor: "purple",
};
const colleague: LocalAuthUser = {
  ...owner,
  id: "00000000-0000-4000-8000-000000000002",
  name: "김민지",
  email: "minji@example.invalid",
  avatarColor: "green",
};
const stamp = "2026-10-06T00:00:00Z";

function thread(pageId: string, count: number): ServerCommentThread {
  return {
    id: `thread-${pageId}`,
    pageId,
    blockId: `${pageId}-block`,
    blockPreview: "본문",
    resolvedAt: null,
    resolvedBy: null,
    createdAt: stamp,
    updatedAt: stamp,
    messages: Array.from({ length: count }, (_, index) => ({
      id: `${pageId}-comment-${index}`,
      parentId: null,
      authorId: colleague.id,
      authorName: colleague.name,
      authorEmail: colleague.email,
      body: "댓글",
      createdAt: stamp,
      updatedAt: stamp,
    })),
  };
}

async function sharedWorkspace(
  page: Page,
  theme = "light",
  secondOwner?: LocalAuthUser,
  additionalMember?: LocalAuthUser | LocalAuthUser[],
  comments: ServerCommentThread[] = [],
) {
  const server = await mockWorkspace(page);
  if (comments.length) {
    await page.route("**/api/comments?*", (route) =>
      route.fulfill({ json: { data: comments } }),
    );
  }
  await page.route("**/api/preferences", (route) =>
    route.fulfill({ json: { data: { preferences: { theme }, revision: 1 } } }),
  );
  server.pages["page-1"].title = "제품팀 문서";
  server.pages["page-2"].title = "사용자 인터뷰 노트";
  server.pages["page-2"].parentId = "page-1";
  server.pages["received"] = {
    ...makePage("received", "브랜드 가이드", "SHARED CONTENT"),
    ownerId: (secondOwner ?? colleague).id,
    permission: "view",
  };
  const shares: ServerShare[] = [
    {
      pageId: "page-1",
      owner,
      permission: "owner",
      updatedAt: stamp,
      members: [{ user: colleague, permission: "edit", sharedAt: stamp }],
    },
    {
      pageId: "page-2",
      owner,
      permission: "owner",
      updatedAt: stamp,
      members: [
        {
          user: colleague,
          permission: "edit",
          sharedAt: stamp,
          inheritedFromPageId: "page-1",
          inheritedFromTitle: "제품팀 문서",
        },
      ],
    },
    {
      pageId: "received",
      owner: secondOwner ?? colleague,
      permission: "view",
      updatedAt: stamp,
      members: [{ user: owner, permission: "view", sharedAt: stamp }],
    },
  ];
  const additionalMembers = additionalMember ? [additionalMember].flat() : [];
  for (const user of additionalMembers) {
    for (const share of shares.filter((item) => item.owner.id === owner.id)) {
      share.members.push({
        user,
        permission: "view",
        sharedAt: stamp,
      });
    }
  }
  await page.route("**/api/shares", (route) =>
    route.fulfill({ json: { data: shares } }),
  );
  await page.route("**/api/auth/users?*", (route) =>
    route.fulfill({
      json: { data: secondOwner ? [colleague, secondOwner] : [colleague] },
    }),
  );
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toHaveText("PAGE ONE ORIGINAL");
  // The fixture seeds a cached "페이지 1" with the same body as the server page.
  // Wait for the server title before navigating away from the editor.
  await expect(
    page.getByRole("textbox", { name: "페이지 제목", exact: true }),
  ).toHaveValue("제품팀 문서");
  if ((page.viewportSize()?.width ?? 1280) <= 850) {
    await page
      .getByRole("button", { name: "사이드바 열기", exact: true })
      .click();
  }
  await page.getByRole("button", { name: /^공유 페이지/ }).click();
  await expect(
    page.getByRole("heading", { name: "공유 페이지", exact: true }),
  ).toBeVisible();
  return { server, shares };
}

const workspace = (page: Page) =>
  page.getByRole("region", { name: "공유 페이지", exact: true });

test("the shared member picker waits for typing and resets when dismissed", async ({
  page,
}) => {
  const members = Array.from({ length: 8 }, (_, i) => ({
    ...colleague,
    id: `member-${i}`,
    name: `동료 ${i}`,
    email: `peer-${i}@example.invalid`,
  }));
  await sharedWorkspace(page, "light", undefined, members);
  const trigger = workspace(page).getByRole("button", { name: "멤버 필터" });
  await trigger.click();
  const picker = page.getByRole("dialog", { name: "멤버 필터" });
  const input = picker.getByRole("textbox", { name: "공유 멤버 검색" });
  const options = picker.locator("button[aria-pressed]");
  await expect(input).toBeVisible();
  await page.clock.install();
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 150);
  await input.fill("peer-7");
  await page.clock.runFor(249);
  await expect(options).toHaveCount(10);
  await page.clock.runFor(1);
  await expect(options).toHaveCount(1);
  await expect(options).toContainText("동료 7");
  await page.clock.resume();
  await input.press("Escape");
  await expect(picker).toBeHidden();
  await trigger.click();
  await expect(input).toHaveValue("");
  await expect(options).toHaveCount(10);
});

test("shared search keeps the previous results until 250ms after typing and clears immediately", async ({
  page,
}) => {
  await sharedWorkspace(page);
  const view = workspace(page);
  const input = view.getByRole("textbox", { name: "공유 페이지 검색" });
  const status = view.getByRole("status");
  await input.focus();
  await page.clock.install();
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 150);
  await input.fill("인터");
  await page.clock.runFor(180);
  await input.fill("인터뷰");
  await expect(input).toHaveValue("인터뷰");
  await page.clock.runFor(249);
  await expect(status).toHaveText("3개 페이지");
  await page.clock.runFor(1);
  await expect(status).toHaveText("검색 결과 1개");
  await input.fill("없는 페이지");
  await page.clock.runFor(200);
  await expect(status).toHaveText("검색 결과 1개");
  await expect(
    view.getByRole("button", { name: "사용자 인터뷰 노트 페이지 열기" }),
  ).toBeVisible();
  await input.fill("");
  await expect(status).toHaveText("3개 페이지");
  await page.clock.runFor(300);
  await expect(status).toHaveText("3개 페이지");
});

for (const theme of ["light", "dark"]) {
  test(`shared page and invite search fields use the same colors and sizing in ${theme} mode`, async ({
    page,
  }) => {
    await sharedWorkspace(page, theme);
    const style = (selector: string) =>
      page.locator(selector).evaluate(async (field) => {
        await Promise.all(
          field.getAnimations().map((animation) => animation.finished),
        );
        const box = getComputedStyle(field);
        const input = field.querySelector("input")!;
        const text = getComputedStyle(input);
        return {
          background: box.backgroundColor,
          border: box.borderColor,
          radius: box.borderRadius,
          height: box.height,
          shadow: box.boxShadow,
          padding: box.padding,
          gap: box.gap,
          icon: box.color,
          size: text.fontSize,
          color: text.color,
          fill: text.backgroundColor,
          placeholder: getComputedStyle(input, "::placeholder").color,
        };
      });
    const toolbar = ".sharing-toolbar .ui-search-input";
    const invite = ".sharing-invite .ui-search-input";
    const idle = await style(toolbar);
    await workspace(page)
      .getByRole("textbox", { name: "공유 페이지 검색" })
      .focus();
    const focused = await style(toolbar);
    expect(focused.shadow).not.toEqual("none");
    await workspace(page)
      .getByRole("button", { name: "제품팀 문서 공유 관리" })
      .click();
    const input = page.getByRole("combobox", { name: "Nodi 회원 검색" });
    await expect(input).toBeFocused();
    expect(await style(invite)).toEqual(focused);
    await input.blur();
    expect(await style(invite)).toEqual(idle);
  });
}

test("shared descendants can be expanded and are searchable while collapsed", async ({
  page,
}) => {
  const { server } = await sharedWorkspace(page);
  const child = workspace(page).getByRole("button", {
    name: "사용자 인터뷰 노트 페이지 열기",
    exact: true,
  });
  await expect(child).toHaveCount(0);
  await workspace(page)
    .getByRole("button", { name: "제품팀 문서 하위 페이지 펼치기" })
    .click();
  await expect(child).toBeVisible();
  await workspace(page)
    .getByRole("button", { name: "제품팀 문서 하위 페이지 접기" })
    .click();
  await expect(child).toHaveCount(0);
  await page
    .getByRole("textbox", { name: "공유 페이지 검색", exact: true })
    .fill("인터뷰");
  await expect(child).toBeVisible();
  await expect(workspace(page)).toContainText("제품팀 문서 / 하위 페이지");
  await expect(workspace(page)).toContainText("검색 결과 1개");
  await child.click();
  await expect(documentEditor(page)).toHaveText("PAGE TWO ORIGINAL");
  expect(server.failures).toEqual([]);
});

test("shared rows keep one hover, aligned columns and rounded corners only at the bottom", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await sharedWorkspace(page);
  const view = workspace(page);
  const section = view.getByRole("region", { name: /내가 공유한 페이지/ });
  const list = section.locator(":scope > ul");
  const parent = section.locator('[data-shared-page-id="page-1"]');
  const child = section.locator('[data-shared-page-id="page-2"]');
  const toggle = parent.getByRole("button", { name: /하위 페이지 펼치기/ });
  await expect(view.locator(".sharing-list-head h2 svg")).toHaveCount(0);
  await expect(list).toHaveCSS("border-radius", "0px 0px 8px 8px");
  await expect(list).toHaveCSS("overflow", "clip");
  await toggle.click();
  await expect(child).toBeInViewport({ ratio: 1 });
  await child.hover();
  await expect(parent).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(child).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(parent).toHaveCSS("border-radius", "0px");
  await expect(child).toHaveCSS("border-radius", "0px");

  const [top, nested] = await section
    .locator(".sharing-page-row")
    .evaluateAll((rows) =>
      rows.map((row) => {
        const left = (selector: string) =>
          row.querySelector(selector)!.getBoundingClientRect().left;
        return {
          title: left("strong"),
          columns: [
            ".sharing-people",
            ".sharing-role",
            "time",
            ".sharing-manage",
          ].map(left),
        };
      }),
    );
  expect(nested.title).toBeGreaterThan(top.title);
  expect(nested.columns).toEqual(top.columns);
  await view.getByRole("button", { name: "카드로 보기" }).click();
  await expect(parent).toHaveCSS("border-radius", "10px");
});

test("comment counts align independently of shared titles and stay readable on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const viewer = { ...colleague, id: "viewer", name: "윤지훈" };
  await sharedWorkspace(page, "light", viewer, viewer, [
    thread("page-1", 2),
    thread("page-2", 12),
  ]);
  const view = workspace(page);
  const parent = view.locator('[data-shared-page-id="page-1"]');
  const child = view.locator('[data-shared-page-id="page-2"]');
  await parent.getByRole("button", { name: /하위 페이지 펼치기/ }).click();
  await expect(child.locator(".sharing-details .sharing-comments")).toHaveText(
    "12",
  );
  await expect(parent.locator(".sharing-open")).toHaveAccessibleDescription(
    /댓글 2개/,
  );
  await expect(view.locator(".sharing-document .sharing-comments")).toHaveCount(
    0,
  );
  await expect(view.locator(".sharing-no-comments")).toBeVisible();
  const centers = await view
    .locator(".sharing-comment-column, .sharing-comments, .sharing-no-comments")
    .evaluateAll((elements) =>
      elements.map((element) => {
        const { x, width } = element.getBoundingClientRect();
        return x + width / 2;
      }),
    );
  expect(Math.max(...centers) - Math.min(...centers)).toBeLessThan(1);

  await page.setViewportSize({ width: 320, height: 780 });
  await expect(view.locator(".sharing-no-comments")).toBeHidden();
  await expect(parent.locator(".sharing-comments svg")).toBeVisible();
  for (const row of [parent, child]) {
    expect(
      await row
        .locator(".sharing-person-name")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    expect(
      await row
        .locator(".sharing-details")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
  }
  await view.getByRole("button", { name: "카드로 보기" }).click();
  await expect(child.locator(".sharing-document .sharing-comments")).toHaveText(
    "12",
  );
  await view.getByRole("button", { name: "목록으로 보기" }).click();
  await child.locator(".sharing-comments").click();
  await expect(documentEditor(page)).toHaveText("PAGE TWO ORIGINAL");
});

test("filters, member search, sorting and empty results keep independent pages reachable", async ({
  page,
}) => {
  const { server } = await sharedWorkspace(page);
  await workspace(page)
    .getByRole("button", { name: "공유받음 1", exact: true })
    .click();
  await expect(
    workspace(page).getByRole("button", { name: "브랜드 가이드 페이지 열기" }),
  ).toBeVisible();
  await expect(
    workspace(page).getByRole("button", { name: "제품팀 문서 페이지 열기" }),
  ).toHaveCount(0);
  await workspace(page)
    .getByRole("button", { name: "전체 3", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "공유 페이지 검색", exact: true })
    .fill("김민지");
  await expect(workspace(page)).toContainText("검색 결과 3개");
  await page.getByRole("combobox", { name: "공유 페이지 정렬" }).click();
  await page.getByRole("option", { name: "이름순", exact: true }).click();
  const owned = workspace(page).getByRole("region", {
    name: "내가 공유한 페이지 2",
    exact: true,
  });
  await expect(owned.locator(".sharing-document-copy strong")).toHaveText([
    "사용자 인터뷰 노트",
    "제품팀 문서",
  ]);
  await page
    .getByRole("textbox", { name: "공유 페이지 검색", exact: true })
    .fill("없는 문서");
  await expect(
    workspace(page).getByRole("heading", { name: "검색 결과가 없어요" }),
  ).toBeVisible();
  await workspace(page).getByRole("button", { name: "검색 초기화" }).click();
  await expect(workspace(page)).toContainText("3개 페이지");
  expect(server.failures).toEqual([]);
});

test("inherited permission source opens the parent sharing controls", async ({
  page,
}) => {
  const { server } = await sharedWorkspace(page);
  await page
    .getByRole("textbox", { name: "공유 페이지 검색", exact: true })
    .fill("인터뷰");
  await workspace(page)
    .getByRole("button", { name: "사용자 인터뷰 노트 공유 관리" })
    .click();
  const dialog = page.getByRole("dialog", { name: "페이지 공유", exact: true });
  await expect(
    dialog.getByRole("combobox", { name: "Nodi 회원 검색" }),
  ).toBeFocused();
  await expect(
    dialog.getByRole("button", { name: "김민지 공유 권한" }),
  ).toBeDisabled();
  await dialog
    .getByRole("button", {
      name: "“제품팀 문서”에서 상속 · 상위 페이지에서 관리",
    })
    .click();
  await expect(
    page.getByRole("textbox", { name: "페이지 제목", exact: true }),
  ).toHaveValue("제품팀 문서");
  await expect(
    dialog.getByRole("button", { name: "김민지 공유 권한" }),
  ).toBeEnabled();
  await expect(dialog.getByRole("button", { name: "링크 복사" })).toBeEnabled();
  await expect(
    dialog.getByRole("switch", { name: "페이지 공개 전환" }),
  ).not.toBeChecked();
  expect(server.failures).toEqual([]);
});

test("the share button anchors and closes the panel, and the owner cannot invite themselves", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  await page.setViewportSize({ width: 1440, height: 850 });
  await page.route("**/api/auth/users?*", (route) => {
    const query = new URL(route.request().url()).searchParams.get("q");
    return route.fulfill({
      json: { data: query ? [owner, colleague] : [owner] },
    });
  });
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toHaveText("PAGE ONE ORIGINAL");
  const trigger = page.getByRole("button", { name: "공유", exact: true });
  const panel = page.getByRole("dialog", { name: "페이지 공유" });
  await trigger.click();
  await expect(panel).toContainText("소유자");
  await expect(panel).toContainText(owner.name);
  await expect
    .poll(async () => {
      const button = await trigger.evaluate(
        (el) => el.getBoundingClientRect().right,
      );
      const popover = await panel.evaluate(
        (el) => el.getBoundingClientRect().right,
      );
      return Math.abs(button - popover);
    })
    .toBeLessThanOrEqual(1);
  await trigger.click();
  await expect(panel).toHaveCount(0);

  await trigger.click();
  await panel
    .getByRole("combobox", { name: "Nodi 회원 검색" })
    .fill("example.invalid");
  await expect(panel.getByRole("option", { name: /김민지/ })).toBeVisible();
  await expect(panel.getByRole("option", { name: /테스트/ })).toHaveCount(0);
  expect(server.failures).toEqual([]);
});

test("copy feedback stays reachable and the link follows the public switch", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  await page.addInitScript(() => {
    let copied = "";
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) => {
          copied = text;
        },
        readText: async () => copied,
      },
    });
  });
  await page.setViewportSize({ width: 390, height: 600 });
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toHaveText("PAGE ONE ORIGINAL");
  await page.getByRole("button", { name: "공유", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "페이지 공유" });
  const copy = panel.getByRole("button", { name: "링크 복사" });
  const readLink = () => page.evaluate(() => navigator.clipboard.readText());
  const privateLink = new URL("/?page=page-1", page.url()).href;
  const publicLink = new URL("/?publicPage=page-1", page.url()).href;
  const address = panel.getByRole("textbox", { name: "페이지 링크 주소" });
  await expect(address).toBeHidden();
  await copy.click();
  expect(await readLink()).toBe(privateLink);
  await expect(panel.locator(".notice-area")).toHaveCount(0);
  const toast = page.locator(".editor-scroll-area > .notice-area .toast");
  await expect(toast).toHaveText("이 페이지의 링크를 복사했어요");
  await expect(toast).toBeInViewport({ ratio: 1 });
  await expect(page.locator(".toast")).toHaveCount(1);
  const footer = await page.locator(".desk-footer").boundingBox();
  const bounds = await toast.boundingBox();
  expect(footer!.y - bounds!.y - bounds!.height).toBeCloseTo(44, 0);
  expect(bounds!.y).toBeGreaterThan(
    await panel.evaluate((el) => el.getBoundingClientRect().bottom),
  );
  await toast.getByRole("button", { name: "알림 닫기" }).click();
  await expect(toast).toHaveCount(0);
  await expect(copy).toBeVisible();
  const publish = panel.getByRole("switch", { name: "페이지 공개 전환" });
  await publish.click();
  await expect(publish).toBeChecked();
  const help = panel.getByRole("button", { name: "공유 안내" });
  const tip = page.getByRole("tooltip");
  await expect(panel).not.toContainText("링크가 있는 누구나");
  await expect(publish).toHaveAccessibleDescription(
    "링크가 있는 누구나 볼 수 있어요.",
  );
  await help.hover();
  await expect(tip).toContainText("링크가 있는 누구나 볼 수 있어요.");
  await expect(tip).toContainText("멤버 권한은 하위 페이지에도 적용돼요.");
  await expect(tip).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Escape");
  await expect(tip).toHaveCount(0);
  await expect(panel).toBeVisible();
  await expect(
    panel.getByRole("button", { name: /링크 주소|링크가 있는 누구나/ }),
  ).toHaveCount(0);
  await expect(address).toBeHidden();
  await copy.click();
  expect(await readLink()).toBe(publicLink);
  await publish.click();
  await expect(publish).not.toBeChecked();
  await expect(panel).not.toContainText("나만 볼 수 있어요.");
  await help.hover();
  await expect(tip).toContainText("지금은 나만 볼 수 있어요.");
  await expect(tip).not.toContainText("링크가 있는 누구나");
  await copy.click();
  expect(await readLink()).toBe(privateLink);
  expect(server.failures).toEqual([]);
});

test("a blocked clipboard leaves the full link selected for manual copying", async ({
  page,
}) => {
  await mockWorkspace(page);
  await page.setViewportSize({ width: 320, height: 480 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: undefined });
  });
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toHaveText("PAGE ONE ORIGINAL");
  await page.getByRole("button", { name: "공유", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "페이지 공유" });
  await dialog.getByRole("button", { name: "링크 복사" }).click();
  const address = dialog.getByRole("textbox", { name: "페이지 링크 주소" });
  await expect(address).toBeFocused();
  await expect(address).toBeInViewport({ ratio: 1 });
  await expect(address).toHaveJSProperty("selectionStart", 0);
  await expect(address).toHaveJSProperty("selectionEnd", page.url().length);
  await expect(address).toHaveValue(page.url());
  const toast = page.locator(".editor-scroll-area > .notice-area .toast");
  await expect(toast).toBeVisible();
  expect((await toast.boundingBox())!.y).toBeGreaterThan(
    await dialog.evaluate((el) => el.getBoundingClientRect().bottom),
  );
  await expect(dialog.getByRole("switch")).not.toBeChecked();
  await dialog.getByRole("switch").click();
  await expect(address).toBeHidden();
});

test("invite requires an explicit action, prevents duplicate submissions and preserves failed selections", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  let attempts = 0;
  let release: (() => void) | undefined;
  await page.route("**/api/auth/users?*", (route) =>
    route.fulfill({ json: { data: [colleague] } }),
  );
  await page.route("**/api/pages/page-1/shares/*", async (route) => {
    attempts++;
    expect(route.request().postDataJSON()).toEqual({ permission: "view" });
    await new Promise<void>((resolve) => {
      release = resolve;
    });
    await route.fulfill({
      status: 503,
      json: { error: { code: "UNAVAILABLE", message: "일시적인 오류" } },
    });
  });
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toHaveText("PAGE ONE ORIGINAL");
  await page.getByRole("button", { name: "공유", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "페이지 공유", exact: true });
  await dialog.getByRole("combobox", { name: "Nodi 회원 검색" }).fill("김민지");
  await expect(dialog.getByRole("option", { name: /김민지/ })).toBeVisible();
  await dialog.getByRole("combobox", { name: "Nodi 회원 검색" }).press("Enter");
  await expect(
    dialog.getByRole("button", { name: "초대하기", exact: true }),
  ).toBeFocused();
  expect(attempts).toBe(0);
  await expect(dialog).not.toContainText("하위 페이지");
  const help = dialog.getByRole("button", { name: "공유 안내" });
  await help.hover();
  await expect(page.getByRole("tooltip")).toHaveText(
    "멤버 권한은 하위 페이지에도 적용돼요.",
  );
  await expect(help).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(dialog.getByRole("switch")).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "링크 복사" })).toHaveCount(
    0,
  );
  const inviteRole = dialog.getByRole("button", { name: "초대 권한" });
  await inviteRole.click();
  await expect(page.getByRole("menu", { name: "초대 권한" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(inviteRole).toBeFocused();
  await page.keyboard.press("Escape");
  const search = dialog.getByRole("combobox", { name: "Nodi 회원 검색" });
  await expect(search).toBeFocused();
  await search.fill("김민지");
  await dialog.getByRole("option", { name: /김민지/ }).click();
  await inviteRole.click();
  await expect(page.getByRole("menuitem", { name: /공유 해제/ })).toHaveCount(
    0,
  );
  await page
    .getByRole("menuitemradio", { name: "보기 전용", exact: true })
    .click();
  await dialog.getByRole("button", { name: "초대하기", exact: true }).click();
  await expect.poll(() => attempts).toBe(1);
  await expect(dialog.getByRole("button", { name: "초대 중…" })).toBeDisabled();
  await expect(
    dialog.getByRole("button", { name: "취소", exact: true }),
  ).toBeDisabled();
  release!();
  await expect(dialog.getByRole("alert")).toContainText("초대하지 못했어요");
  await expect(dialog.locator(".sharing-invite-selection")).toContainText(
    "김민지",
  );
  await expect(
    dialog.getByRole("button", { name: "초대하기", exact: true }),
  ).toBeEnabled();
  await dialog.getByRole("button", { name: "취소", exact: true }).click();
  await expect(
    dialog.getByRole("combobox", { name: "Nodi 회원 검색" }),
  ).toBeFocused();
  await expect(dialog.getByRole("button", { name: "링크 복사" })).toBeVisible();
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  expect(attempts).toBe(1);
  expect(server.failures).toEqual([]);
});

for (const width of [1280, 390]) {
  test(`shared workspace and panel fit a ${width}px viewport`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 860 });
    const { server } = await sharedWorkspace(page);
    const bounds = await workspace(page).boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width + 1);
    await expect
      .poll(() =>
        workspace(page).evaluate(
          (element) => element.scrollWidth <= element.clientWidth,
        ),
      )
      .toBe(true);
    await page.screenshot({
      animations: "disabled",
      path: testInfo.outputPath(`sharing-${width}.png`),
    });
    await workspace(page)
      .getByRole("button", { name: "제품팀 문서 공유 관리" })
      .click();
    const dialog = page.getByRole("dialog", {
      name: "페이지 공유",
      exact: true,
    });
    await expect(dialog).toBeVisible();
    const dialogBounds = await dialog.boundingBox();
    expect(dialogBounds!.x).toBeGreaterThanOrEqual(0);
    expect(dialogBounds!.x + dialogBounds!.width).toBeLessThanOrEqual(
      width + 1,
    );
    await expect
      .poll(() =>
        dialog.evaluate(
          (element) => element.scrollWidth <= element.clientWidth,
        ),
      )
      .toBe(true);
    await expect(
      dialog.getByRole("button", { name: "링크 복사" }),
    ).toBeInViewport();
    await page.screenshot({
      animations: "disabled",
      path: testInfo.outputPath(`share-panel-${width}.png`),
    });
    expect(server.failures).toEqual([]);
  });
}

test("dark sharing surfaces preserve contrast in both workspace and panel", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  const { server } = await sharedWorkspace(page, "dark");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(workspace(page)).toHaveCSS("background-image", "none");
  await workspace(page)
    .getByRole("button", { name: "제품팀 문서 하위 페이지 펼치기" })
    .click();
  await page.screenshot({
    animations: "disabled",
    path: testInfo.outputPath("sharing-dark.png"),
  });
  await workspace(page)
    .getByRole("button", { name: "제품팀 문서 공유 관리" })
    .click();
  const dialog = page.getByRole("dialog", { name: "페이지 공유", exact: true });
  await expect(dialog).toHaveCSS("background-color", "rgb(37, 37, 37)");
  await expect(dialog.getByRole("button", { name: "링크 복사" })).toBeVisible();
  await page.screenshot({
    animations: "disabled",
    path: testInfo.outputPath("share-panel-dark.png"),
  });
  expect(server.failures).toEqual([]);
});

test("a member filter limits shared documents and can be cleared", async ({
  page,
}) => {
  const { server } = await sharedWorkspace(page, "light", {
    ...colleague,
    id: "00000000-0000-4000-8000-000000000003",
    name: "윤지훈",
    email: "jihoon@example.invalid",
  });
  const view = workspace(page);
  const trigger = view.getByRole("button", { name: /멤버 필터/ });
  await trigger.click();
  const picker = page.getByRole("dialog", { name: "멤버 필터" });
  await picker.getByRole("button", { name: /김민지/ }).click();
  await expect(trigger).toContainText("김민지");
  await expect(view.getByRole("status")).toHaveText("2개 페이지");
  await expect(
    view.getByRole("button", { name: "브랜드 가이드 페이지 열기" }),
  ).toHaveCount(0);
  await view.getByRole("textbox", { name: "공유 페이지 검색" }).fill("인터뷰");
  await expect(view).toContainText("검색 결과 1개");
  await trigger.click();
  await picker.getByRole("button", { name: "전체 멤버" }).click();
  await expect(trigger).toHaveText("멤버");
  await expect(view).toContainText("검색 결과 1개");
  await view.getByRole("textbox", { name: "공유 페이지 검색" }).clear();
  await expect(view.getByRole("status")).toHaveText("3개 페이지");
  await expect(
    view.getByRole("button", { name: "브랜드 가이드 페이지 열기" }),
  ).toBeVisible();
  expect(server.failures).toEqual([]);
});

test("role labels align and sharing is revoked from the member row", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  const viewer = {
    ...colleague,
    id: "00000000-0000-4000-8000-000000000003",
    name: "윤지훈",
    email: "jihoon@example.invalid",
  };
  const share: ServerShare = {
    pageId: "page-1",
    owner,
    permission: "owner",
    updatedAt: stamp,
    members: [
      { user: colleague, permission: "edit", sharedAt: stamp },
      { user: viewer, permission: "view", sharedAt: stamp },
    ],
  };
  const requests: string[] = [];
  await page.route("**/api/shares", (route) =>
    route.fulfill({ json: { data: [share] } }),
  );
  await page.route("**/api/auth/users?*", (route) =>
    route.fulfill({ json: { data: [colleague, viewer] } }),
  );
  await page.route("**/api/pages/page-1/shares", (route) =>
    route.fulfill({ json: { data: share } }),
  );
  await page.route(
    `**/api/pages/page-1/shares/${colleague.id}`,
    async (route) => {
      requests.push(route.request().method());
      share.members = share.members.filter(
        (member) => member.user.id !== colleague.id,
      );
      await route.fulfill({ status: 204 });
    },
  );
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toHaveText("PAGE ONE ORIGINAL");
  await page.getByRole("button", { name: "공유", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "페이지 공유" });
  const role = dialog.getByRole("button", { name: "김민지 공유 권한" });
  await expect(role).toHaveText("편집 가능");
  const remove = dialog.getByRole("button", { name: "김민지 공유 해제" });
  await expect(remove).toBeVisible();
  await expect(remove).toHaveText("해제");
  await expect(
    dialog.getByRole("button", { name: "테스트 공유 해제" }),
  ).toHaveCount(0);
  await expect(dialog).not.toContainText("초대한 멤버만 볼 수 있어요.");
  const help = dialog.getByRole("button", { name: "공유 안내" });
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(help).toBeFocused();
  await expect(page.getByRole("tooltip")).toContainText(
    "초대한 멤버만 볼 수 있어요.",
  );
  await page.keyboard.press("Tab");
  await expect(page.getByRole("tooltip")).not.toContainText("초대한 멤버만");
  for (const width of [1400, 320]) {
    await page.setViewportSize({ width, height: 720 });
    await expect(remove).toHaveCSS("width", "40px");
    await expect
      .poll(() =>
        dialog.evaluate((panel) => {
          const starts = Array.from(
            panel.querySelectorAll(".share-permission-label"),
            (el) => {
              const range = document.createRange();
              range.selectNodeContents(el.querySelector("span") ?? el);
              return range.getBoundingClientRect().left;
            },
          );
          return starts.length === 3
            ? Math.max(...starts) - Math.min(...starts)
            : Infinity;
        }),
      )
      .toBeLessThan(1);
  }
  await role.press("ArrowDown");
  await expect(
    page.getByRole("menuitemradio", { name: "편집 가능" }),
  ).toBeChecked();
  await page.keyboard.press("End");
  await expect(
    page.getByRole("menuitemradio", { name: "보기 전용" }),
  ).toBeFocused();
  await expect(page.getByRole("menuitem", { name: /공유 해제/ })).toHaveCount(
    0,
  );
  await page.keyboard.press("Escape");
  await expect(role).toBeFocused();
  expect(requests).toEqual([]);
  await remove.click();
  await expect(role).toHaveCount(0);
  await expect(
    page.locator(".editor-scroll-area > .notice-area .toast"),
  ).toContainText("김민지님");
  await expect(
    dialog.getByRole("button", { name: "윤지훈 공유 권한" }),
  ).toHaveText("보기 전용");
  await expect(dialog.getByRole("switch")).not.toBeChecked();
  expect(requests).toEqual(["DELETE"]);
  expect(server.failures).toEqual([]);
});

test("member search waits 250ms after the last input even during Korean composition", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  const queries: string[] = [];
  await page.route("**/api/auth/users?*", async (route) => {
    const query = new URL(route.request().url()).searchParams.get("q");
    if (query) queries.push(query);
    await route.fulfill({ json: { data: [colleague] } });
  });
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toHaveText("PAGE ONE ORIGINAL");
  await page.getByRole("button", { name: "공유", exact: true }).click();
  const input = page.getByRole("combobox", { name: "Nodi 회원 검색" });
  const results = page.getByRole("listbox", { name: "검색된 Nodi 회원" });
  await expect(input).toBeFocused();
  await page.clock.install();
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 150);
  // Firefox's fill() completes a native composition before returning.
  await input.evaluate((field: HTMLInputElement) => {
    field.dispatchEvent(
      new CompositionEvent("compositionstart", { bubbles: true }),
    );
    field.setRangeText("김");
    field.dispatchEvent(
      new InputEvent("input", {
        bubbles: true,
        inputType: "insertCompositionText",
        data: "김",
        isComposing: true,
      }),
    );
  });
  await expect(input).toHaveValue("김");
  await page.clock.runFor(249);
  await expect(results).toHaveCount(0);
  expect(queries).toEqual([]);
  await page.clock.runFor(1);
  await expect(results.getByRole("option", { name: /김민지/ })).toBeVisible();
  await expect.poll(() => queries).toEqual(["김"]);
  // Confirming the syllable must not choose the result or start a second search.
  await input.evaluate((field) => {
    field.dispatchEvent(
      new KeyboardEvent("keydown", {
        bubbles: true,
        key: "Enter",
        isComposing: true,
      }),
    );
    field.dispatchEvent(
      new CompositionEvent("compositionend", { bubbles: true, data: "김" }),
    );
  });
  await page.clock.runFor(250);
  await expect(input).toHaveValue("김");
  expect(queries).toEqual(["김"]);
  await input.fill("김ㅁ");
  await page.clock.runFor(65);
  await input.fill("김민");
  await page.clock.runFor(70);
  await input.fill("김민지");
  await page.clock.runFor(70);
  await input.fill("김민지 ");
  await page.clock.runFor(249);
  await expect(results).toHaveAttribute("aria-busy", "true");
  await expect(results.getByRole("option", { name: /김민지/ })).toBeDisabled();
  await expect(input).not.toHaveAttribute("aria-activedescendant");
  expect(queries).toEqual(["김"]);
  await page.clock.runFor(1);
  await expect.poll(() => queries).toEqual(["김", "김민지"]);
  await expect(results.getByRole("option", { name: /김민지/ })).toBeEnabled();
  await input.fill("minji");
  await expect(results).toBeVisible();
  await input.press("Escape");
  await expect(results).toHaveCount(0);
  await page.clock.runFor(500);
  await expect(input).toBeFocused();
  await input.fill("minji@");
  await input.clear();
  await page.clock.runFor(500);
  await expect(results).toHaveCount(0);
  expect(queries).toEqual(["김", "김민지"]);
  expect(server.failures).toEqual([]);
});

test("member search keeps the panel stable while results narrow from three to one to none", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const server = await mockWorkspace(page);
  const people = [
    { ...colleague, id: "seo", name: "김서준", email: "seo@example.invalid" },
    { ...colleague, id: "yun", name: "김윤아", email: "yun@example.invalid" },
    colleague,
  ];
  let release: (() => void) | undefined;
  await page.route("**/api/auth/users?*", async (route) => {
    const query = new URL(route.request().url()).searchParams.get("q");
    if (query === "김민") {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
    }
    const data = query
      ? people.filter((user) => user.name.includes(query))
      : [];
    await route.fulfill({ json: { data } });
  });
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toHaveText("PAGE ONE ORIGINAL");
  await page.getByRole("button", { name: "공유", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "페이지 공유" });
  const input = panel.getByRole("combobox", { name: "Nodi 회원 검색" });
  const results = panel.getByRole("listbox", { name: "검색된 Nodi 회원" });
  const options = results.getByRole("option");
  const height = await panel.evaluate((el) => el.offsetHeight);
  const members = panel.getByRole("heading", { name: /접근 권한/ });
  await expect(members).toBeVisible();
  await input.fill("김");
  await expect(options).toHaveCount(3);
  await expect(options.first()).toBeEnabled();
  await expect(members).toBeHidden();
  await expect(panel).toHaveJSProperty("offsetHeight", height);
  await input.press("ArrowUp");
  await expect(options.last()).toHaveAttribute("aria-selected", "true");
  await expect(options.last()).toBeInViewport({ ratio: 1 });
  const originalList = await results.elementHandle();

  await input.fill("김민");
  await expect.poll(() => Boolean(release)).toBe(true);
  await expect(results).toHaveAttribute("aria-busy", "true");
  await expect(options).toHaveCount(3);
  await expect(options.first()).toBeVisible();
  await expect(options.first()).toBeDisabled();
  await expect(input).not.toHaveAttribute("aria-activedescendant");
  await input.press("Enter");
  await expect(input).toHaveValue("김민");
  await expect(panel).toHaveJSProperty("offsetHeight", height);
  release!();
  await expect(options).toHaveCount(1);
  await expect(options).toContainText("김민지");
  await expect(options).toBeEnabled();
  await expect(panel).toHaveJSProperty("offsetHeight", height);

  await input.fill("김민석");
  await expect(results).toContainText("초대할 수 있는 회원이 없어요.");
  await expect(options).toHaveCount(0);
  await expect(panel).toHaveJSProperty("offsetHeight", height);
  expect(await originalList.evaluate((el) => el.isConnected)).toBe(true);
  await input.clear();
  await expect(results).toHaveCount(0);
  await expect(members).toBeVisible();
  await expect(panel).toHaveJSProperty("offsetHeight", height);
  expect(server.failures).toEqual([]);
});

test("mixed permissions leave room for the member and actions at 320px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 780 });
  const viewer = {
    ...colleague,
    id: "00000000-0000-4000-8000-000000000003",
    name: "윤지훈",
    email: "jihoon@example.invalid",
  };
  const { server } = await sharedWorkspace(page, "light", viewer, viewer);
  const view = workspace(page);
  const parent = view.locator('[data-shared-page-id="page-1"]');
  await parent.getByRole("button", { name: /하위 페이지 펼치기/ }).click();
  for (const mode of ["list", "cards"]) {
    if (mode === "cards") {
      await view.getByRole("button", { name: "카드로 보기" }).click();
    }
    for (const id of ["page-1", "page-2"]) {
      const row = view.locator(`[data-shared-page-id="${id}"]`);
      const name = row.locator(".sharing-person-name");
      const role = row.locator(".sharing-role");
      await expect(name).toHaveText("김민지");
      await expect(role).toContainText("편집 1 · 보기 1");
      expect(
        await name.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
      const roleBounds = await role.boundingBox();
      const actionBounds = await row
        .locator(".sharing-expand, .sharing-manage")
        .first()
        .boundingBox();
      expect(roleBounds!.x + roleBounds!.width).toBeLessThanOrEqual(
        actionBounds!.x,
      );
    }
  }
  await view.getByRole("button", { name: "멤버 필터" }).click();
  await page
    .getByRole("button", { name: /윤지훈/ })
    .first()
    .click();
  await expect(parent.locator(".sharing-role")).toContainText("보기 전용");
  await expect(parent.locator(".sharing-person-name")).toHaveText("윤지훈");
  expect(server.failures).toEqual([]);
});

test("the shared list keeps expanded notes through search, filtering and card view", async ({
  page,
}) => {
  const { server } = await sharedWorkspace(page);
  const view = workspace(page);
  const child = view.getByRole("button", {
    name: "사용자 인터뷰 노트 페이지 열기",
  });
  const search = view.getByRole("textbox", { name: "공유 페이지 검색" });
  await view
    .getByRole("button", { name: "제품팀 문서 하위 페이지 펼치기" })
    .click();
  await expect(child).toBeVisible();
  await search.fill("브랜드");
  await expect(child).toHaveCount(0);
  await view.getByRole("button", { name: "공유 페이지 검색어 지우기" }).click();
  await expect(search).toBeFocused();
  await expect(child).toBeVisible();
  await view.getByRole("button", { name: "공유받음 1" }).click();
  await expect(child).toHaveCount(0);
  await view.getByRole("button", { name: "전체 3" }).click();
  await expect(child).toBeVisible();
  await view.getByRole("button", { name: "카드로 보기" }).click();
  await expect(view.locator(".home-thumbnail")).toHaveCount(3);
  await expect(child).toContainText("제품팀 문서 / 하위 페이지");
  await view.getByRole("button", { name: "목록으로 보기" }).click();
  await expect(
    view.getByRole("button", { name: "제품팀 문서 하위 페이지 접기" }),
  ).toHaveAttribute("aria-expanded", "true");
  await expect(child).toBeVisible();
  expect(server.failures).toEqual([]);
});

test("the shared list searches the other person's email and restores focus after an empty search", async ({
  page,
}) => {
  const { server } = await sharedWorkspace(page, "light", {
    ...colleague,
    id: "00000000-0000-4000-8000-000000000003",
    name: "윤지훈",
    email: "jihoon@example.invalid",
  });
  const view = workspace(page);
  const search = view.getByRole("textbox", { name: "공유 페이지 검색" });
  await search.fill(" JIHOON@example.invalid ");
  await expect(view.getByRole("status")).toHaveText("검색 결과 1개");
  await expect(
    view.getByRole("button", { name: "브랜드 가이드 페이지 열기" }),
  ).toBeVisible();
  await search.fill("테스트");
  await expect(view.getByRole("status")).toHaveText("검색 결과 0개");
  await view.getByRole("button", { name: "검색 초기화" }).click();
  await expect(search).toBeFocused();
  await expect(view.getByRole("status")).toHaveText("3개 페이지");
  expect(server.failures).toEqual([]);
});
