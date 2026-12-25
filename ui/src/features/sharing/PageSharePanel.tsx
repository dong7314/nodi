import { CircleQuestionMark } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { IconButton } from "../../components/ui/button";
import { DialogCloseButton } from "../../components/ui/dialog-close-button";
import { DialogFocus } from "../../components/ui/dialog-focus";
import { PageGlyph } from "../../components/ui/page-glyph";
import { isComposingKey } from "../../ime";
import type {
  NodiUser,
  PageShareMember,
  SharePermission,
} from "../../sharing-store";
import { ShareLinkFooter } from "./ShareLinkFooter";
import { ShareMemberInvite } from "./ShareMemberInvite";
import { ShareMemberList } from "./ShareMemberList";
import type { SearchUsers } from "./useInviteSearch";
import {
  invitePermissionHint,
  type ShareMutationResult,
} from "./share-controls";

type PageSharePanelProps = {
  owner: NodiUser;
  pageIcon: string;
  pageTitle: string;
  pageLink: string;
  isPublic: boolean;
  members: PageShareMember[];
  registeredUsers: NodiUser[];
  onSearchUsers: SearchUsers;
  onPublicChange: (isPublic: boolean) => void;
  onShare: (userId: string, permission: SharePermission) => ShareMutationResult;
  onPermissionChange: (
    userId: string,
    permission: SharePermission,
  ) => ShareMutationResult;
  onRemoveMember: (userId: string) => ShareMutationResult;
  onOpenInheritedPage: (pageId: string) => void;
  onCopy: () => Promise<boolean>;
  onClose: () => void;
};

export function PageSharePanel({
  owner,
  pageIcon,
  pageTitle,
  pageLink,
  isPublic,
  members,
  registeredUsers,
  onSearchUsers,
  onPublicChange,
  onShare,
  onPermissionChange,
  onRemoveMember,
  onOpenInheritedPage,
  onCopy,
  onClose,
}: PageSharePanelProps) {
  const panelRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingRef = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [invitee, setInvitee] = useState<NodiUser | null>(null);
  const accessHint = isPublic
    ? "링크가 있는 누구나 볼 수 있어요."
    : members.length
      ? "초대한 멤버만 볼 수 있어요."
      : "지금은 나만 볼 수 있어요.";
  const shareHint = invitee
    ? invitePermissionHint
    : `${accessHint}\n${invitePermissionHint}`;
  const [openPermissionSelect, setOpenPermissionSelect] = useState<
    string | null
  >(null);
  const setPermissionOpen = (id: string, open: boolean) =>
    setOpenPermissionSelect((current) =>
      open ? id : current === id ? null : current,
    );

  useEffect(() => {
    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (
        !target ||
        panelRef.current?.contains(target) ||
        target.closest(
          ".share-trigger, .share-permission-menu, .notice-area .toast",
        )
      )
        return;
      if (openPermissionSelect) {
        setOpenPermissionSelect(null);
        return;
      }
      onClose();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        isComposingKey(event)
      )
        return;
      if (openPermissionSelect) {
        setOpenPermissionSelect(null);
        return;
      }
      onClose();
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer, true);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer, true);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [onClose, openPermissionSelect]);

  const updateMember = async (action: () => ShareMutationResult) => {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    setError("");
    try {
      if ((await action()) !== true)
        setError("권한을 변경하지 못했어요. 다시 시도해 주세요.");
    } catch {
      setError("권한을 변경하지 못했어요. 다시 시도해 주세요.");
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  };

  return (
    <DialogFocus initialFocusRef={inputRef}>
      <aside
        ref={panelRef}
        id="page-share-panel"
        className="page-share-panel sharing-panel"
        role="dialog"
        aria-label="페이지 공유"
        aria-describedby="sharing-panel-page"
      >
        <header>
          <div>
            <PageGlyph icon={pageIcon} size={19} />
            <strong id="sharing-panel-page" title={pageTitle}>
              {pageTitle || "제목 없음"}
            </strong>
            <span className="sharing-panel-label">
              {invitee ? "멤버 초대" : "공유"}
            </span>
            <IconButton
              label="공유 안내"
              className="dialog-icon sharing-help"
              tabIndex={0}
              title={undefined}
              aria-description={shareHint}
              data-nodi-tooltip={shareHint}
              data-nodi-tooltip-toggle
            >
              <CircleQuestionMark size={13} aria-hidden />
            </IconButton>
          </div>
          <DialogCloseButton label="공유 닫기" tabIndex={0} onClick={onClose} />
        </header>
        <div className="page-share-body">
          <ShareMemberInvite
            selectedUser={invitee}
            onSelectUser={(user) => {
              setInvitee(user);
              if (user) setError("");
            }}
            ownerId={owner.id}
            inputRef={inputRef}
            members={members}
            registeredUsers={registeredUsers}
            onSearchUsers={onSearchUsers}
            onShare={onShare}
            permissionOpen={openPermissionSelect === "invite"}
            onPermissionOpenChange={(open) => setPermissionOpen("invite", open)}
          />
          {!invitee && (
            <>
              <ShareMemberList
                owner={owner}
                members={members}
                registeredUsers={registeredUsers}
                pending={pending}
                openPermissionSelect={openPermissionSelect}
                onPermissionOpenChange={setPermissionOpen}
                onPermissionChange={(id, value) =>
                  void updateMember(() => onPermissionChange(id, value))
                }
                onRemoveMember={(id) =>
                  void updateMember(() => onRemoveMember(id))
                }
                onOpenInheritedPage={onOpenInheritedPage}
              />
              {error && (
                <p className="sharing-error" role="alert">
                  {error}
                </p>
              )}
            </>
          )}
        </div>
        {!invitee && (
          <ShareLinkFooter
            pageLink={pageLink}
            isPublic={isPublic}
            accessHint={accessHint}
            onPublicChange={onPublicChange}
            onCopy={onCopy}
          />
        )}
      </aside>
    </DialogFocus>
  );
}
