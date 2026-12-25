import { ArrowUp, Files, Plug, Square, X } from "lucide-react";
import type { RefObject } from "react";
import { Button, IconButton } from "../../components/ui/button";
import { Textarea } from "../../components/ui/input";
import { isComposingKey } from "../../ime";
import { shortcut } from "../../keyboard-shortcuts";
import type { AssistantDraft, SourceDialog } from "./AssistantWorkspace";
import { tasks, textLimit } from "./ollama";

const placeholders = {
  summary: "요약할 글을 입력하세요.",
  actions: "회의록이나 메모를 입력하세요.",
  polish: "다듬을 문장이나 문단을 입력하세요.",
  custom: "참고할 글을 입력하세요.",
};

export function AssistantComposer({
  form,
  source,
  hasModel,
  loading,
  onOpen,
  update,
  onRun,
  onStop,
}: {
  form: AssistantDraft;
  source: RefObject<HTMLTextAreaElement | null>;
  hasModel: boolean;
  loading: boolean;
  onOpen: (dialog: SourceDialog) => void;
  update: (patch: Partial<AssistantDraft>) => void;
  onRun: () => void;
  onStop: () => void;
}) {
  const { text, request, task, label } = form;
  const custom = task === "custom";
  const showReference = custom && (!!text || form.showReference);
  const overLimit = text.length > textLimit;
  const editing = form.output?.edit !== undefined;
  const valid =
    !editing && !overLimit && !!(custom ? request.trim() : text.trim());
  return (
    <div
      className="assistant-compose"
      onKeyDown={(event) => {
        if (
          event.target instanceof HTMLTextAreaElement &&
          event.key === "Enter" &&
          (event.ctrlKey || event.metaKey) &&
          !isComposingKey(event.nativeEvent) &&
          valid &&
          !loading
        ) {
          event.preventDefault();
          if (!hasModel) onOpen("model");
          else onRun();
        }
      }}
    >
      <header>
        <h2>{custom ? "요청 사항" : label || "원문"}</h2>
        <div className="assistant-sources">
          <Button
            variant="ghost"
            size="small"
            disabled={loading}
            leadingIcon={<Files size={15} />}
            onClick={() => onOpen("notes")}
            aria-haspopup="dialog"
            data-nodi-tooltip={
              text.trim() ? "원문에 노트 추가" : "내 노트에서 가져오기"
            }
          >
            내 노트
          </Button>
          <Button
            variant="ghost"
            size="small"
            disabled={loading}
            leadingIcon={<Plug size={15} />}
            onClick={() => onOpen("mcp")}
            aria-haspopup="dialog"
            data-nodi-tooltip="MCP에서 가져오기"
          >
            MCP
          </Button>
        </div>
      </header>
      {custom && (
        <Textarea
          aria-label="요청 사항"
          appearance="inline"
          className="assistant-request"
          placeholder="어떤 작업을 할까요?"
          maxLength={2000}
          value={request}
          readOnly={loading}
          onChange={(e) => update({ request: e.target.value })}
        />
      )}
      {showReference && (
        <div className="assistant-reference">
          <span>{label || "참고할 글"}</span>
          {!text && !loading && (
            <IconButton
              label="참고할 글 닫기"
              onClick={() => update({ showReference: false })}
            >
              <X size={15} />
            </IconButton>
          )}
        </div>
      )}
      {(!custom || showReference) && (
        <Textarea
          appearance="inline"
          ref={source}
          aria-label="원문"
          className="assistant-input"
          placeholder={placeholders[task]}
          value={text}
          readOnly={loading}
          onChange={(e) =>
            update({
              text: e.target.value,
              label: e.target.value ? label : "",
              ...(custom ? { showReference: true } : {}),
            })
          }
        />
      )}
      <footer>
        <span className="assistant-count" data-limit={overLimit}>
          {custom && !showReference
            ? request.length.toLocaleString("ko-KR") + " / 2,000자"
            : text.length.toLocaleString("ko-KR") +
              " / " +
              textLimit.toLocaleString("ko-KR") +
              "자"}
        </span>
        {!!text && !loading && (
          <IconButton
            label="원문 지우기"
            onClick={() => {
              update({ text: "", label: "", showReference: custom });
              source.current?.focus();
            }}
          >
            <X size={14} />
          </IconButton>
        )}
        {loading ? (
          <Button onClick={onStop} leadingIcon={<Square size={12} />}>
            중지
          </Button>
        ) : (
          <Button
            variant="primary"
            onClick={() => (hasModel ? onRun() : onOpen("model"))}
            disabled={!valid}
            data-nodi-tooltip={
              editing
                ? "결과 편집을 마친 뒤 실행할 수 있어요"
                : shortcut("Enter")
            }
            trailingIcon={<ArrowUp size={15} />}
          >
            {!hasModel && valid ? "모델 선택" : tasks[task].action}
          </Button>
        )}
      </footer>
    </div>
  );
}
