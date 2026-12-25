import { expect, test, type Page } from "@playwright/test";
import { withDatabase } from "./database-fixture";
import {
  documentEditor,
  editDocument,
  mockWorkspace,
  openPage,
  savedPages,
} from "./workspace-fixture";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const presetEditor = (page: Page, name: "새 프리셋" | "프리셋 편집") =>
  page.getByRole("dialog", { name, exact: true });
const input = (page: Page) => page.getByRole("textbox", { name: "원문" });
async function start(page: Page) {
  const server = await mockWorkspace(page);
  await page.goto("/");
  await expect(documentEditor(page)).toContainText("HOME ORIGINAL");
  return server;
}

async function mockModel(page: Page) {
  const queries: string[] = [];
  const requests: string[] = [];
  let local = true;
  await page.route("http://localhost:11434/api/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    requests.push(path);
    const headers = { "Access-Control-Allow-Origin": "*" };
    if (path === "/api/tags")
      return route.fulfill({
        headers,
        json: {
          models: [
            { name: "remote:cloud" },
            { name: "private-alias", remote_host: "https://example.org" },
            { name: "vector", capabilities: ["embedding"] },
            ...(local ? [{ name: "local-test" }] : []),
          ],
        },
      });
    const { messages } = req.postDataJSON();
    queries.push(messages[1].content);
    await route.fulfill({
      headers,
      contentType: "application/x-ndjson",
      body: [
        JSON.stringify({ message: { content: "첫 줄\n" }, done: false }),
        JSON.stringify({
          message: { content: "/page <strong>결과</strong>" },
          done: true,
        }),
      ].join("\n"),
    });
  });
  return {
    requests,
    queries,
    remove: () => {
      local = false;
    },
  };
}

async function connect(page: Page) {
  await button(page, "로컬 모델 연결").click();
  await button(page, "모델 찾기").click();
  await expect(
    page.getByRole("group", { name: "모델 선택" }).getByRole("button"),
  ).toHaveCount(1);
  await button(page, "local-test").click();
}

test("local model only sees the edited source on Run and saves to a new personal page", async ({
  page,
}) => {
  const server = await start(page);
  const model = await mockModel(page);
  await openPage(page, "page-1", "PAGE ONE ORIGINAL");
  await editDocument(page, " 수정");
  await button(page, "AI 도구").click();
  await expect(page.locator(".collection-tab")).toHaveText("AI 도구");
  await expect(page.locator(".desk-footer")).toHaveCount(0);
  await button(page, "내 노트").click();
  const dialog = page.getByRole("dialog");
  const search = dialog.getByLabel("내 노트 검색", { exact: true });
  await expect(search).toBeFocused();
  await dialog.evaluate(async (el) => {
    await Promise.all(
      el.getAnimations().map((animation) => animation.finished),
    );
  });
  const before = await search.boundingBox();
  await search.fill("페이지 1");
  await expect(dialog.locator("[data-note-results] button")).toHaveCount(1);
  expect((await search.boundingBox())!.y).toBeCloseTo(before!.y, 0);
  await dialog.getByRole("button", { name: /페이지 1/ }).click();
  await expect(input(page)).toHaveValue(/PAGE ONE ORIGINAL.*수정/);
  expect(model.requests).toEqual([]);
  await connect(page);
  await input(page).fill("검토할 내용만");
  expect(model.queries).toEqual([]);
  await button(page, "요약하기").click();
  await expect(button(page, "새 노트로 저장")).toBeVisible();
  expect(model.queries).toHaveLength(1);
  expect(model.queries[0]).toContain("검토할 내용만");
  expect(model.queries[0]).not.toMatch(/ORIGINAL|페이지 1|수정/);
  await expect(page.locator(".assistant-result")).toContainText(
    "/page <strong>결과</strong>",
  );
  await button(page, "새 노트로 저장").click();
  await expect(documentEditor(page)).toContainText(
    "/page <strong>결과</strong>",
  );
  const pages = await savedPages(page);
  const pageId = new URL(page.url()).searchParams.get("page")!;
  expect(Object.keys(pages)).toHaveLength(4);
  expect(pages[pageId]).toMatchObject({
    title: "페이지 1 · 요약",
    permission: "owner",
    parentId: null,
    folderId: null,
    settings: { publicAccess: false },
  });
  expect(JSON.stringify(pages["page-1"].blocks)).toContain("수정");
  expect(JSON.stringify(pages["page-1"].blocks)).not.toContain("결과");
  await button(page, "AI 도구").click();
  await expect(input(page)).toHaveValue("검토할 내용만");
  await expect(button(page, "새 노트로 저장")).toBeVisible();
  model.remove();
  await button(page, "요약하기").click();
  await expect(page.getByRole("alert")).toContainText("모델이 없어요");
  expect(model.queries).toHaveLength(1);
  await expect(button(page, "새 노트로 저장")).toBeVisible();
  expect(server.failures).toEqual([]);
});

