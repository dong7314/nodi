import { expect, test } from "@playwright/test";
import { documentEditor, mockWorkspace } from "./workspace-fixture";

for (const env of [
  { os: "macOS", platform: "MacIntel", apple: true },
  { os: "Windows", platform: "Win32", apple: false },
  { os: "iPadOS", platform: "MacIntel", apple: true },
  { os: "iPhone", platform: "iPhone", apple: true },
  { os: "Android", platform: "Linux armv8l", apple: false },
  { os: "Linux", platform: "Linux x86_64", apple: false },
]) {
  test(`${env.os} search and slash hints match the keyboard layout`, async ({
    page,
  }) => {
    await page.addInitScript(({ os, platform }) => {
      Object.defineProperties(navigator, {
        platform: { value: platform },
        userAgent: { value: "Mozilla/5.0 (" + os + ")" },
        userAgentData: { value: undefined },
      });
    }, env);
    const server = await mockWorkspace(page);
    await page.goto("/?page=page-1");
    const editor = documentEditor(page);
    await expect(editor).toHaveText("PAGE ONE ORIGINAL");
    const search = env.apple ? "⌘ K" : "Ctrl+K";
    const sidebar = env.apple ? "⌘ \\" : "Ctrl+\\";
    const modifier = env.apple ? "Meta" : "Control";
    await expect(page.locator(".search-trigger kbd")).toHaveText(search);
    const closeSidebar = page.getByRole("button", { name: "사이드바 닫기" });
    await expect(closeSidebar).toHaveAttribute(
      "data-nodi-tooltip",
      `사이드바 닫기 (${sidebar})`,
    );
    await page.keyboard.press(modifier + "+Backslash");
    await expect(
      page.getByRole("button", { name: "사이드바 열기" }),
    ).toHaveAttribute("data-nodi-tooltip", `사이드바 열기 (${sidebar})`);
    await expect(
      page.getByRole("button", { name: "노트 검색", exact: true }),
    ).toHaveAttribute("data-nodi-tooltip", `노트 검색 (${search})`);
    await page.keyboard.press(modifier + "+Backslash");
    await expect(closeSidebar).toBeVisible();
    await expect(page.getByRole("button", { name: "취소선" })).toHaveAttribute(
      "data-nodi-tooltip",
      env.apple ? "취소선 (⇧ ⌘ S)" : "취소선 (Ctrl+Shift+S)",
    );
    await page.keyboard.press(modifier + "+k");
    const dialog = page.getByRole("dialog", { name: "워크스페이스 검색" });
    await expect(dialog.locator(".workspace-search-command kbd")).toHaveText(
      search,
    );
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await editor.locator("p").first().click();
    await page.keyboard.press(modifier + "+End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("/");
    const menu = page.locator(".bn-suggestion-menu");
    await expect(menu).toBeVisible();
    await expect(menu).toContainText(env.apple ? "⌥ ⌘ 1" : "Ctrl+Alt+1");
    await expect(menu).toContainText(env.apple ? "⇧ ⌘ 8" : "Ctrl+Shift+8");
    expect(server.failures).toEqual([]);
  });
}

test("the editor handles strikethrough before the workspace save action", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  await page.goto("/?page=page-1");
  const editor = documentEditor(page);
  await expect(editor).toHaveText("PAGE ONE ORIGINAL");
  await editor
    .locator("p")
    .first()
    .click({ position: { x: 16, y: 12 } });
  await page.keyboard.press("Shift+ArrowRight");
  await expect(
    page.locator(".desk-footer .bn-formatting-toolbar"),
  ).toBeVisible();
  await page.keyboard.press("ControlOrMeta+Shift+S");
  await expect(editor.locator("s")).toHaveCount(1);
  await expect(page.locator(".toast")).toHaveCount(0);
  expect(server.failures).toEqual([]);
});
