import { expect, test, type Page } from "@playwright/test";
import { documentEditor, mockWorkspace } from "./workspace-fixture";

async function closeDialog(page: Page, name: string) {
  const dialog = page.getByRole("dialog");
  const close = dialog.getByRole("button", { name, exact: true });
  await expect(close).toBeVisible();
  // Layout dimensions stay stable throughout the entry transition.
  await expect(close).toHaveJSProperty("offsetWidth", 32);
  await expect(close).toHaveJSProperty("offsetHeight", 32);
  await close.click();
  await expect(dialog).toHaveCount(0);
}

test("workspace dialogs use consistent close and settings action sizes", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  await page.goto("/?page=page-1");
  await page.getByRole("button", { name: "프로필 설정 열기" }).click();
  const settings = page.getByRole("dialog", { name: "설정", exact: true });
  // The wider title-to-message spacing belongs only to confirmations.
  const passwordHeading = settings
    .locator(".workspace-settings-section-heading > span")
    .filter({ hasText: "비밀번호 변경" });
  await expect(passwordHeading).toHaveCSS("row-gap", "3px");
  for (const name of ["취소", "프로필 저장", "로그아웃"]) {
    const action = settings.getByRole("button", { name, exact: true });
    await expect(action).toHaveJSProperty("offsetHeight", 32);
    await expect(action).toHaveCSS("padding-inline-start", "12px");
    await expect(action).toHaveCSS("padding-inline-end", "12px");
  }
  await closeDialog(page, "설정 닫기");
  await page.keyboard.press("ControlOrMeta+k");
  await closeDialog(page, "검색 닫기");
  await page.getByRole("button", { name: "받은 편지함", exact: true }).click();
  await closeDialog(page, "받은 편지함 닫기");
  expect(server.failures).toEqual([]);
});

test("page panels keep the same close target while editing a note", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  await page.goto("/?page=page-1");
  const editor = documentEditor(page);
  await expect(editor).toHaveText("PAGE ONE ORIGINAL");
  await page.getByRole("button", { name: "페이지 설정", exact: true }).click();
  await page.getByRole("button", { name: "페이지 날짜" }).click();
  const picker = page.locator(".shadcn-date-content");
  for (const name of ["오늘", "지우기", "적용"]) {
    await expect(
      picker.getByRole("button", { name, exact: true }),
    ).toHaveJSProperty("offsetHeight", 32);
  }
  await page.keyboard.press("Escape");
  await expect(picker).toHaveCount(0);
  await closeDialog(page, "페이지 설정 닫기");
  await page.getByRole("button", { name: "공유", exact: true }).click();
  await expect(
    page.getByRole("dialog").getByRole("button", { name: "링크 복사" }),
  ).toHaveJSProperty("offsetHeight", 32);
  await closeDialog(page, "공유 닫기");
  await page
    .locator('[data-sidebar-page-id="page-2"]')
    .first()
    .click({ button: "right" });
  await page.getByRole("menuitem", { name: "옆에서 열기" }).click();
  await closeDialog(page, "페이지 미리보기 닫기");
  await editor.click();
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "블록에 댓글 달기", exact: true })
    .click();
  await closeDialog(page, "댓글 닫기");
  await expect(editor).toHaveText("PAGE ONE ORIGINAL");
  expect(server.failures).toEqual([]);
});

test("home reset explains what cannot be restored and cancels without changing the note", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  await page.goto("/?page=quick-note");
  const editor = documentEditor(page);
  await expect(editor).toHaveText("HOME ORIGINAL");
  await page
    .locator(".memo-heading")
    .click({ button: "right", position: { x: 2, y: 2 } });
  await page.getByRole("menuitem", { name: "홈 메모 초기화" }).click();
  const dialog = page.getByRole("dialog", { name: "홈 메모 초기화" });
  await expect(dialog).toHaveAccessibleDescription(
    /휴지통에서는 복원할 수 없어요/,
  );
  await expect(
    dialog.getByRole("button", { name: "초기화", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(editor).toHaveText("HOME ORIGINAL");
  expect(server.pages["quick-note"].archived).toBe(false);
  expect(server.failures).toEqual([]);
});
