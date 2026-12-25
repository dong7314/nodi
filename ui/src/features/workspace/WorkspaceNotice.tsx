import { X } from "lucide-react";
import "../../styles/notice.css";
import type { useWorkspaceNotices } from "./useWorkspaceNotices";

export function WorkspaceNotice({
  notice,
  dismiss,
}: Pick<ReturnType<typeof useWorkspaceNotices>, "notice" | "dismiss">) {
  return (
    <div className="notice-area" aria-live="polite" aria-atomic="true">
      {notice && (
        <div className={notice.closing ? "toast is-leaving" : "toast"}>
          <span>{notice.message}</span>
          <button
            type="button"
            aria-label="알림 닫기"
            onMouseDown={(event) => event.preventDefault()}
            onClick={dismiss}
          >
            <X size={16} strokeWidth={1.8} aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}
