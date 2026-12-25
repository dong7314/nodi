import { expect, test, type Locator } from "@playwright/test";
import { documentEditor, mockWorkspace } from "./workspace-fixture";

async function typeSizes(container: Locator) {
  return container
    .locator(".title-input, .page-preview-title, .bn-editor .bn-inline-content")
    .evaluateAll((elements) =>
      elements.map((el) => parseFloat(getComputedStyle(el).fontSize)),
    );
}

test("small text scales the title, all heading levels, paragraphs and lists together", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  const note = server.pages["page-1"];
  for (const level of [1, 2, 3, 4, 5, 6] as const) {
    note.blocks.push({
      id: `heading-${level}`,
      type: "heading",
      props: { level },
      content: `제목 ${level}`,
    });
  }
  note.blocks.push({ id: "list", type: "bulletListItem", content: "목록" });
  await page.setViewportSize({ width: 1480, height: 880 });
  await page.goto("/?page=page-1");
  const stage = page.locator(".editor-stage");
  await expect(documentEditor(page)).toContainText("목록");
  const initial = await typeSizes(stage);
  expect(initial).toEqual([30, 15, 26, 20, 18, 16, 13.5, 12, 15]);

  await page.getByRole("button", { name: "페이지 설정", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "페이지 설정" });
  await panel.getByRole("button", { name: "작게", exact: true }).click();
  const small = await typeSizes(stage);
  expect(small).toHaveLength(initial.length);
  small.forEach((size, i) =>
    expect(size).toBeCloseTo((initial[i] * 14) / 15, 1),
  );
  await panel.getByRole("button", { name: "기본", exact: true }).click();
  expect(await typeSizes(stage)).toEqual(initial);
  expect(server.failures).toEqual([]);
});

test("preview and parent scale independently, with a taller cover only on the covered page", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  const parent = server.pages["page-1"];
  const child = server.pages["page-2"];
  parent.settings.cover = "none";
  parent.blocks.push({
    id: "child-link",
    type: "childPage",
    props: { pageId: child.id, title: child.title },
  } as never);
  child.parentId = parent.id;
  child.settings.smallText = true;
  child.settings.cover = "beach";
  child.blocks.unshift({
    id: "subheading",
    type: "heading",
    props: { level: 2 },
    content: "작은 제목",
  });
  await page.addInitScript(() =>
    localStorage.setItem("nodi:show-covers", "true"),
  );
  await page.setViewportSize({ width: 1480, height: 880 });
  await page.goto("/?page=page-1");
  const stage = page.locator(".editor-stage");
  await expect(stage.locator(".page-symbol .page-glyph")).toHaveCSS(
    "width",
    "34px",
  );
  await expect(stage.locator(".cover")).toHaveCount(0);
  await stage.locator(".child-page-block").click();
  const preview = page.getByRole("dialog", { name: /페이지 미리보기$/ });
  await expect(preview.locator("h2")).toHaveText("작은 제목");
  const [title, heading, paragraph] = await typeSizes(preview);
  expect(title).toBe(28);
  expect(heading).toBeCloseTo((20 * 14) / 15, 1);
  expect(paragraph).toBe(14);
  await expect(stage.locator(".title-input")).toHaveCSS("font-size", "30px");
  await expect(stage.locator("p").first()).toHaveCSS("font-size", "15px");
  const height = (cover: Locator) => cover.evaluate((el) => el.clientHeight);
  await expect.poll(() => height(preview.locator(".preview-cover"))).toBe(211);
  await preview.getByRole("button", { name: "탭에서 열기" }).click();
  await expect(stage.locator("h2")).toHaveText("작은 제목");
  const cover = stage.locator(".cover");
  expect(await height(cover)).toBe(211);
  await page.setViewportSize({ width: 390, height: 812 });
  await expect.poll(() => height(cover)).toBe(140);
  expect((await typeSizes(stage))[0]).toBeCloseTo((24 * 14) / 15, 1);
  expect(server.failures).toEqual([]);
});
