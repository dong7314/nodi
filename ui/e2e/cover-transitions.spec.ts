import { expect, test, type Page } from "@playwright/test";
import type { CoverTheme } from "../src/features/page-settings/covers";
import { documentEditor, mockWorkspace } from "./workspace-fixture";

async function setup(page: Page, initial: CoverTheme = "calm-lake") {
  const server = await mockWorkspace(page);
  server.pages["page-1"].settings.cover = initial;
  await page.addInitScript(() =>
    localStorage.setItem("nodi:show-covers", "true"),
  );
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  await page.getByRole("button", { name: "페이지 설정", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "페이지 설정" });
  await panel.getByRole("tab", { name: "커버", exact: true }).click();
  const choice = (name: string) =>
    panel.getByRole("button", { name, exact: true });
  const preview = panel.locator(".cover-current .appearance-art");
  const banner = page.locator(".editor-stage .cover");
  return { server, choice, preview, banner };
}

test("hover blends just the preview, click blends the banner, and cropping stays live", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const { server, choice, preview, banner } = await setup(page);
  // Hold each fade in the middle to inspect both backgrounds without racing a frame.
  await page.addStyleTag({
    content:
      ".cover-fade { animation-play-state: paused; animation-delay: -80ms; }",
  });
  const sail = choice("수평선");
  await sail.hover();
  const previewLayer = preview.locator(".cover-fade");
  await expect(previewLayer).toHaveCSS(
    "background-image",
    /thumbs\/calm-sail\.webp/,
  );
  await expect(preview).toHaveCSS(
    "background-image",
    /thumbs\/calm-lake\.webp/,
  );
  await expect(previewLayer).toHaveCSS("opacity", /^0\.[0-9]+$/);
  await expect(banner.locator(".cover-fade")).toHaveCount(0);
  expect(server.writes.filter((w) => w.patch.settings)).toEqual([]);
  const finish = (root: typeof preview) =>
    root.evaluate((el) => {
      el.getAnimations({ subtree: true }).forEach((animation) =>
        animation.finish(),
      );
    });
  await finish(preview);
  await expect(previewLayer).toHaveCount(0);
  await sail.click();
  const bannerLayer = banner.locator(".cover-fade");
  await expect(bannerLayer).toHaveCSS(
    "background-image",
    /covers\/calm-sail\.webp/,
  );
  await expect(bannerLayer).toHaveCSS("opacity", /^0\.[0-9]+$/);
  await expect(banner).toHaveCSS("background-image", /covers\/calm-lake\.webp/);
  await finish(banner);
  await expect(bannerLayer).toHaveCount(0);
  await expect(banner).toHaveCSS("background-image", /covers\/calm-sail\.webp/);
  await choice("위치 조정").click();
  await page.getByRole("slider", { name: "커버 세로 위치" }).press("End");
  await expect(banner).toHaveCSS("background-position", "50% 100%");
  await expect(bannerLayer).toHaveCount(0);
  await expect(previewLayer).toHaveCount(0);
  expect(server.failures).toEqual([]);
});

test("a slow previous photo cannot cover a newer selection", async ({
  page,
}) => {
  let release!: () => void;
  const delayed = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/covers/calm-sail.webp", async (route) => {
    await delayed;
    await route.continue();
  });
  const { server, choice, banner } = await setup(page);
  const loading = page.waitForRequest("**/covers/calm-sail.webp");
  const response = page.waitForResponse("**/covers/calm-sail.webp");
  await choice("수평선").click();
  await loading;
  try {
    await expect(banner).toHaveCSS("background-image", /calm-lake\.webp/);
    await choice("단색").click();
    await choice("세이지").click();
    await expect(banner).toHaveCSS("background-color", "rgb(166, 197, 179)");
  } finally {
    release();
  }
  await (await response).finished();
  await expect.poll(() => server.pages["page-1"].settings.cover).toBe("sage");
  await expect(banner.locator(".cover-fade")).toHaveCount(0);
  await expect(banner).toHaveCSS("background-image", "none");
  expect(server.failures).toEqual([]);
});

test("a new selection can interrupt a fade without resetting the current blend", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const { choice, banner } = await setup(page, "none");
  await page.addStyleTag({
    content:
      ".cover-fade { animation-play-state: paused; animation-delay: -100ms; }",
  });
  await choice("단색").click();
  await choice("세이지").click();
  await expect(banner).toHaveCSS("animation-name", "cover-reveal");
  const layers = banner.locator(".cover-fade");
  await expect(layers).toHaveCount(1);
  await choice("청록").click();
  await expect(layers).toHaveCount(2);
  await expect(layers.first()).toHaveCSS(
    "background-color",
    "rgb(166, 197, 179)",
  );
  await expect(layers.last()).toHaveCSS(
    "background-color",
    "rgb(66, 116, 117)",
  );
  await layers.last().evaluate((el) => el.getAnimations()[0].finish());
  await expect(layers).toHaveCount(0);
  await expect(banner).toHaveCSS("background-color", "rgb(66, 116, 117)");
});

test("reduced motion skips both the first reveal and subsequent fades", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { choice, preview, banner } = await setup(page, "none");
  await choice("단색").click();
  await choice("세이지").hover();
  await expect(preview).toHaveCSS("background-color", "rgb(166, 197, 179)");
  await choice("세이지").click();
  await expect(banner).toHaveCSS("animation-name", "none");
  await choice("청록").click();
  await expect(banner).toHaveCSS("background-color", "rgb(66, 116, 117)");
  await expect(page.locator(".cover-fade")).toHaveCount(0);
});