test("rejects remote addresses, stops an in-flight generation and discards stale results", async ({
  page,
}) => {
  await start(page);
  const model = await mockModel(page);
  await button(page, "AI 도구").click();
  await button(page, "로컬 모델 연결").click();
  await page
    .getByLabel("Ollama 서버 주소")
    .fill("http://localhost.example.org:11434");
  await button(page, "모델 찾기").click();
  await expect(page.getByRole("alert")).toContainText("포트");
  expect(model.requests).toEqual([]);
  await page.keyboard.press("Escape");
  await connect(page);
  let finish!: () => void;
  const wait = new Promise<void>((resolve) => {
    finish = resolve;
  });
  let received = 0;
  await page.route("http://localhost:11434/api/chat", async (route) => {
    received++;
    await wait;
    await route.fulfill({
      json: { done: true, message: { content: "늦은 결과" } },
    });
  });
  await button(page, "직접 요청").click();
  await page.getByLabel("요청 사항").fill("회의 안건 작성");
  await button(page, "실행하기").click();
  await expect.poll(() => received).toBe(1);
  await button(page, "중지").click();
  await expect(button(page, "실행하기")).toBeEnabled();
  await button(page, "실행하기").click();
  await expect.poll(() => received).toBe(2);
  await button(page, "프리셋").click();
  finish();
  await expect(
    page.getByRole("heading", { name: "프리셋", exact: true }),
  ).toBeVisible();
  await button(page, "AI 도구").click();
  await expect(page.getByLabel("요청 사항")).toHaveValue("회의 안건 작성");
  await expect(page.locator(".assistant-result")).toHaveCount(0);
  await page.reload();
  await expect(documentEditor(page)).toContainText("HOME ORIGINAL");
  await button(page, "AI 도구").click();
  await expect(button(page, "local-test")).toBeVisible();
  await button(page, "직접 요청").click();
  await expect(page.getByLabel("요청 사항")).toHaveValue("");
});

test("MCP lists and previews only the requested resource before appending it to the scratch text", async ({
  page,
}) => {
  await start(page);
  const methods: string[] = [];
  const model = await mockModel(page);
  await page.route("http://127.0.0.1:3500/mcp", async (route) => {
    const { method, id, params } = route.request().postDataJSON();
    expect(route.request().postData()).not.toContain("비공개 원문");
    methods.push(method);
    const headers = { "Access-Control-Allow-Origin": "*" };
    if (method === "notifications/initialized")
      return route.fulfill({ status: 202, headers });
    if (method === "resources/read") expect(params.uri).toBe("memo:1");
    const result =
      method === "initialize"
        ? { protocolVersion: "2025-11-25", capabilities: { resources: {} } }
        : method === "resources/list"
          ? { resources: [{ uri: "memo:1", name: "참고 자료" }] }
          : { contents: [{ uri: "memo:1", text: "가져온 문장" }] };
    await route.fulfill({ headers, json: { jsonrpc: "2.0", id, result } });
  });
  await button(page, "AI 도구").click();
  await input(page).fill("비공개 원문");
  await button(page, "MCP").click();
  const address = page.getByLabel("MCP 서버 주소");
  await address.fill("http://127.0.0.1:3500/mcp?token=1");
  await button(page, "연결").click();
  await expect(page.getByRole("alert")).toContainText("로컬");
  expect(methods).toEqual([]);
  await address.fill("http://127.0.0.1:3500/mcp");
  await button(page, "연결").click();
  await page.getByRole("combobox", { name: "리소스" }).click();
  await page.getByRole("option", { name: "참고 자료" }).click();
  await expect(page.getByRole("region", { name: "미리보기" })).toContainText(
    "가져온 문장",
  );
  await expect(page.locator(".assistant-input")).toHaveValue("비공개 원문");
  await button(page, "가져오기").click();
  await expect(input(page)).toHaveValue("비공개 원문\n\n가져온 문장");
  expect(model.requests).toEqual([]);
  expect(methods).toEqual([
    "initialize",
    "notifications/initialized",
    "resources/list",
    "resources/read",
  ]);
});

