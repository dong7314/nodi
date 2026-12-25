// This browser client only imports text. A resource URI is an opaque argument to
// resources/read, never another address for the browser to fetch.
const versions = ["2025-11-25", "2025-06-18", "2025-03-26"];
const invalidResponse = "MCP 서버 응답을 확인할 수 없어요.";
const requestOptions = {
  credentials: "omit",
  redirect: "error",
  referrerPolicy: "no-referrer",
  cache: "no-store",
} as const;

export function localMcpEndpoint(input: string) {
  const address = input.trim();
  if (
    /^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\]):[1-9]\d{0,4}(?:\/[^?#\\\s]*)?$/i.test(
      address,
    ) &&
    URL.canParse(address)
  ) {
    return new URL(address).href;
  }
  throw new Error(
    "로컬 HTTP 주소와 포트를 입력하세요. 예시 http://localhost:3000/mcp",
  );
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function resultFrom(data: string, id: number) {
  const message: unknown = JSON.parse(data);
  if (
    !record(message) ||
    message.jsonrpc !== "2.0" ||
    message.id !== id ||
    "method" in message
  ) {
    return;
  }
  if (message.error)
    throw new Error(
      "서버에서 요청을 처리하지 못했어요. 연결을 다시 시도하세요.",
    );
  if (!record(message.result)) throw new Error(invalidResponse);
  return message.result;
}

// Streamable HTTP can send notifications and keep the stream open after the reply.
// Match the request ID and release the reader as soon as the reply arrives.
async function readReply(response: Response, id: number) {
  const type = response.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();
  if (
    !response.body ||
    (type !== "application/json" && type !== "text/event-stream")
  ) {
    throw new Error("Streamable HTTP를 지원하는 MCP 서버 주소를 확인하세요.");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let buffer = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      size += value?.byteLength ?? 0;
      if (size > 1024 * 1024) throw new Error("서버 응답이 1MB를 초과했어요.");
      buffer += decoder.decode(value, { stream: !done });
      if (type === "text/event-stream") {
        const events = buffer.split(/\r?\n\r?\n/);
        buffer = done ? "" : events.pop()!;
        for (const event of events) {
          const data = event
            .split(/\r?\n/)
            .filter((line) => line.startsWith("data:"))
            .map((line) => line.slice(5))
            .join("\n")
            .trim();
          if (!data) continue;
          const result = resultFrom(data, id);
          if (result) return result;
        }
      } else if (done) {
        const result = resultFrom(buffer, id);
        if (result) return result;
      }
      if (done) throw new Error(invalidResponse);
    }
  } finally {
    void reader.cancel().catch(() => {});
  }
}

export type McpResource = { uri: string; label: string };

export class McpClient {
  readonly endpoint: string;
  private version = "";
  private session = "";
  private requestId = 0;

  constructor(input: string) {
    this.endpoint = localMcpEndpoint(input);
  }

  private headers() {
    const headers = new Headers({
      Accept: "application/json, text/event-stream",
    });
    if (this.session) headers.set("MCP-Session-Id", this.session);
    if (this.version) headers.set("MCP-Protocol-Version", this.version);
    return headers;
  }

  private async request(
    method:
      | "initialize"
      | "notifications/initialized"
      | "resources/list"
      | "resources/read",
    params: object,
    signal: AbortSignal,
  ) {
    const id =
      method === "notifications/initialized" ? undefined : ++this.requestId;
    const headers = this.headers();
    headers.set("Content-Type", "application/json");
    const response = await fetch(this.endpoint, {
      ...requestOptions,
      method: "POST",
      headers,
      signal,
      body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
    });
    if (response.status === 404 && this.session)
      throw new Error("연결이 만료됐어요. 다시 연결해 주세요.");
    if (!response.ok)
      throw new Error(`서버에서 요청을 거절했어요. (HTTP ${response.status})`);
    if (!id) return {};
    const result = await readReply(response, id);
    if (method === "initialize") {
      signal.throwIfAborted();
      const version = result.protocolVersion;
      if (typeof version !== "string" || !versions.includes(version)) {
        throw new Error(
          "지원하지 않는 MCP 버전이에요. 서버 버전을 확인하세요.",
        );
      }
      this.version = version;
      this.session = response.headers.get("MCP-Session-Id") ?? "";
    }
    return result;
  }

  async connect(signal: AbortSignal) {
    const { capabilities } = await this.request(
      "initialize",
      {
        protocolVersion: versions[0],
        capabilities: {},
        clientInfo: { name: "nodi", version: "1.0" },
      },
      signal,
    );
    if (!record(capabilities) || !record(capabilities.resources)) {
      throw new Error("이 서버는 리소스 읽기를 지원하지 않아요.");
    }
    await this.request("notifications/initialized", {}, signal);
    return this.list(signal);
  }

  async list(signal: AbortSignal, cursor?: string) {
    const result = await this.request("resources/list", { cursor }, signal);
    if (!Array.isArray(result.resources)) throw new Error(invalidResponse);
    const resources = new Map<string, McpResource>();
    for (const item of result.resources) {
      if (!record(item) || typeof item.uri !== "string" || !item.uri.trim())
        continue;
      const label = [item.title, item.name].find(
        (v) => typeof v === "string" && v.trim(),
      );
      resources.set(item.uri, {
        uri: item.uri,
        label: String(label || item.uri),
      });
    }
    return {
      resources: [...resources.values()],
      next: typeof result.nextCursor === "string" ? result.nextCursor : "",
    };
  }

  async read(uri: string, signal: AbortSignal) {
    const { contents } = await this.request("resources/read", { uri }, signal);
    if (!Array.isArray(contents)) throw new Error(invalidResponse);
    const chunks = contents.map((item) => {
      if (!record(item) || typeof item.text !== "string") {
        throw new Error("텍스트 리소스만 가져올 수 있어요.");
      }
      return item.text;
    });
    const text = chunks.join("\n\n");
    if (!text.trim()) throw new Error("이 리소스에는 텍스트가 없어요.");
    if (text.length > 120_000)
      throw new Error("12만 자 이하의 리소스를 선택하세요.");
    return text;
  }

  close() {
    if (!this.session) return;
    void fetch(this.endpoint, {
      ...requestOptions,
      method: "DELETE",
      headers: this.headers(),
      signal: AbortSignal.timeout(3000),
    }).catch(() => {});
    this.session = "";
  }
}
