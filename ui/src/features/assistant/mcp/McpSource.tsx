import { LoaderCircle } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "../../../components/ui/button";
import { Input } from "../../../components/ui/input";
import { Select } from "../../../components/ui/select";
import { McpClient, type McpResource } from "./mcp-client";
import "./mcp.css";

type McpSourceProps = {
  userId: string;
  onUse: (text: string, label: string) => void;
  onClose: () => void;
};

function savedAddress(key: string) {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

export function McpSource(props: McpSourceProps) {
  return <McpForm key={props.userId} {...props} />;
}

function McpForm({ userId, onUse, onClose }: McpSourceProps) {
  const storageKey = `nodi:mcp-endpoint:${userId}`;
  const inputId = useId();
  const client = useRef<McpClient | null>(null);
  const pending = useRef<AbortController | null>(null);
  const [endpoint, setEndpoint] = useState(() => savedAddress(storageKey));
  const [resources, setResources] = useState<McpResource[] | null>(null);
  const [cursor, setCursor] = useState("");
  const [selection, setSelection] = useState("");
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"connect" | "list" | "read" | null>(null);
  const selected = resources?.find((item) => item.uri === selection);

  useEffect(
    () => () => {
      pending.current?.abort();
      client.current?.close();
    },
    [],
  );

  function disconnect() {
    pending.current?.abort();
    client.current?.close();
    client.current = null;
    setBusy(null);
    setResources(null);
    setCursor("");
    setSelection("");
    setPreview("");
    setError("");
  }

  async function run(action: "connect" | "list" | "read", uri = "") {
    if (action === "connect") disconnect();
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(15_000),
    ]);
    setBusy(action);
    setError("");
    try {
      if (action === "connect") {
        const server = new McpClient(endpoint);
        client.current = server;
        const page = await server.connect(signal);
        signal.throwIfAborted();
        setResources(page.resources);
        setCursor(page.next);
        // Never persist session IDs or arbitrary path components.
        try {
          if (/^http:\/\/[^/]+(?:\/(?:mcp\/?)?)?$/.test(endpoint.trim())) {
            localStorage.setItem(storageKey, endpoint.trim());
          } else {
            localStorage.removeItem(storageKey);
          }
        } catch {
          // Storage is optional.
        }
      } else if (action === "list" && client.current) {
        const page = await client.current.list(signal, cursor);
        signal.throwIfAborted();
        const merged = new Map(
          (resources ?? []).map((item) => [item.uri, item]),
        );
        for (const item of page.resources) merged.set(item.uri, item);
        setResources([...merged.values()]);
        setCursor(page.next === cursor ? "" : page.next);
      } else if (action === "read" && client.current) {
        setSelection(uri);
        setPreview("");
        const text = await client.current.read(uri, signal);
        signal.throwIfAborted();
        setPreview(text);
      }
    } catch (reason) {
      if (controller.signal.aborted) return;
      if (action === "connect") client.current?.close();
      if (action === "read") setSelection("");
      setError(
        signal.aborted
          ? "서버 응답이 늦어지고 있어요. 다시 시도해 주세요."
          : reason instanceof TypeError
            ? "서버가 실행 중인지, 이 사이트의 연결을 허용했는지 확인하세요. (CORS)"
            : reason instanceof SyntaxError || !(reason instanceof Error)
              ? "MCP 서버 응답을 확인할 수 없어요."
              : reason.message,
      );
    } finally {
      if (!controller.signal.aborted) setBusy(null);
    }
  }

  return (
    <div className="mcp-source">
      <form
        className="assistant-server"
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy && endpoint.trim()) void run("connect");
        }}
      >
        <div className="assistant-field-label">
          <label htmlFor={inputId}>MCP 서버 주소</label>
          <small>Streamable HTTP</small>
        </div>
        <div className="assistant-server-row">
          <Input
            id={inputId}
            inputMode="url"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder="http://localhost:3000/mcp"
            value={endpoint}
            onChange={(event) => {
              disconnect();
              setEndpoint(event.target.value);
            }}
          />
          <Button
            type="submit"
            disabled={!!busy || !endpoint.trim()}
            variant={resources ? "default" : "primary"}
            leadingIcon={busy === "connect" && <LoaderCircle size={14} />}
          >
            {busy === "connect" ? "연결 중" : resources ? "다시 연결" : "연결"}
          </Button>
        </div>
        {!resources && !error && (
          <p>이 기기의 서버에서 선택한 텍스트만 읽어 와요.</p>
        )}
      </form>
      <div
        className="assistant-discovery"
        data-expanded={!!resources || !!error}
      >
        <div>
          {resources && (
            <div className="mcp-field">
              <div className="assistant-field-label">
                <span>
                  리소스{" "}
                  <small>
                    {resources.length}
                    {cursor && "+"}
                  </small>
                </span>
                {cursor && (
                  <Button
                    variant="ghost"
                    size="small"
                    onClick={() => void run("list")}
                    disabled={!!busy}
                  >
                    {busy === "list" ? "불러오는 중…" : "더 불러오기"}
                  </Button>
                )}
              </div>
              {resources.length ? (
                <Select
                  ariaLabel="리소스"
                  placeholder="리소스를 선택하세요"
                  value={selection}
                  onValueChange={(uri) => {
                    if (resources.some((item) => item.uri === uri))
                      void run("read", uri);
                  }}
                  options={resources.map(({ uri, label }) => ({
                    value: uri,
                    label,
                  }))}
                  disabled={busy === "list"}
                  contentClassName="mcp-resources"
                />
              ) : (
                <p role="status">가져올 리소스가 없어요.</p>
              )}
            </div>
          )}
          {!!resources?.length && (
            <div className="mcp-field">
              <div className="assistant-field-label">
                <span>미리보기</span>
                {selected && selected.label !== selected.uri && (
                  <small className="mcp-uri" dir="auto">
                    {selected.uri}
                  </small>
                )}
                {!!preview && (
                  <small>{preview.length.toLocaleString("ko-KR")}자</small>
                )}
              </div>
              <div
                className="mcp-preview"
                role="region"
                aria-label="미리보기"
                tabIndex={preview ? 0 : undefined}
                aria-busy={busy === "read"}
                dir="auto"
                key={selection}
              >
                {preview || (
                  <p role="status">
                    {busy === "read" ? (
                      <>
                        <LoaderCircle size={15} />
                        불러오는 중
                      </>
                    ) : (
                      "리소스를 선택하면 내용을 확인할 수 있어요."
                    )}
                  </p>
                )}
              </div>
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          {resources && (
            <div className="dialog-actions">
              <Button className="dialog-action" onClick={onClose}>
                취소
              </Button>
              <Button
                className="dialog-action"
                variant="primary"
                onClick={() => selected && onUse(preview, selected.label)}
                disabled={!!busy || !preview || !selected}
              >
                가져오기
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
