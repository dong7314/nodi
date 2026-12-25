import { CheckCircle2, Clock3 } from "lucide-react";
import type { RegistrationRequest } from "../../account-store";
import { Button } from "../../components/ui/button";
import { SettingsContentHeader } from "./SettingsContentHeader";
export function RegistrationSettings({
  pendingRequests,
  decidedRequests,
  onDecision,
}: {
  pendingRequests: RegistrationRequest[];
  decidedRequests: RegistrationRequest[];
  onDecision: (requestId: string, status: "approved" | "rejected") => void;
}) {
  return (
    <>
      <SettingsContentHeader title="회원가입 관리" />
      <section className="workspace-settings-section">
        <div className="workspace-settings-section-heading">
          <Clock3 size={15} />
          <span>
            <strong>승인 대기 {pendingRequests.length}건</strong>
            <small>가입을 승인하면 해당 사용자가 로그인할 수 있어요.</small>
          </span>
        </div>
        {pendingRequests.length > 0 ? (
          <div className="workspace-registration-list">
            {pendingRequests.map((request) => (
              <article key={request.id}>
                <span>{request.name.trim().charAt(0) || "N"}</span>
                <div>
                  <strong>{request.name}</strong>
                  <small>
                    {request.email} · {formatRequestDate(request.requestedAt)}
                  </small>
                </div>
                <Button
                  className="dialog-action"
                  onClick={() => onDecision(request.id, "rejected")}
                >
                  거절
                </Button>
                <Button
                  className="dialog-action"
                  variant="primary"
                  onClick={() => onDecision(request.id, "approved")}
                >
                  승인
                </Button>
              </article>
            ))}
          </div>
        ) : (
          <div className="workspace-registration-empty">
            <CheckCircle2 size={20} />
            <strong>대기 중인 가입 요청이 없어요.</strong>
          </div>
        )}
      </section>
      {decidedRequests.length > 0 && (
        <section className="workspace-settings-section">
          <div className="workspace-settings-section-heading">
            <span>
              <strong>최근 처리 내역</strong>
            </span>
          </div>
          <div className="workspace-registration-history">
            {decidedRequests.map((request) => (
              <div key={request.id}>
                <span>
                  {request.name}
                  <small>{request.email}</small>
                </span>
                <em
                  className={
                    request.status === "approved"
                      ? "is-approved"
                      : "is-rejected"
                  }
                >
                  {request.status === "approved" ? "승인됨" : "거절됨"}
                </em>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

export function formatRequestDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "날짜 정보 없음";
  return new Intl.DateTimeFormat("ko-KR", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
