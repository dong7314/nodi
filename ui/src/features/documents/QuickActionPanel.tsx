import { Copy, FilePenLine, FileText, Link, ListChecks } from "lucide-react";
import { Button } from "../../components/ui/button";
import { DialogCloseButton } from "../../components/ui/dialog-close-button";

export function QuickActionPanel({
  type,
  pageLink,
  onClose,
  onCopy,
  onDraft,
}: {
  type: "draft" | "link";
  pageLink: string;
  onClose: () => void;
  onCopy: () => void;
  onDraft: (kind: "plan" | "meeting") => void;
}) {
  return (
    <aside
      className="quick-action-panel"
      aria-label={type === "draft" ? "초안 도구" : "링크 도구"}
    >
      <header>
        <span>
          {type === "draft" ? (
            <>
              <FilePenLine size={17} /> 초안 도구
            </>
          ) : (
            <>
              <Link size={17} /> 페이지 링크
            </>
          )}
        </span>
        <DialogCloseButton label="패널 닫기" onClick={onClose} />
      </header>
      {type === "draft" ? (
        <div className="quick-panel-body">
          <button type="button" onClick={() => onDraft("plan")}>
            <ListChecks size={17} />
            <span>
              <strong>실행 계획</strong>
              <small>다음 행동 체크리스트 추가</small>
            </span>
          </button>
          <button type="button" onClick={() => onDraft("meeting")}>
            <FileText size={17} />
            <span>
              <strong>회의록</strong>
              <small>요약과 결정 사항 추가</small>
            </span>
          </button>
        </div>
      ) : (
        <div className="quick-panel-body">
          <div className="quick-link" title={pageLink}>
            <span>{pageLink}</span>
          </div>
          <Button className="copy-action dialog-action" onClick={onCopy}>
            <Copy size={15} /> 페이지 링크 복사
          </Button>
        </div>
      )}
    </aside>
  );
}