test("preset library keeps the original intact and creates a separate page with the chosen layout", async ({
  page,
}) => {
  const server = await start(page);
  await openPage(page, "page-2", "PAGE TWO ORIGINAL");
  await button(page, "프리셋").click();
  await page.getByRole("button", { name: /기본 제공/ }).click();
  await button(page, "주간 계획").click();
  await expect(page.getByRole("article")).toContainText("이번 주 계획");
  await button(page, "새 페이지 만들기").click();
  await expect(page.locator(".template-dock")).toHaveCount(0);
  await expect(documentEditor(page)).toBeVisible();
  const pageId = new URL(page.url()).searchParams.get("page")!;
  const pages = await savedPages(page);
  expect(pages[pageId]).toMatchObject({
    title: "이번 주 계획",
    permission: "owner",
    settings: { icon: "📅" },
  });
  expect(pages[pageId].blocks.length).toBeGreaterThan(2);
  await openPage(page, "page-2", "PAGE TWO ORIGINAL");
  expect(server.failures).toEqual([]);
});

test("reading a preset database late cannot create a page after leaving the library", async ({
  page,
}) => {
  const { server, databases } = await withDatabase(page);
  await page.route("**/api/presets", (route) =>
    route.fulfill({
      json: {
        data: [
          {
            id: "table-preset",
            name: "업무용 표",
            icon: "📄",
            pageTitle: "새 표",
            blocks: server.pages["page-1"].blocks,
            orderIndex: 0,
          },
        ],
      },
    }),
  );
  let release!: () => void;
  const held = new Promise<void>((r) => {
    release = r;
  });
  let requested = false;
  await page.route("**/api/databases/audit-db", async (route) => {
    requested = true;
    await held;
    await route.fallback();
  });
  await page.goto("/");
  await expect(documentEditor(page)).toContainText("HOME ORIGINAL");
  await button(page, "프리셋").click();
  await expect(button(page, "업무용 표")).toBeVisible();
  await button(page, "새 페이지 만들기").click();
  await expect.poll(() => requested).toBeTruthy();
  await button(page, "AI 도구").click();
  await input(page).fill("화면 유지");
  const response = page.waitForResponse("**/api/databases/audit-db");
  release();
  await response;
  await expect(input(page)).toHaveValue("화면 유지");
  await button(page, "프리셋").click();
  await button(page, "새 페이지 만들기").click();
  const cell = page.getByRole("textbox", { name: "이름 값", exact: true });
  await expect(cell).toHaveValue("ORIGINAL CELL");
  await cell.fill("복제된 값");
  await expect
    .poll(() =>
      Object.values(databases).some(
        (row) => row.state.records[0]?.values.name === "복제된 값",
      ),
    )
    .toBe(true);
  expect(databases["audit-db"].state.records[0].values.name).toBe(
    "ORIGINAL CELL",
  );
  expect(Object.keys(await savedPages(page))).toHaveLength(4);
  expect(server.failures).toEqual([]);
});

