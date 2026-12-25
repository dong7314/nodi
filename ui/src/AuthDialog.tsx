import { CheckCircle2, Eye, EyeOff, KeyRound } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  loginLocalAccount,
  readLastLocalAuthEmail,
  registerLocalAccount,
  type LocalAuthUser,
} from "./account-store";
import { Button } from "./components/ui/button";
import { DialogCloseButton } from "./components/ui/dialog-close-button";
import { Input } from "./components/ui/input";

export type AuthDialogMode = "login" | "signup";

type AuthDialogProps = {
  initialMode: AuthDialogMode;
  onPrepareAuthentication: () => void;
  onAuthenticationFinished: () => void;
  onAuthenticated: (user: LocalAuthUser) => void;
  onClose: () => void;
};

export function AuthDialog({
  initialMode,
  onPrepareAuthentication,
  onAuthenticationFinished,
  onAuthenticated,
  onClose,
}: AuthDialogProps) {
  const [mode, setMode] = useState<AuthDialogMode>(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState(readLastLocalAuthEmail);
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const submittingRef = useRef(false);
  const closingRef = useRef(false);
  const mountedRef = useRef(true);
  const closeTimerRef = useRef<number | null>(null);
  const successTimerRef = useRef<number | null>(null);
  const [feedback, setFeedback] = useState<{
    kind: "error" | "success";
    message: string;
  } | null>(null);

  const title = mode === "login" ? "Nodi에 로그인" : "Nodi 회원가입";
  const formValid = useMemo(
    () =>
      mode === "login"
        ? Boolean(email.trim() && password.length >= 8)
        : Boolean(
            name.trim().length >= 2 &&
              email.trim() &&
              password.length >= 8 &&
              password === passwordConfirmation,
          ),
    [email, mode, name, password, passwordConfirmation],
  );

  const closeWithAnimation = useCallback(() => {
    if (closingRef.current || submittingRef.current) return;
    closingRef.current = true;
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(onClose, 150);
  }, [onClose]);

  const switchMode = (nextMode: AuthDialogMode) => {
    if (submittingRef.current || closingRef.current) return;
    setMode(nextMode);
    setFeedback(null);
    setPassword("");
    setPasswordConfirmation("");
  };

  const submit = async () => {
    if (!formValid || submittingRef.current || closingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setFeedback(null);
    let awaitingReload = false;
    try {
      const prepare = () => {
        if (!mountedRef.current)
          throw new Error("인증 창이 닫혔어요. 다시 시도해 주세요.");
        onPrepareAuthentication();
      };
      // Check before sending credentials and again before replacing the guest
      // cache: an attachment may have completed while the request was pending.
      prepare();
      const result =
        mode === "login"
          ? await loginLocalAccount(email, password, prepare)
          : await registerLocalAccount({ name, email, password }, prepare);
      if (!mountedRef.current) return;
      if (!result.ok) {
        setFeedback({ kind: "error", message: result.message });
        return;
      }
      if (result.user) {
        awaitingReload = true;
        setFeedback({ kind: "success", message: result.message });
        successTimerRef.current = window.setTimeout(
          () => onAuthenticated(result.user!),
          240,
        );
        return;
      }
      setFeedback({ kind: "success", message: result.message });
      setMode("login");
      setPassword("");
      setPasswordConfirmation("");
    } catch (error) {
      setFeedback({
        kind: "error",
        message:
          error instanceof Error
            ? error.message
            : "요청을 처리하지 못했어요. 다시 시도해 주세요.",
      });
    } finally {
      if (!awaitingReload) {
        submittingRef.current = false;
        setSubmitting(false);
        onAuthenticationFinished();
      }
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (closeTimerRef.current !== null)
        window.clearTimeout(closeTimerRef.current);
      if (successTimerRef.current !== null)
        window.clearTimeout(successTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeWithAnimation();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeWithAnimation]);

  return createPortal(
    <div
      className={`auth-layer ${isClosing ? "is-closing" : ""}`}
      role="presentation"
    >
      <button
        type="button"
        className="auth-backdrop"
        aria-label="인증 창 바깥 영역 닫기"
        disabled={submitting}
        onClick={closeWithAnimation}
      />
      <section
        className={`auth-dialog ${isClosing ? "is-closing" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-dialog-title"
      >
        <header className="auth-heading">
          <img className="auth-brand-mark" src="/favicon.svg" alt="" />
          <h1 id="auth-dialog-title">{title}</h1>
          <DialogCloseButton
            label="인증 창 닫기"
            disabled={submitting}
            onClick={closeWithAnimation}
          />
        </header>

        <div className="auth-tabs" role="tablist" aria-label="인증 방식">
          <button
            type="button"
            role="tab"
            disabled={submitting}
            aria-selected={mode === "login"}
            className={mode === "login" ? "is-active" : ""}
            onClick={() => switchMode("login")}
          >
            로그인
          </button>
          <button
            type="button"
            role="tab"
            disabled={submitting}
            aria-selected={mode === "signup"}
            className={mode === "signup" ? "is-active" : ""}
            onClick={() => switchMode("signup")}
          >
            회원가입
          </button>
        </div>

        <form
          className="auth-form"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          {mode === "signup" && (
            <label>
              <span>이름</span>
              <Input
                appearance="inline"
                autoFocus
                value={name}
                disabled={submitting}
                autoComplete="name"
                maxLength={40}
                placeholder="Nodi에서 사용할 이름"
                onChange={(event) => setName(event.target.value)}
              />
            </label>
          )}
          <label>
            <span>이메일</span>
            <Input
              appearance="inline"
              autoFocus={mode === "login"}
              type="email"
              value={email}
              disabled={submitting}
              autoComplete="email"
              placeholder="name@example.com"
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label>
            <span>비밀번호</span>
            <span className="auth-password-field">
              <Input
                appearance="inline"
                type={showPassword ? "text" : "password"}
                value={password}
                disabled={submitting}
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
                placeholder="8자 이상"
                onChange={(event) => setPassword(event.target.value)}
              />
              <button
                type="button"
                className="dialog-icon"
                aria-label={showPassword ? "비밀번호 숨기기" : "비밀번호 보기"}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((visible) => !visible)}
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </span>
          </label>
          {mode === "signup" && (
            <label>
              <span>비밀번호 확인</span>
              <Input
                appearance="inline"
                type={showPassword ? "text" : "password"}
                value={passwordConfirmation}
                disabled={submitting}
                autoComplete="new-password"
                placeholder="비밀번호를 다시 입력"
                onChange={(event) =>
                  setPasswordConfirmation(event.target.value)
                }
              />
            </label>
          )}

          {feedback && (
            <div className={`auth-feedback is-${feedback.kind}`} role="status">
              {feedback.kind === "success" ? (
                <CheckCircle2 size={15} />
              ) : (
                <KeyRound size={15} />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          <Button
            type="submit"
            variant="primary"
            className="auth-submit dialog-action"
            disabled={!formValid || submitting}
          >
            {submitting
              ? "확인 중…"
              : mode === "login"
                ? "로그인"
                : "회원가입 요청"}
          </Button>
        </form>

        <p className="auth-local-note">
          {mode === "login"
            ? "로그인 없이 쓴 메모는 이 브라우저에만 저장돼요."
            : "관리자가 가입을 승인하면 로그인할 수 있어요."}
        </p>
      </section>
    </div>,
    document.body,
  );
}
