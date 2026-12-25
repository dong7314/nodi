import { ChevronRight, MessageCircle } from "lucide-react";
import { useId, type CSSProperties } from "react";
import { NodiUserAvatar } from "../../NodiUserAvatar";
import { Button } from "../../components/ui/button";
import { PageGlyph } from "../../components/ui/page-glyph";
import type { StoredPages } from "../../page-store";
import type { NodiUser } from "../../sharing-store";
import { PageThumbnail } from "../workspace/PageThumbnail";
import {
  matchingContact,
  sharedPageDate,
  type SharedPageNode,
  type SharedPageFilter,
} from "./shared-pages-model";

type SharedPageActions = {
  users: Map<string, NodiUser>;
  pages: StoredPages;
  commentCounts: Record<string, number>;
  memberId?: string;
  search: string;
  cards: boolean;
  showCovers: boolean;
  expanded: ReadonlySet<string>;
  toggleExpanded: (pageId: string) => void;
  onOpenPage: (pageId: string) => void;
  onManageShare: (pageId: string) => void;
};

type SharedPageListProps = SharedPageActions & {
  id: Exclude<SharedPageFilter, "all">;
  label: string;
  count: number;
  nodes: SharedPageNode[];
};

export function SharedPageList({
  id,
  label,
  count,
  nodes,
  ...props
}: SharedPageListProps) {
  const owned = id === "owned";
  return (
    <section className="sharing-section" aria-labelledby={`sharing-${id}`}>
      <header className="sharing-list-head">
        <h2 id={`sharing-${id}`}>
          {label} <span className="sharing-visually-hidden">{count}</span>
        </h2>
        <span aria-hidden>{owned ? "공유 멤버" : "공유한 사람"}</span>
        <span aria-hidden>{owned ? "멤버 권한" : "내 권한"}</span>
        {!props.cards && (
          <span className="sharing-comment-column" aria-hidden>
            댓글
          </span>
        )}
        <span aria-hidden>최근 수정</span>
      </header>
      <ul>
        {nodes.map((node) => (
          <SharedPageItem
            key={node.entry.page.id}
            {...props}
            node={node}
            depth={0}
          />
        ))}
      </ul>
    </section>
  );
}

