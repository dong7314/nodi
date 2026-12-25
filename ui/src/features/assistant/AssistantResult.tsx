import { Check, Copy, Pencil, X } from "lucide-react";
import { useRef, useLayoutEffect, type RefObject } from "react";
import { AssistantMark } from "../../components/ui/assistant-mark";
import { Button, IconButton } from "../../components/ui/button";
import { Textarea } from "../../components/ui/input";
import type { AssistantDraft } from "./AssistantWorkspace";

export function AssistantResult({
  result,
  output,
  partial,
  onCopy,
  onCreatePage,
  onEdit,
  onClose,
}: {
  result: RefObject<HTMLElement | null>;
  output: AssistantDraft["output"];
  partial: string | null;
  onCopy: (text: string) => void;
  onCreatePage: (title: string, text: string) => void;
  onEdit: (text: string | undefined) => void;
  onClose: () => void;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const response = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const loading = partial !== null;
  useLayoutEffect(() => {
    const node = response.current;
    if (!node || !loading) return;
    if (!partial) follow.current = true;
    if (follow.current) node.scrollTop = node.scrollHeight;
  }, [partial, loading]);
  const editing = output?.edit !== undefined;
  const ready = !loading && !!output;
  const answer = output?.edit ?? output?.text ?? "";
  return (
    <article
      ref={result}
      className="assistant-result"
      aria-busy={loading}
      aria-label="AI 결과"
    >
      <header>
        <AssistantMark size={21} />
        <h2 role="status">{loading ? "작성 중" : output?.title}</h2>
        {ready && (
          <>
            <IconButton
              label={editing ? "편집 완료" : "결과 편집"}
              disabled={editing && !answer.trim()}
              onClick={() => {
                onEdit(editing ? undefined : answer);
                if (!editing)
                  requestAnimationFrame(() => input.current?.focus());
              }}
            >
              {editing ? <Check size={16} /> : <Pencil size={15} />}
            </IconButton>
            <IconButton
              label={editing ? "편집 취소" : "결과 닫기"}
              onClick={onClose}
            >
              <X size={16} />
            </IconButton>
          </>
        )}
      </header>
      {ready && editing ? (
        <Textarea
          appearance="inline"
          ref={input}
          aria-label="결과 편집"
          value={answer}
          maxLength={60000}
          onChange={(e) => onEdit(e.target.value)}
        />
      ) : (
        <div
          className="assistant-answer"
          ref={response}
          onScroll={(event) => {
            const el = event.currentTarget;
            follow.current =
              el.scrollHeight - el.clientHeight - el.scrollTop < 24;
          }}
          dir="auto"
          tabIndex={0}
        >
          {partial === "" ? (
            <span className="assistant-wait" aria-hidden>
              <i />
              <i />
              <i />
            </span>
          ) : (
            (partial ?? answer)
          )}
        </div>
      )}
      {ready && (
        <footer>
          {output.stale && (
            <span className="assistant-previous">이전 결과</span>
          )}
          <Button
            variant="ghost"
            size="small"
            disabled={!answer.trim()}
            leadingIcon={<Copy size={14} />}
            onClick={() => onCopy(answer)}
          >
            복사
          </Button>
          <Button
            size="small"
            disabled={!answer.trim()}
            onClick={() => onCreatePage(output.title, answer)}
          >
            새 노트로 저장
          </Button>
        </footer>
      )}
    </article>
  );
}
