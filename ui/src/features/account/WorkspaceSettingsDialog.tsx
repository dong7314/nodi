import type { SaveStarterPresets } from "../documents/starter-preset-persistence";
import type { PartialBlock } from "@blocknote/core";
import {
  LayoutTemplate,
  LogOut,
  Moon,
  ShieldCheck,
  Sun,
  UserRound,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  persistRegistrationRequests,
  readRegistrationRequests,
  REGISTRATION_REQUESTS_CHANGED_EVENT,
  updateLocalAccountRegistrationStatus,
  type RegistrationRequestStatus,
} from "../../account-store";
import { Button } from "../../components/ui/button";
import { DialogCloseButton } from "../../components/ui/dialog-close-button";
import { ConfirmDialog } from "../../components/ui/confirm-dialog";
import { DialogFocus } from "../../components/ui/dialog-focus";
import { isComposingKey } from "../../ime";
import { jsonEqual } from "../../json-equal";
import { NodiUserAvatar } from "../../NodiUserAvatar";
import { isPageIcon } from "../../page-icons";
import { authApi } from "../../server-api";
import type { NodiAvatarColor, NodiUser } from "../../sharing-store";
import {
  cloneStarterPresets,
  createStarterPreset,
  type StarterPreset,
} from "../../starter-presets";
import { backupWorkspaceCache } from "../../workspace-cache";
import { AccountSettings } from "./AccountSettings";
import { RegistrationSettings } from "./RegistrationSettings";
import { StarterPresetSettings } from "./StarterPresetSettings";
import { ThemeSettings } from "./ThemeSettings";

type SettingsTab = "account" | "theme" | "presets" | "registration";

type WorkspaceSettingsDialogProps = {
  user: NodiUser;
  theme: "light" | "dark";
  starterPresets: StarterPreset[];
  onThemeChange: (theme: "light" | "dark") => void;
  onStarterPresetsChange: SaveStarterPresets;
  onProfileChange: (profile: {
    name: string;
    avatarColor: NodiAvatarColor;
    avatarIcon?: string;
  }) => void;
  onLogout: () => void | Promise<void>;
  onClose: () => void;
};

