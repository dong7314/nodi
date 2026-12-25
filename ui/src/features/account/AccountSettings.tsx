import { Check, CheckCircle2, XCircle } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { isComposingKey } from "../../ime";
import { NODI_INITIAL_AVATAR_ICON, NodiUserAvatar } from "../../NodiUserAvatar";
import type { NodiAvatarColor, NodiUser } from "../../sharing-store";
import { SettingsContentHeader } from "./SettingsContentHeader";

export const avatarColors: NodiAvatarColor[] = [
  "purple",
  "blue",
  "green",
  "orange",
  "pink",
  "gray",
];

export const avatarIcons = [
  "",
  NODI_INITIAL_AVATAR_ICON,
  "✨",
  "🌿",
  "🌙",
  "📚",
  "🎯",
  "☕",
  "🪴",
  "🧩",
  "🚀",
];

export type AccountSettingsProps = {
  user: NodiUser;
  draftName: string;
  avatarColor: NodiAvatarColor;
  avatarIcon: string;
  nameInputRef: React.RefObject<HTMLInputElement | null>;
  currentPassword: string;
  nextPassword: string;
  passwordConfirmation: string;
  passwordFeedback: { kind: "success" | "error"; text: string } | null;
  passwordSaving: boolean;
  onNameChange: (value: string) => void;
  onAvatarColorChange: (value: NodiAvatarColor) => void;
  onAvatarIconChange: (value: string) => void;
  onCurrentPasswordChange: (value: string) => void;
  onNextPasswordChange: (value: string) => void;
  onPasswordConfirmationChange: (value: string) => void;
  onSavePassword: () => void;
  onSaveProfile: () => void;
};

export function AccountSettings({
  user,
  draftName,
  avatarColor,
  avatarIcon,
  nameInputRef,
  currentPassword,
  nextPassword,
  passwordConfirmation,
  passwordFeedback,
  passwordSaving,
  onNameChange,
  onAvatarColorChange,
  onAvatarIconChange,
  onCurrentPasswordChange,
  onNextPasswordChange,
  onPasswordConfirmationChange,
  onSavePassword,
  onSaveProfile,
}: AccountSettingsProps) {
  return (
    <>
      <SettingsContentHeader title="계정 설정" />
      <section className="workspace-settings-section">
        <div className="workspace-settings-section-heading">
          <span>
            <strong>사용자 프로필</strong>
          </span>
        </div>
        <div className="workspace-avatar-editor">
          <NodiUserAvatar
            user={{
              ...user,
              name: draftName || user.name,
              avatarColor,
              avatarIcon,
            }}
            className="workspace-avatar-preview"
          />
          <div>
            <div
              className="workspace-avatar-icons"
              aria-label="사용자 프로필 선택"
            >
              {avatarIcons.map((icon) => {
                const isAutomaticAvatar = icon === "";
                const isInitialAvatar = icon === NODI_INITIAL_AVATAR_ICON;

                return (
                  <button
                    type="button"
                    key={icon || "automatic"}
                    className={avatarIcon === icon ? "is-selected" : ""}
                    aria-label={
                      isAutomaticAvatar
                        ? "이름과 이메일로 자동 생성"
                        : isInitialAvatar
                          ? "이름 첫 글자 사용"
                          : `${icon} 아이콘`
                    }
                    aria-pressed={avatarIcon === icon}
                    onClick={() => onAvatarIconChange(icon)}
                  >
                    {isAutomaticAvatar || isInitialAvatar ? (
                      <NodiUserAvatar
                        user={{
                          ...user,
                          name: draftName || user.name,
                          avatarColor,
                          avatarIcon: isInitialAvatar
                            ? NODI_INITIAL_AVATAR_ICON
                            : undefined,
                        }}
                        className="workspace-avatar-auto-option"
                      />
                    ) : (
                      icon
                    )}
                  </button>
                );
              })}
            </div>
            <div
              className="workspace-avatar-colors"
              aria-label="사용자 프로필 색상"
            >
              {avatarColors.map((color) => (
                <button
                  type="button"
                  key={color}
                  data-color={color}
                  className={avatarColor === color ? "is-selected" : ""}
                  aria-label={`${color} 색상`}
                  aria-pressed={avatarColor === color}
                  onClick={() => onAvatarColorChange(color)}
                >
                  {avatarColor === color && <Check size={11} />}
                </button>
              ))}
            </div>
          </div>
        </div>
        <label className="workspace-settings-field">
          <span>이름</span>
          <Input
            appearance="inline"
            ref={nameInputRef}
            value={draftName}
            maxLength={40}
            onChange={(event) => onNameChange(event.target.value)}
            onKeyDown={(event) => {
              if (isComposingKey(event.nativeEvent)) return;
              if (event.key === "Enter") onSaveProfile();
            }}
          />
        </label>
        <label className="workspace-settings-field">
          <span>이메일</span>
          <Input appearance="inline" value={user.email} readOnly disabled />
        </label>
      </section>

      <section className="workspace-settings-section">
        <div className="workspace-settings-section-heading">
          <span>
            <strong>비밀번호 변경</strong>
            <small>비밀번호를 변경하면 모든 기기에서 로그아웃돼요.</small>
          </span>
        </div>
        <div className="workspace-password-fields">
          <label className="workspace-settings-field">
            <span>현재 비밀번호</span>
            <Input
              appearance="inline"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => onCurrentPasswordChange(event.target.value)}
              placeholder="현재 비밀번호"
            />
          </label>
          <label className="workspace-settings-field">
            <span>새 비밀번호</span>
            <Input
              appearance="inline"
              type="password"
              autoComplete="new-password"
              value={nextPassword}
              onChange={(event) => onNextPasswordChange(event.target.value)}
              placeholder="8자 이상"
            />
          </label>
          <label className="workspace-settings-field">
            <span>비밀번호 확인</span>
            <Input
              appearance="inline"
              type="password"
              autoComplete="new-password"
              value={passwordConfirmation}
              onChange={(event) =>
                onPasswordConfirmationChange(event.target.value)
              }
              onKeyDown={(event) => {
                if (isComposingKey(event.nativeEvent)) return;
                if (event.key === "Enter") onSavePassword();
              }}
              placeholder="새 비밀번호 다시 입력"
            />
          </label>
        </div>
        <div className="workspace-password-actions dialog-actions">
          {passwordFeedback && (
            <span
              role="status"
              className={
                passwordFeedback.kind === "success" ? "is-success" : "is-error"
              }
            >
              {passwordFeedback.kind === "success" ? (
                <CheckCircle2 size={13} />
              ) : (
                <XCircle size={13} />
              )}
              {passwordFeedback.text}
            </span>
          )}
          <Button
            className="dialog-action"
            onClick={onSavePassword}
            disabled={passwordSaving || !nextPassword || !passwordConfirmation}
          >
            {passwordSaving ? "변경 중…" : "비밀번호 변경"}
          </Button>
        </div>
      </section>
    </>
  );
}
