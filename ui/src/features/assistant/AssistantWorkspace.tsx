import { ChevronDown } from "lucide-react";
import { AssistantMark } from "../../components/ui/assistant-mark";
import { AssistantResult } from "./AssistantResult";
import { TaskBar } from "./TaskBar";
import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { Button } from "../../components/ui/button";
import { AssistantComposer } from "./AssistantComposer";
import type { StoredPages } from "../../page-store";
import { AssistantDialog, ModelSettings } from "./AssistantDialog";
import { McpSource } from "./mcp/McpSource";
import { NoteSource } from "./NoteSource";
import {
  connectionError,
  generateText,
  rememberModel,
  savedModel,
  tasks,
  textLimit,
  type DiscoveredModel,
  type Task,
} from "./ollama";
import "./assistant.css";

type Props = {
  userId: string;
  pages: StoredPages;
  onCreatePage: (title: string, text: string) => void;
  onNotice: (message: string) => void;
};
export type AssistantDraft = {
  task: Task;
  text: string;
  label: string;
  request: string;
  showReference?: boolean;
  formats?: Partial<Record<Task, number>>;
  output?: { title: string; text: string; edit?: string; stale?: boolean };
};

export type SourceDialog = "model" | "notes" | "mcp";
export function AssistantWorkspace({
  userId,
  pages,
  onCreatePage,
  onNotice,
  draft,
}: Props & { draft: RefObject<AssistantDraft> }) {
  const [model, setModel] = useState(() => savedModel(userId));
  const inventory = useRef<DiscoveredModel[]>([]);
  const [form, setForm] = useState(draft.current);
  const { task, text, request, label, output } = form;
  const format = form.formats?.[task] ?? 0;
  const [dialog, setDialog] = useState<SourceDialog | null>(null);
  const [partial, setPartial] = useState<string | null>(null);
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  const result = useRef<HTMLElement>(null);
  const source = useRef<HTMLTextAreaElement>(null);
  const loading = partial !== null;
  const custom = task === "custom";
  const overLimit = text.length > textLimit;
  const editing = output?.edit !== undefined;
  const update = (patch: Partial<AssistantDraft>) => {
    const previous = draft.current.output;
    const outdated =
      previous &&
      !previous.stale &&
      ("text" in patch ||
        "request" in patch ||
        "task" in patch ||
        "formats" in patch);
    draft.current = {
      ...draft.current,
      ...(outdated ? { output: { ...previous, stale: true } } : {}),
      ...patch,
    };
    setForm(draft.current);
    setError("");
  };
  useLayoutEffect(() => () => active.current?.abort(), []);

  function editResult(edit?: string, cancel = false) {
    if (!output) return;
    const text =
      !cancel && edit === undefined
        ? (output.edit ?? output.text)
        : output.text;
    update({ output: { ...output, text, edit } });
  }

  function importText(content: string, name: string) {
    setDialog(null);
    if (!content.trim()) {
      onNotice("가져올 본문 텍스트가 없어요");
      return;
    }
    const appending = !!text.trim();
    update({
      text: appending ? text.trimEnd() + "\n\n" + content : content,
      label: appending ? "" : name,
      ...(custom ? { showReference: true } : {}),
    });
    requestAnimationFrame(() => {
      const input = source.current;
      if (input) input.scrollTop = appending ? input.scrollHeight : 0;
    });
  }

  async function run() {
    if (!model || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setPartial("");
    setError("");
    requestAnimationFrame(() =>
      result.current?.scrollIntoView({ block: "nearest" }),
    );
    try {
      const answer = await generateText(
        model,
        task,
        text,
        request,
        controller.signal,
        (content) => {
          if (!controller.signal.aborted) setPartial(content);
        },
        format,
      );
      if (!controller.signal.aborted) {
        // A request or a resource URI can contain private details. Never
        // promote them to synced page metadata or the recent-notes list.
        const title = custom
          ? "요청 결과"
          : label
            ? Array.from(label).slice(0, 60).join("") +
              " · " +
              tasks[task].label
            : tasks[task].label + " 결과";
        update({ output: { text: answer, title } });
      }
    } catch (reason) {
      if (!controller.signal.aborted) {
        inventory.current = [];
        setError(connectionError(reason));
      }
    } finally {
      if (active.current === controller) {
        active.current = null;
        setPartial(null);
      }
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      onNotice("결과를 복사했어요");
    } catch {
      onNotice("클립보드 권한을 확인해 주세요");
    }
  }

  const compare = loading || !!output;
  return (
    <section className="assistant-workspace" aria-label="AI 도구">
      <div className="assistant-desk" data-compare={compare}>
        <header>
          <h1>
            <AssistantMark size={36} /> AI 도구
          </h1>
          <Button
            disabled={loading}
            onClick={() => setDialog("model")}
            variant="default"
            aria-haspopup="dialog"
            className="assistant-model-trigger"
            leadingIcon={
              <span className="assistant-model-dot" data-selected={!!model} />
            }
            trailingIcon={<ChevronDown size={14} />}
            data-nodi-tooltip={model ? "로컬 모델 변경" : "Ollama 연결 설정"}
          >
            {model?.name || "로컬 모델 연결"}
          </Button>
        </header>
        <TaskBar
          task={task}
          format={format}
          disabled={loading}
          onChange={(id) => {
            if (task !== id) update({ task: id });
          }}
          hasReference={!!text || !!form.showReference}
          requestLength={request.length}
          onReference={() => {
            update({ showReference: true });
            requestAnimationFrame(() => source.current?.focus());
          }}
          onFormat={(value) =>
            update({ formats: { ...form.formats, [task]: value } })
          }
        />
        <div className="assistant-panels">
          <AssistantComposer
            form={form}
            source={source}
            hasModel={!!model}
            loading={loading}
            onOpen={setDialog}
            update={update}
            onRun={run}
            onStop={() => active.current?.abort()}
          />
          {compare && (
            <AssistantResult
              result={result}
              partial={partial}
              output={output}
              onEdit={editResult}
              onCreatePage={onCreatePage}
              onCopy={copy}
              onClose={() =>
                editing
                  ? editResult(undefined, true)
                  : update({ output: undefined })
              }
            />
          )}
        </div>
        {overLimit && (
          <p role="alert">
            실행하려면 원문을 {textLimit.toLocaleString("ko-KR")}자 이하로 줄여
            주세요.
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        {!compare && (
          <NoteSource pages={pages} userId={userId} onUse={importText} recent />
        )}
      </div>
      {dialog && (
        <AssistantDialog
          icon={dialog === "model" ? <AssistantMark size={22} /> : undefined}
          title={
            dialog === "model"
              ? "로컬 모델 연결"
              : dialog === "notes"
                ? "내 노트에서 가져오기"
                : "MCP에서 가져오기"
          }
          onClose={() => setDialog(null)}
        >
          {dialog === "model" ? (
            <ModelSettings
              model={model}
              inventory={inventory}
              onChange={(next) => {
                setModel(next);
                rememberModel(userId, next);
                setDialog(null);
                setError("");
              }}
            />
          ) : dialog === "notes" ? (
            <NoteSource userId={userId} pages={pages} onUse={importText} />
          ) : (
            <McpSource
              userId={userId}
              onUse={(content) => importText(content, "MCP 자료")}
              onClose={() => setDialog(null)}
            />
          )}
        </AssistantDialog>
      )}
    </section>
  );
}
