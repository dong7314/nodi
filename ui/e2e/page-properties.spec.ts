import { test, expect, type Page, type Locator } from "@playwright/test";
import { mockWorkspace, documentEditor, openPage } from "./workspace-fixture";

async function openSettings(page: Page) {
  await page.getByRole("button", { name: "페이지 설정", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "페이지 설정", exact: true });
  await expect(panel).toBeVisible();
  return panel;
}

const button = (where: Page | Locator, name: string) =>
  where.getByRole("button", { name, exact: true });

test("status choices survive renaming, deselection and reload without changing another page", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  server.pages["page-1"].settings.showProperties = true;
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  const panel = await openSettings(page);
  const trigger = panel.getByRole("combobox", { name: "페이지 상태" });
  await trigger.click();
  const search = page.getByRole("textbox", { name: "상태 검색 또는 추가" });
  await search.fill("진행");
  await expect(page.getByRole("option", { name: "진행 중" })).toBeVisible();
  await button(page, "검색어 지우기").click();
  await expect(search).toHaveValue("");
  await expect(search).toBeFocused();
  await expect(page.getByRole("option", { name: "초안" })).toBeVisible();
  await search.fill("  검토 대기  ");
  const preview = button(page, "검토 대기 추가").locator(".page-choice-status");
  await expect(preview).toHaveText("검토 대기");
  const tone = await preview.getAttribute("data-tone");
  await search.press("Enter");
  await expect(trigger).toHaveText("검토 대기");
  await expect(trigger.locator(".page-choice-status")).toHaveAttribute(
    "data-tone",
    tone!,
  );
  await trigger.click();
  await button(page, "검토 대기 수정").click();
  const name = page.getByRole("textbox", { name: "상태 이름" });
  await name.fill("완료");
  await expect(button(page, "저장")).toBeDisabled();
  await name.fill("승인 요청");
  await button(page, "초록").click();
  await button(page, "저장").click();
  await expect(trigger.locator("[data-tone=green]")).toHaveText("승인 요청");
  await expect(button(page, "상태 해제")).toHaveCount(0);
  await page.getByRole("option", { name: "승인 요청", selected: true }).click();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(trigger).toHaveText("상태 선택");
  await expect.poll(() => server.pages["page-1"].settings.status).toBe("");
  await page.reload();
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  await page.locator(".document-metadata summary").click();
  const status = page.locator(".property-status").getByRole("combobox");
  await status.click();
  await page.getByRole("option", { name: "승인 요청" }).click();
  await expect(status.locator("[data-tone=green]")).toHaveText("승인 요청");
  await status.click();
  await button(page, "승인 요청 수정").click();
  await button(page, "삭제").click();
  await button(page, "취소").click();
  await button(page, "삭제").click();
  await button(page, "삭제").click();
  await expect(page.getByRole("option", { name: "승인 요청" })).toHaveCount(0);
  await expect(status).toHaveText("상태 선택");
  await expect
    .poll(() =>
      server.pages["page-1"].settings.statusOptions?.map((o) => o.name),
    )
    .toEqual(["초안", "진행 중", "완료"]);
  expect(server.pages["page-2"].settings.statusOptions).toBeUndefined();
  expect(server.pages["page-2"].settings.status).toBe("초안");
  expect(server.failures).toEqual([]);
});

test("tags on a shared page include unfamiliar saved values and never copy unused personal tags", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  const first = server.pages["page-1"];
  first.permission = "edit";
  first.ownerId = "owner-two";
  first.settings.tags = ["협업"];
  first.settings.showProperties = true;
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  const panel = await openSettings(page);
  const tags = button(panel, "태그 편집");
  await expect(tags).toHaveText("협업");
  await tags.click();
  const search = page.getByRole("textbox", { name: "태그 검색 또는 추가" });
  await search.fill("프로젝트 A");
  const add = button(page, "프로젝트 A 추가");
  await expect(add.locator(".page-choice-tag")).toHaveText("프로젝트 A");
  await add.click();
  await expect(search).toBeFocused();
  await expect(tags).toContainText("프로젝트 A");
  await search.fill(" 프로젝트 a ");
  await expect(page.locator(".choice-create")).toHaveCount(0);
  await search.press("Escape");
  await expect(search).toHaveValue("");
  await button(page, "프로젝트 A 수정").click();
  await button(page, "주황").click();
  await page.getByRole("textbox", { name: "태그 이름" }).fill("리서치");
  await button(page, "저장").click();
  await expect(tags.locator("[data-tone=orange]")).toHaveText("리서치");
  await page.getByRole("option", { name: "협업" }).click();
  await expect
    .poll(() => server.pages["page-1"].settings.tags)
    .toEqual(["리서치"]);
  expect(server.pages["page-1"].settings.tagOptions).toEqual([
    { name: "협업", color: "gray" },
    { name: "리서치", color: "orange" },
  ]);
  await page.keyboard.press("Escape");
  await button(page, "페이지 설정 닫기").click();
  await openPage(page, "page-2", "PAGE TWO ORIGINAL");
  // Shared notes are not in the personal notebook. Revisit via browser history.
  await page.goBack();
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  await page.locator(".document-metadata summary").click();
  const docTags = button(page.locator(".document-metadata"), "태그 편집");
  await expect(docTags).toHaveText("리서치");
  await docTags.click();
  await page.getByRole("option", { name: "협업" }).click();
  await button(page, "리서치 수정").click();
  await button(page, "삭제").click();
  await button(page, "삭제").click();
  await expect(docTags).toHaveText("협업");
  await expect
    .poll(() => server.pages["page-1"].settings.tagOptions)
    .toEqual([{ name: "협업", color: "gray" }]);
  expect(server.pages["page-2"].settings.tags).toEqual([]);
  expect(server.failures).toEqual([]);
});

test("removing a property hides only that field and restoring it keeps its value", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  Object.assign(server.pages["page-1"].settings, {
    showProperties: true,
    tags: ["기획"],
    status: "승인",
  });
  await page.setViewportSize({ width: 320, height: 660 });
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  const panel = await openSettings(page);
  await button(panel, "속성 편집").click();
  await panel
    .getByRole("checkbox", { name: "태그", exact: true })
    .press("Space");
  await button(panel, "속성 편집 완료").click();
  await expect(button(panel, "태그 편집")).toHaveCount(0);
  await button(page, "페이지 설정 닫기").click();
  await expect
    .poll(() => server.pages["page-1"].settings.hiddenProperties)
    .toEqual(["tags"]);
  await page.reload();
  await page.locator(".document-metadata summary").click();
  await expect(page.locator(".property-tags")).toHaveCount(0);
  await expect(page.locator(".property-status")).toContainText("승인");
  await openSettings(page);
  await button(panel, "속성 편집").click();
  await panel
    .getByRole("checkbox", { name: "태그", exact: true })
    .press("Space");
  await button(panel, "속성 편집 완료").click();
  await expect(button(panel, "태그 편집")).toHaveText("기획");
  expect(server.pages["page-2"].settings.hiddenProperties).toBeUndefined();
  expect(server.failures).toEqual([]);
});
