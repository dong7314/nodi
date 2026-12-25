import { ArrowUpRight } from "lucide-react";
import { useRef } from "react";
import { Button } from "../../components/ui/button";
import { NodiUserAvatar } from "../../NodiUserAvatar";
import type {
  NodiUser,
  PageShareMember,
  SharePermission,
} from "../../sharing-store";
import { SidebarScrollOverlay } from "../workspace/SidebarScrollOverlay";
import { SharePermissionMenu } from "./SharePermissionMenu";

type ShareMemberListProps = {
  owner: NodiUser;
  members: PageShareMember[];
  registeredUsers: NodiUser[];
  pending: boolean;
  openPermissionSelect: string | null;
  onPermissionOpenChange: (id: string, open: boolean) => void;
  onPermissionChange: (userId: string, permission: SharePermission) => void;
  onRemoveMember: (userId: string) => void;
  onOpenInheritedPage: (pageId: string) => void;
};

export function ShareMemberList({
  owner,
  members,
  registeredUsers,
  pending,
  openPermissionSelect,
  onPermissionOpenChange,
  onPermissionChange,
  onRemoveMember,
  onOpenInheritedPage,
}: ShareMemberListProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const users = new Map(registeredUsers.map((user) => [user.id, user]));
  return (
    <section
      className="sharing-access-members"
      aria-labelledby="sharing-access-title"
    >
      <h2 id="sharing-access-title">
        접근 권한 <span>{members.length + 1}명</span>
      </h2>
      <div className="shared-member-scroll-shell sidebar-scroll-shell">
        <div
          ref={listRef}
          className={`shared-member-list sidebar-native-scroll ${members.length >= 5 ? "is-scrollable" : ""}`}
        >
          <div className="shared-member-row">
            <NodiUserAvatar user={owner} />
            <span title={owner.email}>
              <strong>{owner.name} (나)</strong>
              <small>{owner.email}</small>
            </span>
            <span className="share-permission-label sharing-owner-role">
              소유자
            </span>
          </div>
          {members.map((member) => {
            const user = users.get(member.userId);
            const name = user?.name || "Nodi 회원";
            const inherited = Boolean(member.inheritedFromPageId);
            const canRemove = !inherited || Boolean(member.directPermission);
            const inheritedEdit = inherited && member.permission === "edit";
            const revokeLabel = inherited ? "직접 공유 해제" : "공유 해제";
            return (
              <div className="sharing-member" key={member.userId}>
                <div className="shared-member-row">
                  {user ? (
                    <NodiUserAvatar user={user} />
                  ) : (
                    <span className="sharing-avatar-fallback">N</span>
                  )}
                  <span title={user?.email}>
                    <strong>{name}</strong>
                    <small>
                      {user?.email || "회원 정보를 불러올 수 없어요"}
                    </small>
                  </span>
                  <SharePermissionMenu
                    label={`${name} 공유 권한`}
                    permission={member.permission}
                    disabled={pending || inheritedEdit}
                    onChange={(value) =>
                      onPermissionChange(member.userId, value)
                    }
                    open={openPermissionSelect === `member:${member.userId}`}
                    onOpenChange={(open) =>
                      onPermissionOpenChange(`member:${member.userId}`, open)
                    }
                  />
                  {canRemove && (
                    <Button
                      variant="ghost"
                      className="share-revoke"
                      disabled={pending}
                      aria-label={`${name} ${revokeLabel}`}
                      data-nodi-tooltip={
                        inherited ? "이 페이지의 직접 공유만 해제" : undefined
                      }
                      onClick={() => onRemoveMember(member.userId)}
                    >
                      해제
                    </Button>
                  )}
                </div>
                {member.inheritedFromPageId && (
                  <button
                    type="button"
                    className="sharing-inherited-source"
                    title={member.inheritedFromTitle || "상위 페이지"}
                    onClick={() =>
                      onOpenInheritedPage(member.inheritedFromPageId!)
                    }
                  >
                    <span>
                      “{member.inheritedFromTitle || "상위 페이지"}”에서 상속
                      {member.permission === "edit"
                        ? " · 상위 페이지에서 관리"
                        : ""}
                    </span>
                    <ArrowUpRight size={12} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <SidebarScrollOverlay targetRef={listRef} />
      </div>
    </section>
  );
}
