import { expect, test } from "@playwright/test";
import type { StarterPreset } from "../src/starter-presets";
import { documentEditor, mockWorkspace } from "./workspace-fixture";

test("account settings and the new page dock use the full preset list", async ({
  page,
}) => {
  const workspace = await mockWorkspace(page);
  const presets = Array.from({ length: 12 }, (_, i) => ({
    id: `p${i}`,
    name: `업무 일지 ${i}`,
    icon: "📄",
    pageTitle: `작업 ${i}`,
    blocks: [{ type: "paragraph", content: `작업 내용 ${i}` }],
    orderIndex: i * 10,
  })) as (StarterPreset & { orderIndex: number })[];
  const mutations: string[] = [];
  await page.route("**/api/presets**", async (route) => {
    const req = route.request();
    if (req.method() === "GET")
      return route.fulfill({ json: { data: presets } });
    mutations.push(req.method());
    if (req.method() === "DELETE") {
      const id = new URL(req.url()).pathname.split("/").pop();
      const index = presets.findIndex((item) => item.id === id);
      expect(index).toBeGreaterThanOrEqual(0);
      presets.splice(index, 1);
      return route.fulfill({ status: 204 });
    }
    const preset = req.postDataJSON();
    if (req.method() === "POST") presets.push(preset);
    return route.fulfill({ json: { data: preset } });
  });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await expect(documentEditor(page)).toContainText("HOME ORIGINAL");
  await button("프로필 설정 열기").click();
  await page.getByRole("tab", { name: /시작 프리셋/ }).click();
  const tabs = page.getByRole("tablist", { name: "시작 프리셋 목록" });
  await expect(tabs.getByRole("tab")).toHaveCount(12);
  await button("업무 일지 0 삭제").click();
  await button("삭제").click();
  await expect(tabs.getByRole("tab")).toHaveCount(11);
  await button("프리셋 추가").click();
  await page
    .getByLabel("프리셋 표시 이름", { exact: true })
    .fill("새로운 일지");
  await expect(tabs.getByRole("tab", { name: "새로운 일지" })).toBeInViewport();
  await button("프리셋 저장").click();
  await expect.poll(() => mutations).toEqual(["DELETE", "POST"]);
  expect(presets.at(-1)).toMatchObject({
    name: "새로운 일지",
    orderIndex: 111,
  });
  const cached = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("nodi:starter-presets") ?? "[]"),
  );
  expect(cached).toHaveLength(12);
  expect(cached.at(-1).name).toBe("새로운 일지");

  await button("설정 닫기").click();
  await page.getByRole("button", { name: "페이지 및 폴더 추가" }).click();
  await page.getByRole("menuitem", { name: /^페이지/ }).click();
  await page.setViewportSize({ width: 390, height: 840 });
  const dock = page.getByRole("group", { name: "새 페이지 시작 프리셋" });
  await expect(dock.locator(".dock-preset-strip")).toHaveAttribute(
    "data-fade-right",
    "true",
  );
  await button("업무 일지 1").press("End");
  await expect(button("새로운 일지")).toBeFocused();
  await expect(button("새로운 일지")).toBeInViewport();
  await button("업무 일지 11").click();
  await expect(button("시작하기")).toBeInViewport({ ratio: 1 });
  await button("시작하기").click();
  await expect(documentEditor(page)).toContainText("작업 내용 11");
  expect(workspace.failures).toEqual([]);
});

test("a stale settings draft cannot delete presets loaded after it was opened", async ({
  page,
}) => {
  await mockWorkspace(page);
  let release!: () => void;
  const delayed = new Promise<void>((resolve) => {
    release = resolve;
  });
  const mutations: string[] = [];
  await page.route("**/api/presets**", async (route) => {
    if (route.request().method() !== "GET") {
      mutations.push(route.request().method());
      return route.fulfill({ status: 204 });
    }
    await delayed;
    return route.fallback();
  });
  await page.goto("/");
  await page.getByRole("button", { name: "프로필 설정 열기" }).click();
  await page.getByRole("tab", { name: /시작 프리셋/ }).click();
  const name = page.getByLabel("프리셋 표시 이름", { exact: true });
  await name.fill("저장 전 초안");
  await page.getByRole("button", { name: "프리셋 저장" }).click();
  await expect(page.getByRole("alert")).toContainText("목록을 불러온 뒤");
  expect(mutations).toEqual([]);
  release();
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem("nodi:starter-presets")),
    )
    .toContain("기본");
  await page.getByRole("button", { name: "프리셋 저장" }).click();
  await expect(page.getByRole("alert")).toContainText("목록이 변경");
  await expect(name).toHaveValue("저장 전 초안");
  expect(mutations).toEqual([]);
});
