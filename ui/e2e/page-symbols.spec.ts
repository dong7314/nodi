import { expect, test } from "@playwright/test";
import {
  inkColors,
  lineGroups,
  lineIcon,
} from "../src/features/page-settings/line-icons";
import { documentEditor, mockWorkspace } from "./workspace-fixture";

test("page symbols have unique keys, labels and glyphs and support every ink", () => {
  const choices = lineGroups.flatMap(({ items }) => items);
  expect(choices.length).toBeGreaterThanOrEqual(288);
  for (const field of [0, 1, 2] as const) {
    expect(new Set(choices.map((choice) => choice[field])).size).toBe(
      choices.length,
    );
  }
  expect(inkColors).toHaveLength(8);
  for (const field of [0, 1, 2, 3] as const) {
    expect(new Set(inkColors.map((ink) => ink[field])).size).toBe(
      inkColors.length,
    );
  }
  const invalid: string[] = [];
  for (const [id, name, Glyph] of choices) {
    for (const ink of inkColors) {
      const key = `line:${id}:${ink[0]}`;
      const icon = lineIcon(key);
      if (
        !Glyph ||
        !icon ||
        icon.id !== id ||
        icon.Glyph !== Glyph ||
        icon.name !== name ||
        icon.color !== ink
      )
        invalid.push(key);
    }
  }
  expect(invalid).toEqual([]);
  expect(lineIcon("line:comment:blue:extra")).toBeUndefined();
  expect(lineIcon("line:nonexistent:blue")).toBeUndefined();
  expect(lineIcon("line:comment:nonexistent")).toBeUndefined();
});

test("a symbol can be found in either language and is visible when reopening the catalog", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  await page.goto("/?page=page-1");
  await expect(documentEditor(page)).toContainText("PAGE ONE ORIGINAL");
  const trigger = page.locator(".editor-stage .page-symbol");
  const panel = page.getByRole("dialog", { name: "페이지 설정" });
  await trigger.click();
  await panel.getByRole("button", { name: "심볼", exact: true }).click();
  const search = panel.getByRole("textbox", { name: "아이콘 검색" });
  const pick = panel.getByRole("button", { name: "체스", exact: true });
  for (const term of ["체스", "CHESS", "chess knight"]) {
    await search.fill(term);
    await expect(pick).toBeVisible();
  }
  await search.press("Enter");
  await expect
    .poll(() => server.pages["page-1"].settings.icon)
    .toBe("line:chess:gray");
  await panel.getByRole("button", { name: "페이지 설정 닫기" }).click();
  await expect(panel).toHaveCount(0);
  await trigger.click();
  await expect(pick).toHaveAttribute("aria-pressed", "true");
  await expect(pick).toBeInViewport({ ratio: 0.99 });
  await search.press("ArrowDown");
  await expect(pick).toBeFocused();
  expect(server.failures).toEqual([]);
});