export function WorkspaceSettingsDialog({
  user,
  theme,
  starterPresets,
  onThemeChange,
  onStarterPresetsChange,
  onProfileChange,
  onLogout,
  onClose,
}: WorkspaceSettingsDialogProps) {
  const isAdmin = user.role === "admin";
  const [activeTab, setActiveTab] = useState<SettingsTab>("account");
  const [draftName, setDraftName] = useState(user.name);
  const [avatarColor, setAvatarColor] = useState<NodiAvatarColor>(
    user.avatarColor,
  );
  const [avatarIcon, setAvatarIcon] = useState(user.avatarIcon ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [nextPassword, setNextPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [passwordFeedback, setPasswordFeedback] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const passwordSavingRef = useRef(false);
  const [registrationRequests, setRegistrationRequests] = useState(
    readRegistrationRequests,
  );
  const [draftStarterPresets, setDraftStarterPresets] = useState(() =>
    cloneStarterPresets(starterPresets),
  );
  const presetBase = useRef(starterPresets);
  const [selectedStarterPresetId, setSelectedStarterPresetId] = useState<
    string | null
  >(starterPresets[0]?.id ?? null);
  const [starterPresetsSaved, setStarterPresetsSaved] = useState(false);
  const [presetSaveError, setPresetSaveError] = useState("");
  const [isClosing, setIsClosing] = useState(false);
  const [logoutConfirmationOpen, setLogoutConfirmationOpen] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const closeWithAnimation = useCallback(() => {
    if (isClosing) return;
    setIsClosing(true);
    window.setTimeout(onClose, 150);
  }, [isClosing, onClose]);

  const pendingRequests = useMemo(
    () =>
      registrationRequests
        .filter((request) => request.status === "pending")
        .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt)),
    [registrationRequests],
  );
  const decidedRequests = useMemo(
    () =>
      registrationRequests
        .filter((request) => request.status !== "pending")
        .sort((a, b) => (b.decidedAt ?? "").localeCompare(a.decidedAt ?? ""))
        .slice(0, 5),
    [registrationRequests],
  );

  const saveProfile = () => {
    const nextName = draftName.trim();
    if (!nextName) {
      nameInputRef.current?.focus();
      return;
    }
    onProfileChange({
      name: nextName,
      avatarColor,
      avatarIcon: avatarIcon || undefined,
    });
    closeWithAnimation();
  };

  const savePassword = async () => {
    if (passwordSavingRef.current) return;
    setPasswordFeedback(null);
    if (!currentPassword) {
      setPasswordFeedback({
        kind: "error",
        text: "현재 비밀번호를 입력해 주세요.",
      });
      return;
    }
    if (nextPassword.length < 8) {
      setPasswordFeedback({
        kind: "error",
        text: "새 비밀번호는 8자 이상 입력해 주세요.",
      });
      return;
    }
    if (new TextEncoder().encode(nextPassword).length > 72) {
      setPasswordFeedback({
        kind: "error",
        text: "비밀번호는 UTF-8 기준 72바이트 이내로 입력해 주세요.",
      });
      return;
    }
    if (nextPassword !== passwordConfirmation) {
      setPasswordFeedback({
        kind: "error",
        text: "새 비밀번호와 확인란에 같은 비밀번호를 입력해 주세요.",
      });
      return;
    }
    passwordSavingRef.current = true;
    setPasswordSaving(true);
    let passwordChanged = false;
    try {
      // Changing the password revokes this session too. Preserve local drafts
      // before that irreversible server change and surface backup failures.
      backupWorkspaceCache();
      await authApi.changePassword(currentPassword, nextPassword);
      passwordChanged = true;
      setPasswordFeedback({
        kind: "success",
        text: "비밀번호를 변경했어요. 다시 로그인해 주세요.",
      });
      setCurrentPassword("");
      setNextPassword("");
      setPasswordConfirmation("");
      await onLogout();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "비밀번호를 변경하지 못했어요.";
      setPasswordFeedback({
        kind: "error",
        text: passwordChanged
          ? `비밀번호는 변경됐지만 로그아웃을 완료하지 못했어요. ${message}`
          : message,
      });
    } finally {
      passwordSavingRef.current = false;
      setPasswordSaving(false);
    }
  };

  const decideRegistration = async (
    requestId: string,
    status: Exclude<RegistrationRequestStatus, "pending">,
  ) => {
    const targetRequest = registrationRequests.find(
      (request) => request.id === requestId,
    );
    if (!targetRequest) return;
    let decidedAt = new Date().toISOString();
    try {
      const result = await authApi.decideRegistration(requestId, status);
      decidedAt = result.decidedAt;
    } catch {
      return;
    }
    const nextRequests = registrationRequests.map((request) =>
      request.id === requestId ? { ...request, status, decidedAt } : request,
    );
    setRegistrationRequests(nextRequests);
    persistRegistrationRequests(nextRequests);
    updateLocalAccountRegistrationStatus(targetRequest.email, status);
  };

  // A dialog may already be open when the account's full preset list arrives.
  // Refresh untouched drafts, but never treat absent cached items as deletions.
  useEffect(() => {
    if (
      presetBase.current === starterPresets ||
      !jsonEqual(presetBase.current, draftStarterPresets)
    )
      return;
    presetBase.current = starterPresets;
    setDraftStarterPresets(cloneStarterPresets(starterPresets));
    setSelectedStarterPresetId((id) =>
      starterPresets.some((preset) => preset.id === id)
        ? id
        : (starterPresets[0]?.id ?? null),
    );
    setPresetSaveError("");
  }, [starterPresets, draftStarterPresets]);

  const saveStarterPresets = () => {
    if (!jsonEqual(presetBase.current, starterPresets)) {
      setPresetSaveError("프리셋 목록이 변경됐어요. 설정을 다시 열어 주세요.");
      return;
    }
    const normalizedPresets: StarterPreset[] = draftStarterPresets.map(
      (preset, index) => ({
        ...preset,
        name: preset.name.trim() || `프리셋 ${index + 1}`,
        icon: isPageIcon(preset.icon) ? preset.icon : "✨",
        pageTitle: preset.pageTitle.trim() || "제목 없음",
        blocks:
          preset.blocks.length > 0
            ? preset.blocks
            : ([{ type: "paragraph", content: "" }] as PartialBlock[]),
      }),
    );
    setDraftStarterPresets(normalizedPresets);
    const error = onStarterPresetsChange(normalizedPresets);
    if (error) {
      setPresetSaveError(error);
      setStarterPresetsSaved(false);
      return;
    }
    presetBase.current = normalizedPresets;
    setPresetSaveError("");
    setStarterPresetsSaved(true);
    window.setTimeout(() => setStarterPresetsSaved(false), 1400);
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isComposingKey(event)) return;
      if (event.key === "Escape" && !logoutConfirmationOpen)
        closeWithAnimation();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [closeWithAnimation, logoutConfirmationOpen]);

  useEffect(() => {
    const syncRegistrationRequests = () =>
      setRegistrationRequests(readRegistrationRequests());
    window.addEventListener("storage", syncRegistrationRequests);
    window.addEventListener(
      REGISTRATION_REQUESTS_CHANGED_EVENT,
      syncRegistrationRequests,
    );
    return () => {
      window.removeEventListener("storage", syncRegistrationRequests);
      window.removeEventListener(
        REGISTRATION_REQUESTS_CHANGED_EVENT,
        syncRegistrationRequests,
      );
    };
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    void authApi
      .registrationRequests()
      .then((requests) => {
        if (active) setRegistrationRequests(requests);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [isAdmin]);

  return createPortal(
    <div
      className={`workspace-settings-layer ${isClosing ? "is-closing" : ""}`}
      role="presentation"
    >
      <button
        type="button"
        className="workspace-settings-backdrop"
        aria-label="설정 바깥 영역 닫기"
        onClick={closeWithAnimation}
      />
      <DialogFocus initialFocusRef={nameInputRef} closing={isClosing}>
        <section
          className={`workspace-settings-dialog ${isClosing ? "is-closing" : ""}`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="workspace-settings-title"
        >
          <header>
            <div>
              <strong id="workspace-settings-title">설정</strong>
            </div>
            <DialogCloseButton label="설정 닫기" onClick={closeWithAnimation} />
          </header>

          <div className="workspace-settings-layout">
            <nav
              className="workspace-settings-tabs"
              aria-label="설정 메뉴"
              role="tablist"
              aria-orientation="vertical"
            >
              <section className="workspace-settings-profile">
                <NodiUserAvatar
                  user={{ ...user, avatarColor, avatarIcon }}
                  className="workspace-settings-avatar"
                />
                <span>
                  <strong>{draftName.trim() || user.name}</strong>
                  <small>{user.email}</small>
                </span>
              </section>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "account"}
                className={activeTab === "account" ? "is-active" : ""}
                onClick={() => setActiveTab("account")}
              >
                <UserRound size={16} />
                <span>
                  <strong>계정</strong>
                  <small className="settings-assistive">
                    프로필과 비밀번호
                  </small>
                </span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "theme"}
                className={activeTab === "theme" ? "is-active" : ""}
                onClick={() => setActiveTab("theme")}
              >
                {theme === "dark" ? <Moon size={16} /> : <Sun size={16} />}
                <span>
                  <strong>테마</strong>
                  <small className="settings-assistive">화면 모드 설정</small>
                </span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "presets"}
                className={activeTab === "presets" ? "is-active" : ""}
                onClick={() => setActiveTab("presets")}
              >
                <LayoutTemplate size={16} />
                <span>
                  <strong>시작 프리셋</strong>
                  <small className="settings-assistive">새 페이지 구성</small>
                </span>
                <em>{draftStarterPresets.length}</em>
              </button>
              {isAdmin && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "registration"}
                  className={activeTab === "registration" ? "is-active" : ""}
                  onClick={() => setActiveTab("registration")}
                >
                  <ShieldCheck size={16} />
                  <span>
                    <strong>회원가입 관리</strong>
                    <small className="settings-assistive">
                      신규 사용자 승인
                    </small>
                  </span>
                  {pendingRequests.length > 0 && (
                    <em>{pendingRequests.length}</em>
                  )}
                </button>
              )}
            </nav>

            <main className="workspace-settings-content">
              {activeTab === "account" && (
                <AccountSettings
                  user={user}
                  draftName={draftName}
                  avatarColor={avatarColor}
                  avatarIcon={avatarIcon}
                  nameInputRef={nameInputRef}
                  currentPassword={currentPassword}
                  nextPassword={nextPassword}
                  passwordConfirmation={passwordConfirmation}
                  passwordFeedback={passwordFeedback}
                  passwordSaving={passwordSaving}
                  onNameChange={setDraftName}
                  onAvatarColorChange={setAvatarColor}
                  onAvatarIconChange={setAvatarIcon}
                  onCurrentPasswordChange={setCurrentPassword}
                  onNextPasswordChange={setNextPassword}
                  onPasswordConfirmationChange={setPasswordConfirmation}
                  onSavePassword={savePassword}
                  onSaveProfile={saveProfile}
                />
              )}
              {activeTab === "theme" && (
                <ThemeSettings theme={theme} onThemeChange={onThemeChange} />
              )}
              {activeTab === "presets" && (
                <StarterPresetSettings
                  theme={theme}
                  presets={draftStarterPresets}
                  selectedPresetId={selectedStarterPresetId}
                  onSelect={setSelectedStarterPresetId}
                  onChange={(presetId, patch) => {
                    setStarterPresetsSaved(false);
                    setDraftStarterPresets((current) =>
                      current.map((preset) =>
                        preset.id === presetId
                          ? { ...preset, ...patch }
                          : preset,
                      ),
                    );
                  }}
                  onAdd={() => {
                    const preset = createStarterPreset(
                      draftStarterPresets.length + 1,
                    );
                    setDraftStarterPresets((current) => [...current, preset]);
                    setSelectedStarterPresetId(preset.id);
                    setStarterPresetsSaved(false);
                  }}
                  onDelete={(presetId) => {
                    const remainingPresets = draftStarterPresets.filter(
                      (preset) => preset.id !== presetId,
                    );
                    setDraftStarterPresets(remainingPresets);
                    if (selectedStarterPresetId === presetId) {
                      setSelectedStarterPresetId(
                        remainingPresets[0]?.id ?? null,
                      );
                    }
                    setStarterPresetsSaved(false);
                  }}
                />
              )}
              {activeTab === "registration" && isAdmin && (
                <RegistrationSettings
                  pendingRequests={pendingRequests}
                  decidedRequests={decidedRequests}
                  onDecision={decideRegistration}
                />
              )}
            </main>
          </div>

          <footer className="dialog-actions">
            {activeTab === "account" && (
              <Button
                className="workspace-settings-footer-logout dialog-action"
                leadingIcon={<LogOut size={14} />}
                onClick={() => setLogoutConfirmationOpen(true)}
              >
                로그아웃
              </Button>
            )}
            <Button className="dialog-action" onClick={closeWithAnimation}>
              {activeTab === "account" ? "취소" : "닫기"}
            </Button>
            {activeTab === "account" && (
              <Button
                variant="primary"
                className="dialog-action"
                onClick={saveProfile}
                disabled={!draftName.trim()}
              >
                프로필 저장
              </Button>
            )}
            {activeTab === "presets" && presetSaveError && (
              <span role="alert">{presetSaveError}</span>
            )}
            {activeTab === "presets" && (
              <Button
                variant="primary"
                className="dialog-action"
                onClick={saveStarterPresets}
              >
                {starterPresetsSaved ? "저장됨" : "프리셋 저장"}
              </Button>
            )}
          </footer>
        </section>
      </DialogFocus>
      {logoutConfirmationOpen && (
        <ConfirmDialog
          ariaLabel="로그아웃"
          title="로그아웃할까요?"
          description="로그아웃하면 게스트 모드로 전환돼요. 계정에 저장한 메모는 다시 로그인하면 볼 수 있어요."
          variant="primary"
          confirmLabel="로그아웃"
          onCancel={() => setLogoutConfirmationOpen(false)}
          onConfirm={() => {
            setLogoutConfirmationOpen(false);
            onLogout();
          }}
        />
      )}
    </div>,
    document.body,
  );
}
