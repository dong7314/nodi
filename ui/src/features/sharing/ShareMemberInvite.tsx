import { CornerDownLeft } from "lucide-react";
import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { Button } from "../../components/ui/button";
import { SearchInput } from "../../components/ui/input";
import { useInviteSearch, type SearchUsers } from "./useInviteSearch";
import { SharePermissionMenu } from "./SharePermissionMenu";
import { isComposingKey } from "../../ime";
import { NodiUserAvatar } from "../../NodiUserAvatar";
import type {
  NodiUser,
  PageShareMember,
  SharePermission,
} from "../../sharing-store";
import {
  invitePermissionHint,
  type ShareMutationResult,
} from "./share-controls";

type ShareMemberInviteProps = {
  selectedUser: NodiUser | null;
  onSelectUser: (user: NodiUser | null) => void;
  ownerId: string;
  inputRef: RefObject<HTMLInputElement | null>;
  members: PageShareMember[];
  registeredUsers: NodiUser[];
  onSearchUsers: SearchUsers;
  onShare: (userId: string, permission: SharePermission) => ShareMutationResult;
  permissionOpen: boolean;
  onPermissionOpenChange: (open: boolean) => void;
};

export function ShareMemberInvite({
  selectedUser,
  onSelectUser,
  ownerId,
  inputRef,
  members,
  registeredUsers,
  onSearchUsers,
  onShare,
  permissionOpen,
  onPermissionOpenChange,
}: ShareMemberInviteProps) {
  const resultsId = useId();
  const searchRef = useRef<HTMLDivElement>(null);
  const currentResultRef = useRef<HTMLButtonElement>(null);
  const inviteButtonRef = useRef<HTMLButtonElement>(null);
  const pendingRef = useRef(false);
  const hadSelectionRef = useRef(false);
  const [query, setQuery] = useState("");
  const [resultsOpen, setResultsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [permission, setPermission] = useState<SharePermission>("edit");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const hasQuery = Boolean(query.trim());
  const searchOpen = resultsOpen && !selectedUser && hasQuery;
  const { matches, status, refreshing } = useInviteSearch(
    searchOpen ? query : "",
    ownerId,
    members,
    registeredUsers,
    onSearchUsers,
  );
  const showResults = Boolean(status);
  const searching = refreshing || status === "searching";
  const activeUser = searching ? undefined : matches[activeIndex];

  useEffect(() => {
    if (activeUser)
      currentResultRef.current?.scrollIntoView({ block: "nearest" });
  }, [activeUser?.id]);

  useEffect(() => {
    if (selectedUser) inviteButtonRef.current?.focus();
    else if (hadSelectionRef.current) {
      setError("");
      inputRef.current?.focus();
    }
    hadSelectionRef.current = Boolean(selectedUser);
  }, [selectedUser, inputRef]);

  useEffect(() => {
    const dismiss = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !searchRef.current?.contains(event.target)
      )
        setResultsOpen(false);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);

  const selectUser = (user: NodiUser) => {
    onSelectUser(user);
    setQuery("");
    setResultsOpen(false);
    setError("");
  };
  const invite = async () => {
    if (!selectedUser || pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    setError("");
    try {
      const result = await onShare(selectedUser.id, permission);
      if (result !== true) {
        setError("초대하지 못했어요. 다시 시도해 주세요.");
        return;
      }
      onSelectUser(null);
      setQuery("");
    } catch {
      setError("초대하지 못했어요. 다시 시도해 주세요.");
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  };

  return (
    <div
      className="sharing-invite"
      onKeyDown={(event) => {
        if (
          !selectedUser ||
          event.defaultPrevented ||
          permissionOpen ||
          event.key !== "Escape" ||
          isComposingKey(event.nativeEvent)
        )
          return;
        event.preventDefault();
        event.stopPropagation();
        if (!pending) onSelectUser(null);
      }}
    >
      {selectedUser ? (
        <div className="sharing-invite-selection">
          <NodiUserAvatar user={selectedUser} />
          <span>
            <strong>{selectedUser.name}</strong>
            <small>{selectedUser.email}</small>
          </span>
          <SharePermissionMenu
            label="초대 권한"
            permission={permission}
            disabled={pending}
            onChange={setPermission}
            open={permissionOpen}
            onOpenChange={onPermissionOpenChange}
          />
        </div>
      ) : (
        <div className="sharing-invite-directory" ref={searchRef}>
          <SearchInput
            inputRef={inputRef}
            clearLabel="검색어 지우기"
            role="combobox"
            aria-autocomplete="list"
            label="Nodi 회원 검색"
            aria-expanded={showResults}
            aria-controls={showResults ? resultsId : undefined}
            aria-activedescendant={
              activeUser ? `${resultsId}-${activeUser.id}` : undefined
            }
            value={query}
            placeholder="이름 또는 이메일로 초대"
            onValueChange={(value) => {
              setQuery(value);
              setResultsOpen(true);
              setActiveIndex(0);
            }}
            onFocus={() => setResultsOpen(true)}
            onClick={() => setResultsOpen(true)}
            onKeyDown={(event) => {
              if (isComposingKey(event.nativeEvent)) return;
              if (event.key === "Escape" && searchOpen) {
                event.preventDefault();
                event.stopPropagation();
                setResultsOpen(false);
              } else if (event.key === "Tab") {
                setResultsOpen(false);
              } else if (
                (event.key === "ArrowDown" || event.key === "ArrowUp") &&
                hasQuery
              ) {
                event.preventDefault();
                setResultsOpen(true);
                if (searching || !matches.length) return;
                setActiveIndex(
                  (index) =>
                    (index +
                      (event.key === "ArrowDown" ? 1 : -1) +
                      matches.length) %
                    matches.length,
                );
              } else if (event.key === "Enter" && searchOpen) {
                event.preventDefault();
                if (activeUser) selectUser(activeUser);
              }
            }}
          />
          {showResults && (
            <div
              className="sharing-invite-results"
              id={resultsId}
              role="listbox"
              aria-label="검색된 Nodi 회원"
              aria-busy={searching}
            >
              {matches.map((user, index) => (
                <button
                  ref={activeIndex === index ? currentResultRef : undefined}
                  tabIndex={-1}
                  type="button"
                  role="option"
                  disabled={searching}
                  aria-selected={activeUser?.id === user.id}
                  data-highlighted={activeIndex === index || undefined}
                  id={`${resultsId}-${user.id}`}
                  key={user.id}
                  onMouseEnter={() => !searching && setActiveIndex(index)}
                  onClick={() => selectUser(user)}
                >
                  <NodiUserAvatar user={user} />
                  <span>
                    <strong>{user.name}</strong>
                    <small>{user.email}</small>
                  </span>
                  <CornerDownLeft size={15} aria-hidden="true" />
                </button>
              ))}
              {!matches.length && (
                <p role="status">
                  {status === "searching"
                    ? "회원 검색 중…"
                    : status === "error"
                      ? "회원을 검색하지 못했어요. 잠시 후 다시 시도해 주세요."
                      : "초대할 수 있는 회원이 없어요."}
                </p>
              )}
            </div>
          )}
        </div>
      )}
      {selectedUser && (
        <div className="dialog-actions">
          <Button
            className="dialog-action"
            disabled={pending}
            onClick={() => onSelectUser(null)}
          >
            취소
          </Button>
          <Button
            ref={inviteButtonRef}
            className="dialog-action"
            variant="primary"
            disabled={pending}
            aria-description={invitePermissionHint}
            onClick={() => void invite()}
          >
            {pending ? "초대 중…" : "초대하기"}
          </Button>
        </div>
      )}
      {error && (
        <p className="sharing-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