test("personal presets use the note picker and a failed local save keeps the draft open", async ({
  page,
}) => {
  const server = await start(page);
  await button(page, "프리셋").click();
  await button(page, "새 프리셋").click();
  await button(page, "내 노트에서 가져오기").click();
  const search = page.getByLabel("내 노트 검색", { exact: true });
  await search.fill("페이지 2");
  await search.press("Enter");
  const editor = presetEditor(page, "새 프리셋");
  await expect(editor.locator(".bn-editor")).toContainText("PAGE TWO ORIGINAL");
  await editor.getByLabel("프리셋 이름").fill("프로젝트 회고");
  await page.evaluate(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "nodi:starter-presets") {
        Storage.prototype.setItem = setItem;
        throw new DOMException("Quota exceeded", "QuotaExceededError");
      }
      return setItem.call(this, key, value);
    };
  });
  await editor.getByRole("button", { name: "저장", exact: true }).click();
  await expect(editor.getByRole("alert")).toContainText("저장할 공간");
  await expect(editor.locator(".bn-editor")).toContainText("PAGE TWO ORIGINAL");
  const save = page.waitForRequest(
    (request) =>
      request.url().endsWith("/api/presets") && request.method() === "POST",
  );
  await editor.getByLabel("프리셋 이름").press("ControlOrMeta+s");
  expect((await save).postDataJSON().name).toBe("프로젝트 회고");
  await expect(editor).toHaveCount(0);
  await expect(
    page.getByRole("article", { name: "프로젝트 회고 미리보기" }),
  ).toContainText("PAGE TWO ORIGINAL");
  await button(page, "새 페이지 만들기").click();
  await expect(documentEditor(page)).toContainText("PAGE TWO ORIGINAL");
  await expect.poll(() => Object.keys(server.pages)).toHaveLength(4);
  expect(server.failures).toEqual([]);
});

test("a late workspace response keeps the active tool and private requests out of note titles", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  const model = await mockModel(page);
  let resolve!: () => void;
  const held = new Promise<void>((r) => {
    resolve = r;
  });
  await page.route("**/api/presets", async (route) => {
    await held;
    await route.fallback();
  });
  await page.goto("/");
  await button(page, "AI 도구").click();
  await button(page, "직접 요청").click();
  const prompt = page.getByLabel("요청 사항");
  await prompt.fill("문서 제목에 포함하지 않을 비공개 질문");
  const presets = page.waitForResponse("**/api/presets");
  resolve();
  await presets;
  await connect(page);
  await prompt.press("ControlOrMeta+Enter");
  await button(page, "새 노트로 저장").click();
  await expect(documentEditor(page)).toContainText("첫 줄");
  expect(model.queries).toHaveLength(1);
  const id = new URL(page.url()).searchParams.get("page")!;
  await expect.poll(() => server.pages[id]?.title).toBe("요청 결과");
  expect(JSON.stringify(server.pages[id])).not.toContain("비공개 질문");
  expect(server.failures).toEqual([]);
});

