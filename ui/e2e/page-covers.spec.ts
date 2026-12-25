import { expect, test, type Page } from "@playwright/test";
import { documentEditor, mockWorkspace } from "./workspace-fixture";

async function openGallery(page: Page) {
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  await page.getByRole("button", { name: "페이지 설정", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "페이지 설정" });
  await panel.getByRole("tab", { name: "커버" }).click();
  return panel;
}

test("the cover divider lines up with the editor footer with and without motion controls", async ({
  page,
}) => {
  await mockWorkspace(page);
  await page.setViewportSize({ width: 1440, height: 820 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/?page=page-1");
  const panel = await openGallery(page);
  const aligned = async () => {
    const editor = await page.locator(".desk-footer").boundingBox();
    const settings = await panel.locator(".cover-preferences").boundingBox();
    expect(settings?.y).toBe(editor?.y);
  };
  await expect(panel.locator(".cover-preferences")).toBeVisible();
  await aligned();
  await panel.getByRole("button", { name: "일러스트", exact: true }).click();
  await panel.getByRole("button", { name: "여름 하늘 일러스트" }).click();
  await expect(
    panel.getByRole("checkbox", { name: "일러스트 움직임" }),
  ).toBeVisible();
  await aligned();
  await page.setViewportSize({ width: 1220, height: 480 });
  await aligned();
});

test("photo crop follows the page, resets on replacement, and survives reload", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  await page.goto("/?page=page-1");
  const panel = await openGallery(page);
  const choice = (name: string) =>
    panel.getByRole("button", { name, exact: true });
  await choice("사진").click();
  await choice("바다").click();
  const adjust = choice("위치 조정");
  await adjust.click();
  const slider = panel.getByRole("slider", { name: "커버 세로 위치" });
  await expect(slider).toBeFocused();
  await slider.press("End");
  const banner = page.locator(".editor-stage .cover--beach");
  const position = (percent: number) => "50% " + percent + "%";
  await expect(banner).toHaveCSS("background-position", position(100));
  await expect(panel.locator(".cover-current .appearance-art")).toHaveCSS(
    "background-position",
    position(100),
  );
  await choice("가운데").click();
  await expect(banner).toHaveCSS("background-position", position(50));
  await slider.press("ArrowLeft");
  await slider.press("Escape");
  await expect(adjust).toBeFocused();
  await expect
    .poll(() => server.pages["page-1"].settings.coverPosition)
    .toBe(49);
  await page.reload();
  await expect(banner).toHaveCSS("background-position", position(49));
  await openGallery(page);
  await choice("단색").click();
  await choice("세이지").click();
  await expect(adjust).toHaveCount(0);
  await expect.poll(() => server.pages["page-1"].settings.cover).toBe("sage");
  expect(server.pages["page-1"].settings.coverPosition).toBeUndefined();
  expect(server.pages["page-2"].settings.coverPosition).toBeUndefined();
  expect(server.failures).toEqual([]);
});

test("filtering the narrow gallery keeps focused choices clear of the preview", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/?page=page-1");
  const panel = await openGallery(page);
  const groups = panel.getByRole("group", { name: "커버 종류" });
  const select = (name: string) =>
    groups.getByRole("button", { name, exact: true }).click();
  for (const name of ["사진", "일러스트", "단색"]) {
    await select(name);
    const choices = panel
      .getByRole("region", { name, exact: true })
      .getByRole("button");
    await choices.first().press("End");
    await expect(choices.last()).toBeFocused();
    await expect(choices.last()).toBeInViewport({ ratio: 0.999 });
    await expect(groups).toBeInViewport({ ratio: 0.999 });
    await expect(panel.locator(".cover-current")).toBeInViewport({
      ratio: 0.999,
    });
  }
  await select("전체");
  await expect(panel.getByRole("region")).toHaveCount(3);
  expect(server.writes.filter((w) => w.patch.settings)).toEqual([]);
  expect(server.failures).toEqual([]);
});

test("the selected cover stays visible when motion controls appear and the gallery reopens", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  await page.setViewportSize({ width: 390, height: 720 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/?page=page-1");
  const panel = await openGallery(page);
  const choice = (name: string) =>
    panel.getByRole("button", { name, exact: true });
  await choice("사진").click();
  await choice("달이 뜬 밤").click();
  await expect(page.locator(".editor-stage .cover")).toHaveCSS(
    "background-image",
    /soft-moon\.webp/,
  );
  await choice("일러스트").click();
  const lastScene = choice("초승달과 별똥별 일러스트");
  await lastScene.scrollIntoViewIfNeeded();
  await lastScene.click();
  await expect(
    panel.getByRole("checkbox", { name: "일러스트 움직임" }),
  ).toBeVisible();
  await expect(lastScene).toBeInViewport({ ratio: 0.99 });
  await expect
    .poll(() => server.pages["page-1"].settings.cover)
    .toBe("still-orbit");

  await page.reload();
  await openGallery(page);
  await expect(lastScene).toHaveAttribute("aria-pressed", "true");
  await expect(lastScene).toBeInViewport({ ratio: 0.99 });
  await expect(panel.locator(".cover-current")).toBeInViewport({ ratio: 0.99 });
  await choice("단색").click();
  await choice("차콜").click();
  await expect(page.locator(".editor-stage .cover")).toHaveCSS(
    "background-color",
    "rgb(52, 56, 62)",
  );
  await expect
    .poll(() => server.pages["page-1"].settings.cover)
    .toBe("charcoal");
  expect(server.pages["page-2"].settings.cover).toBe("paper");
  expect(server.failures).toEqual([]);
});

test("motion is limited to the banner and follows device and browser preferences", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/?page=page-1");
  const panel = await openGallery(page);
  await panel.getByRole("button", { name: "일러스트", exact: true }).click();
  await panel
    .getByRole("button", { name: "여름 하늘 일러스트", exact: true })
    .click();
  const banner = page.locator(".editor-stage .cover");
  const animation = /still-summer\.svg\?motion#play/;
  await expect(banner).toHaveCSS("background-image", animation);
  await expect(panel.locator(".cover-current .appearance-art")).not.toHaveCSS(
    "background-image",
    animation,
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(banner).not.toHaveCSS("background-image", animation);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await panel.getByRole("checkbox", { name: "일러스트 움직임" }).press("Space");
  await expect(banner).not.toHaveCSS("background-image", animation);
  await expect
    .poll(() => server.pages["page-1"].settings.cover)
    .toBe("still-summer");
  await page.reload();
  await expect(banner).toHaveCSS("background-image", /still-summer\.svg["')]/);
  expect(server.pages["page-2"].settings.cover).toBe("paper");
  expect(server.failures).toEqual([]);
});
