import { useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import type { LocalSaveState } from "./workspace-model";

const states = {
  saving: {
    label: "저장 중",
    accountHint: "변경 사항을 저장하고 있어요.",
    localHint: "이 브라우저에 저장하고 있어요.",
  },
  saved: {
    label: "저장됨",
    accountHint: "변경 사항이 자동으로 저장됐어요.",
    localHint: "변경 사항이 이 브라우저에만 저장됐어요.",
  },
  error: {
    label: "저장 실패",
    accountHint: "저장하지 못했어요.\n닫기 전에 변경 내용을 복사해 주세요.",
    localHint:
      "이 브라우저에 저장하지 못했어요.\n닫기 전에 변경 내용을 복사해 주세요.",
  },
};

type SaveStatusProps = {
  state: LocalSaveState;
  isAuthenticated: boolean;
};

function SaveGlyph({ state, isAuthenticated }: SaveStatusProps) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {isAuthenticated ? (
        <path d="M7 20.25a5.25 5.25 0 0 1-2.3-9.97 7.1 7.1 0 0 1 14-.97A5.55 5.55 0 0 1 17 20.25Z" />
      ) : (
        <>
          <rect x="2" y="2.5" width="20" height="15" rx="2" />
          <path d="M12 17.5v4m-4 0h8" />
        </>
      )}
      <g
        transform={isAuthenticated ? "translate(12 12.5)" : "translate(12 10)"}
        strokeWidth="2"
      >
        {/* Keep the check mounted so it only draws on a transition to saved. */}
        <path className="save-check" pathLength="1" d="M-3.6 0-1 2.6 3.8-2.3" />
        {state === "saving" && (
          <g transform={isAuthenticated ? undefined : "rotate(180)"}>
            <path className="save-arrow" d="M0 3.25v-6.5m-3 3 3-3 3 3" />
          </g>
        )}
        {state === "error" && (
          <g className="save-alert">
            <path d="M0-3.65v4" />
            <circle cy="3.55" r="1.1" fill="currentColor" stroke="none" />
          </g>
        )}
      </g>
    </svg>
  );
}

export function SaveStatus({ state, isAuthenticated }: SaveStatusProps) {
  // Realtime acknowledgements can arrive between keystrokes. Only debounce
  // the completion indicator, never writes or failures.
  const [pending, setPending] = useState(state === "saving");
  useEffect(() => {
    if (state !== "saved") {
      setPending(state === "saving");
      return;
    }
    if (!pending) return;
    const timer = window.setTimeout(() => setPending(false), 240);
    return () => window.clearTimeout(timer);
  }, [state, pending]);

  const status = state === "saved" && pending ? "saving" : state;
  const { label, accountHint, localHint } = states[status];

  return (
    <span
      className={`save-state is-${status}`}
      role="status"
      aria-atomic="true"
    >
      <Button
        className="icon-button save-indicator"
        data-nodi-tooltip={isAuthenticated ? accountHint : localHint}
        data-nodi-tooltip-toggle
        onMouseDown={(event) => event.preventDefault()}
      >
        <SaveGlyph state={status} isAuthenticated={isAuthenticated} />
        <span className="sr-only">{label}</span>
      </Button>
    </span>
  );
}