test("local model choices survive settings, and only the approved result is saved", async ({
  page,
}) => {
  const server = await start(page);
  const model = await mockModel(page);
  await button(page, "AI 도구").click();
  await input(page).fill("목요일까지 준비해 주세요.");
  await connect(page);
  await button(page, "local-test").click();
  const dialog = page.getByRole("dialog", { name: "로컬 모델 연결" });
  await expect(
    dialog.getByRole("button", { name: "local-test" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  expect(model.requests).toEqual(["/api/tags"]);
  const format = page.getByRole("combobox", { name: "요약 방식" });
  await format.click();
  await page.getByRole("option", { name: "세 줄 요약" }).click();
  await button(page, "할 일 추출").click();
  await expect(
    page.getByRole("combobox", { name: "할 일 추출 방식" }),
  ).toHaveText("목록");
  await button(page, "요약").click();
  await expect(format).toHaveText("세 줄 요약");
  await button(page, "요약하기").click();
  await button(page, "결과 편집").click();
  expect(model.queries[0]).toContain("세 문장");
  const edit = page.getByRole("textbox", { name: "결과 편집" });
  await edit.fill("저장하지 않을 편집");
  await expect(button(page, "요약하기")).toBeDisabled();
  await button(page, "편집 취소").click();
  await expect(page.locator(".assistant-answer")).toContainText("첫 줄");
  await button(page, "결과 편집").click();
  await edit.fill("편집한 요약");
  await button(page, "편집 완료").click();
  await input(page).fill("새 원문");
  await expect(page.locator(".assistant-result")).toContainText("이전 결과");
  await button(page, "새 노트로 저장").click();
  await expect(documentEditor(page)).toContainText("편집한 요약");
  await expect(documentEditor(page)).not.toContainText("새 원문");
  expect(model.queries).toHaveLength(1);
  expect(server.failures).toEqual([]);
});

test("the preset preview expands and settings keep imported drafts independent", async ({
  page,
}) => {
  await start(page);
  await button(page, "프리셋").click();
  await expect(button(page, "기본")).toBeVisible();
  await button(page, "주간 계획").click();
  await button(page, "미리보기 넓게 보기").click();
  await expect(page.getByRole("article")).toContainText("이번 주 목표");
  await expect(button(page, "기본")).toHaveCount(0);
  await button(page, "목록 표시").click();
  await expect(button(page, "주간 계획")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await button(page, "프로필 설정 열기").click();
  await page.getByRole("tab", { name: /시작 프리셋/ }).click();
  await button(page, "프리셋 추가").click();
  const preview = page.getByRole("region", { name: "새 페이지 미리보기" });
  const picker = page.getByLabel("프리셋 JSON 파일");
  const upload = (data: string) =>
    picker.setInputFiles({
      name: "테스트.json",
      mimeType: "application/json",
      buffer: Buffer.from(data),
    });
  await expect(preview).toBeVisible();
  await upload(
    JSON.stringify({
      title: "과제",
      blocks: [{ type: "paragraph", content: "발표 준비" }],
    }),
  );
  await expect(preview).toContainText("발표 준비");
  await upload("{");
  await expect(preview).toContainText("발표 준비");
  const tabs = page.getByRole("tablist", { name: "시작 프리셋 목록" });
  await tabs.getByRole("tab", { name: "과제" }).press("ArrowLeft");
  await expect(preview).not.toContainText("발표 준비");
  await tabs.getByRole("tab", { name: "기본" }).press("ArrowRight");
  await expect(preview).toContainText("발표 준비");
  await button(page, "과제 삭제").click();
  await button(page, "취소").click();
  await expect(preview).toContainText("발표 준비");
});

test("direct requests keep the reference separate and never send it on selection", async ({
  page,
}) => {
  await start(page);
  const model = await mockModel(page);
  await button(page, "AI 도구").click();
  await button(page, "직접 요청").click();
  await page.getByLabel("요청 사항").fill("기한을 알려 줘");
  await button(page, "참고할 글 추가").click();
  await expect(input(page)).toBeFocused();
  await input(page).fill("이번 주 금요일까지 준비");
  await button(page, "모델 선택").click();
  await button(page, "모델 찾기").click();
  await button(page, "local-test").click();
  expect(model.queries).toEqual([]);
  await button(page, "실행하기").click();
  await expect(button(page, "결과 편집")).toBeVisible();
  expect(model.queries).toEqual([
    "기한을 알려 줘\n\n원문\n이번 주 금요일까지 준비",
  ]);
});

test("the preset dialog keeps the draft through resize and confirmation, then only saves explicit changes", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  const presets = Array.from({ length: 11 }, (_, i) => ({
    id: "preset-" + i,
    name: "양식 " + i,
    pageTitle: "제목 " + i,
    icon: "📄",
    blocks: [{ type: "paragraph", content: "본문 " + i }],
    orderIndex: i,
  }));
  const writes: string[] = [];
  await page.route("**/api/presets**", async (route) => {
    const request = route.request();
    if (request.method() === "GET")
      return route.fulfill({ json: { data: presets } });
    const data = request.postDataJSON();
    writes.push(request.method());
    presets[data.orderIndex] = data;
    await route.fulfill({ json: { data } });
  });
  await page.goto("/");
  await expect(documentEditor(page)).toContainText("HOME ORIGINAL");
  await button(page, "프리셋").click();
  const panel = page.getByRole("article");
  const create = presetEditor(page, "새 프리셋");
  const edit = presetEditor(page, "프리셋 편집");
  const name = create.getByLabel("프리셋 이름");
  const title = create.getByLabel("페이지 제목");
  const body = create.locator(".bn-editor");
  await expect(panel).toContainText("본문 0");
  await button(page, "새 프리셋").click();
  await expect(create).toBeVisible();
  await expect(name).toBeFocused();
  await expect(
    create.getByRole("button", { name: "저장", exact: true }),
  ).toBeDisabled();
  await name.fill("월간 계획");
  await name.press("Enter");
  await expect(title).toBeFocused();
  await title.fill("이번 달");
  await title.press("Enter");
  await expect(body).toBeFocused();
  await page.keyboard.insertText("마감일 확인");
  const width = await create.evaluate((el) => el.clientWidth);
  await button(page, "편집 영역 넓게 보기").click();
  await expect
    .poll(() => create.evaluate((el) => el.clientWidth))
    .toBeGreaterThan(width);
  await expect(body).toContainText("마감일 확인");
  await button(page, "원래 크기로 보기").click();
  await expect.poll(() => create.evaluate((el) => el.clientWidth)).toBe(width);
  await expect(name).toHaveValue("월간 계획");
  await expect(body).toContainText("마감일 확인");
  await button(page, "새 프리셋 닫기").click();
  const confirm = page.getByRole("dialog", { name: "편집 취소", exact: true });
  await confirm.getByRole("button", { name: "취소", exact: true }).click();
  await expect(confirm).toHaveCount(0);
  await expect(title).toHaveValue("이번 달");
  await expect(body).toContainText("마감일 확인");
  expect(writes).toEqual([]);
  await button(page, "저장").click();
  await expect(create).toHaveCount(0);
  await expect.poll(() => writes).toEqual(["POST"]);
  await expect(panel).toContainText("마감일 확인");
  await expect(button(page, "월간 계획")).toBeInViewport();
  await button(page, "프리셋 편집").click();
  await expect(edit.getByLabel("프리셋 이름")).toHaveValue("월간 계획");
  await edit.getByLabel("프리셋 이름").fill("월간 결산");
  await edit.getByLabel("페이지 제목").fill("이번 달 실적");
  await edit.getByLabel("페이지 제목").press("Enter");
  await page.keyboard.insertText("검토 ");
  await page.keyboard.press("ControlOrMeta+s");
  await expect(edit).toHaveCount(0);
  await expect.poll(() => writes).toEqual(["POST", "PATCH"]);
  await page.reload();
  await expect(documentEditor(page)).toContainText("HOME ORIGINAL");
  await button(page, "프리셋").click();
  await button(page, "월간 결산").click();
  await expect(panel).toContainText("이번 달 실적");
  await expect(panel).toContainText("검토 마감일 확인");
  await button(page, "프리셋 편집").click();
  await edit.getByLabel("페이지 제목").fill("취소할 내용");
  await edit.getByRole("button", { name: "취소", exact: true }).click();
  await confirm.getByRole("button", { name: "나가기" }).click();
  await expect(edit).toHaveCount(0);
  await expect(panel).toContainText("이번 달 실적");
  await expect(panel).not.toContainText("취소할 내용");
  await button(page, "양식 1").click();
  await expect(panel).toContainText("본문 1");
  expect(presets).toHaveLength(12);
  expect(writes).toEqual(["POST", "PATCH"]);
  expect(server.failures).toEqual([]);
});

test("preset formatting stays in the dialog and nested menus dismiss before the draft", async ({
  page,
}) => {
  const server = await start(page);
  await button(page, "프리셋").click();
  await button(page, "새 프리셋").click();
  const panel = presetEditor(page, "새 프리셋");
  const body = panel.locator(".bn-editor");
  await panel.getByLabel("프리셋 이름").fill("업무 메모");
  await panel.getByLabel("페이지 제목").press("Enter");
  await page.keyboard.type("/");
  await expect(panel.locator(".bn-suggestion-menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel.locator(".bn-suggestion-menu")).toHaveCount(0);
  await expect(body).toBeFocused();
  await page.keyboard.press("Backspace");
  await page.keyboard.insertText("이번 주");
  await page.keyboard.press("Escape");
  const discard = page.getByRole("dialog", { name: "편집 취소" });
  await expect(discard).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(discard).toHaveCount(0);
  await expect(body).toBeFocused();
  await page.keyboard.press("Alt+F10");
  const kind = button(page, "블록 유형, 본문");
  await expect(kind).toBeFocused();
  await kind.click();
  await button(page, "제목 2").click();
  await expect(body.locator("h2")).toHaveText("이번 주");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await button(page, "할 일 목록").click();
  await page.keyboard.insertText("회의 준비");
  await expect(
    body.locator('[data-content-type="checkListItem"]'),
  ).toContainText("회의 준비");
  await page.keyboard.press("Shift+ArrowLeft");
  const tools = panel.locator(".bn-formatting-toolbar");
  await expect(tools).toBeVisible();
  await expect(panel.getByRole("toolbar")).toHaveCount(1);
  await tools.locator('[data-test="bold"]').click();
  await expect(body.locator("strong")).toBeVisible();
  await button(page, "내 노트에서 가져오기").click();
  await expect(page.getByLabel("내 노트 검색", { exact: true })).toBeFocused();
  await page.mouse.click(5, 5);
  await expect(page.locator(".preset-note-picker")).toHaveCount(0);
  await expect(page.locator(".confirm-dialog")).toHaveCount(0);
  await expect
    .poll(() => panel.evaluate((el) => el.contains(document.activeElement)))
    .toBe(true);
  await expect(body).toContainText("회의 준비");
  await button(page, "내 노트에서 가져오기").click();
  await page.getByLabel("내 노트 검색", { exact: true }).press("Enter");
  const replace = page.getByRole("dialog", { name: "본문 교체" });
  await expect(replace).toBeVisible();
  await replace.getByRole("button", { name: "취소", exact: true }).click();
  await expect(replace).toHaveCount(0);
  await expect(body.locator("h2")).toHaveText("이번 주");
  await expect(body).toContainText("회의 준비");
  await panel.getByLabel("프리셋 이름").press("ControlOrMeta+s");
  await expect(panel).toHaveCount(0);
  const preview = page.getByRole("article", { name: "업무 메모 미리보기" });
  await expect(preview.locator("strong")).toBeVisible();
  await expect(preview.locator("h2.bn-inline-content")).toHaveText("이번 주");
  expect(server.failures).toEqual([]);
});

test("preset note picker scrolls inside the list, resets on filtering and keeps imported metadata", async ({
  page,
}) => {
  const server = await mockWorkspace(page);
  for (let i = 0; i < 14; i++) {
    const id = "entry-" + i;
    server.pages[id] = {
      ...server.pages["page-1"],
      id,
      title: "메모 " + i,
      settings: { ...server.pages["page-1"].settings, icon: "📅" },
      blocks: [
        { id: id + "-block", type: "paragraph", content: "메모 본문 " + i },
      ],
    };
  }
  await page.goto("/");
  await expect(documentEditor(page)).toContainText("HOME ORIGINAL");
  await button(page, "프리셋").click();
  await button(page, "새 프리셋").click();
  await button(page, "내 노트에서 가져오기").click();
  const menu = page.getByRole("dialog", { name: "내 노트에서 가져오기" });
  const bar = menu.locator(".sidebar-scrollbar-thumb");
  const list = menu.locator("[data-note-results]");
  const search = menu.getByLabel("내 노트 검색", { exact: true });
  await expect(bar).toBeVisible();
  await search.press("ArrowUp");
  await expect(list.getByRole("button").last()).toBeFocused();
  await expect
    .poll(() => list.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0);
  await search.fill("메모 13");
  await expect(list.getByRole("button")).toHaveCount(1);
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBe(0);
  await expect(bar).toHaveCount(0);
  await search.press("Enter");
  const panel = presetEditor(page, "새 프리셋");
  await expect(panel.getByLabel("프리셋 이름")).toHaveValue("메모 13");
  await expect(panel.getByLabel("페이지 제목")).toHaveValue("메모 13");
  await expect(button(page, "프리셋 아이콘")).toContainText("📅");
  await expect(panel).toContainText("메모 본문 13");
  await button(page, "내 노트에서 가져오기").click();
  await expect(search).toHaveValue("");
  await expect(search).toBeFocused();
  await expect(bar).toBeVisible();
  await search.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(button(page, "내 노트에서 가져오기")).toBeFocused();
  await expect(panel).toContainText("메모 본문 13");
  await page.keyboard.press("Escape");
  const discard = page.getByRole("dialog", { name: "편집 취소", exact: true });
  await expect(discard).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(discard).toHaveCount(0);
  await expect(panel).toContainText("메모 본문 13");
  expect(server.failures).toEqual([]);
});