function SharedPageItem({
  node,
  depth,
  ...props
}: SharedPageActions & { node: SharedPageNode; depth: number }) {
  const childrenId = useId();
  const { page, share, owned, permission } = node.entry;
  const expanded = props.expanded.has(page.id);
  const title = page.title || "제목 없음";
  const parent = page.parentId ? props.pages[page.parentId] : undefined;
  const contactId = owned
    ? props.memberId ||
      matchingContact(node.entry, props.search, props.users) ||
      share.members[0].userId
    : share.ownerId;
  const contact = props.users.get(contactId);
  const name = contact?.name || (!owned && share.ownerName) || "Nodi 회원";
  const members =
    owned && props.memberId
      ? share.members.filter((member) => member.userId === props.memberId)
      : share.members;
  const editors = members.filter(
    (member) => member.permission === "edit",
  ).length;
  const viewers = members.length - editors;
  const mixed = owned && editors > 0 && viewers > 0;
  const canEdit = owned ? editors > 0 : permission === "edit";
  const commentCount = props.commentCounts[page.id] ?? 0;
  const commentLabel = `댓글 ${commentCount}개`;
  const comments = commentCount > 0 && (
    <span
      id={props.cards ? `${childrenId}-comments` : undefined}
      className="sharing-comments"
      role="img"
      aria-label={commentLabel}
      data-nodi-tooltip={props.cards ? undefined : commentLabel}
    >
      <MessageCircle size={13} aria-hidden />
      {commentCount}
    </span>
  );
  const showParent =
    (props.cards || props.search) && parent && !parent.archived;
  const descriptionIds = [`${childrenId}-details`];
  if (props.cards && comments) descriptionIds.push(`${childrenId}-comments`);
  if (showParent || props.cards) descriptionIds.push(`${childrenId}-context`);
  const updated = (
    <time
      className="sharing-updated"
      dateTime={page.updatedAt}
      data-nodi-tooltip={new Date(page.updatedAt).toLocaleString("ko-KR")}
    >
      {sharedPageDate(page.updatedAt)}
      {props.cards ? (
        " 수정"
      ) : (
        <span className="sharing-visually-hidden"> 수정</span>
      )}
    </time>
  );
  return (
    <li
      className="sharing-page-item"
      style={{ "--sharing-depth": Math.min(depth, 4) } as CSSProperties}
    >
      <div className="sharing-page-row" data-shared-page-id={page.id}>
        <button
          className="sharing-open"
          type="button"
          onClick={() => props.onOpenPage(page.id)}
          aria-label={`${title} 페이지 열기`}
          aria-describedby={descriptionIds.join(" ")}
          data-tooltip-overflow
        >
          {props.cards && (
            <PageThumbnail page={page} showCovers={props.showCovers} />
          )}
          <span className="sharing-document">
            <PageGlyph icon={page.settings.icon} size={20} />
            <span className="sharing-document-copy">
              <span className="sharing-document-heading">
                <strong data-tooltip-label>{title}</strong>
                {props.cards && comments}
              </span>
              {(showParent || props.cards) && (
                <small id={`${childrenId}-context`}>
                  {props.cards && updated}
                  {props.cards && showParent && " · "}
                  {showParent && `${parent.title || "제목 없음"} / 하위 페이지`}
                </small>
              )}
            </span>
          </span>
          <span id={`${childrenId}-details`} className="sharing-details">
            <span
              className="sharing-people"
              data-nodi-tooltip={
                owned
                  ? members
                      .map(
                        (member) =>
                          props.users.get(member.userId)?.name || "Nodi 회원",
                      )
                      .join(", ")
                  : `${name}님이 공유`
              }
            >
              {contact && <NodiUserAvatar user={contact} />}
              <span className="sharing-visually-hidden">
                {owned ? "공유 멤버 " : "공유한 사람 "}
              </span>
              <span className="sharing-person-name">{name}</span>
              {owned && members.length > 1 && (
                <span className="sharing-other-count">
                  외 {members.length - 1}명
                </span>
              )}
            </span>
            <span
              className="sharing-role"
              data-access={mixed ? "mixed" : canEdit ? "edit" : "view"}
            >
              <span className="sharing-visually-hidden">
                {owned ? "멤버 권한 " : "내 권한 "}
              </span>
              {mixed
                ? `편집 ${editors} · 보기 ${viewers}`
                : canEdit
                  ? "편집 가능"
                  : "보기 전용"}
            </span>
            {!props.cards && (
              <>
                {comments || (
                  <span className="sharing-no-comments" aria-hidden>
                    –
                  </span>
                )}
                {updated}
              </>
            )}
          </span>
        </button>
        {node.children.length > 0 && (
          <Button
            variant="ghost"
            size="small"
            className="sharing-expand"
            aria-label={`${title} 하위 페이지 ${expanded ? "접기" : "펼치기"}`}
            aria-expanded={expanded}
            aria-controls={childrenId}
            aria-description={`하위 페이지 ${node.descendantCount}개`}
            data-nodi-tooltip={`하위 페이지 ${node.descendantCount}개 ${expanded ? "접기" : "펼치기"}`}
            onClick={() => props.toggleExpanded(page.id)}
          >
            <span>
              <span className="sharing-child-label">하위 </span>
              {node.descendantCount}개
            </span>
            <ChevronRight size={14} aria-hidden />
          </Button>
        )}
        {owned && (
          <Button
            variant="ghost"
            size="small"
            className="sharing-manage"
            onClick={() => props.onManageShare(page.id)}
            aria-label={`${title} 공유 관리`}
          >
            관리
          </Button>
        )}
      </div>
      {node.children.length > 0 && (
        <div
          id={childrenId}
          className={`sharing-children ${expanded ? "is-expanded" : ""}`}
          inert={!expanded}
          aria-hidden={!expanded}
        >
          <div>
            <ul>
              {node.children.map((child) => (
                <SharedPageItem
                  {...props}
                  key={child.entry.page.id}
                  node={child}
                  depth={depth + 1}
                />
              ))}
            </ul>
          </div>
        </div>
      )}
    </li>
  );
}
