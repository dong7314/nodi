import { LayoutGrid, List, SearchX, UsersRound } from "lucide-react";
import { memo, useCallback, useMemo, useRef, useState } from "react";
import { Button, IconButton } from "../../components/ui/button";
import { SearchInput } from "../../components/ui/input";
import { Select } from "../../components/ui/select";
import type { StoredPages } from "../../page-store";
import type { NodiUser, StoredPageShares } from "../../sharing-store";
import { useDebouncedSearch } from "../search/useDebouncedSearch";
import { SharedMemberFilter } from "./SharedMemberFilter";
import { SharedPageList } from "./SharedPageList";
import {
  contacts,
  matchingContact,
  sharedPageEntries,
  sharedPageTree,
  sortSharedPages,
  type SharedPageFilter,
  type SharedPageSort,
} from "./shared-pages-model";

type SharedPagesViewProps = {
  showCovers: boolean;
  pages: StoredPages;
  pageShares: StoredPageShares;
  registeredUsers: NodiUser[];
  currentUser: NodiUser;
  commentCounts: Record<string, number>;
  onOpenPage: (pageId: string) => void;
  onManageShare: (pageId: string) => void;
};

const filters = [
  { id: "all", label: "전체" },
  { id: "received", label: "공유받음" },
  { id: "owned", label: "내가 공유" },
] as const;

const ResultsList = memo(SharedPageList);

export function SharedPagesView({
  pages,
  pageShares,
  registeredUsers,
  currentUser,
  ...actions
}: SharedPagesViewProps) {
  const [filter, setFilter] = useState<SharedPageFilter>("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SharedPageSort>("updated");
  const [memberId, setMemberId] = useState<string>();
  const [cards, setCards] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const searchRef = useRef<HTMLInputElement>(null);
  const allFilterRef = useRef<HTMLButtonElement>(null);
  const toggleExpanded = useCallback((id: string) => {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const users = useMemo(
    () => new Map(registeredUsers.map((user) => [user.id, user])),
    [registeredUsers],
  );
  const entries = useMemo(
    () => sharedPageEntries(pages, pageShares, currentUser.id),
    [pages, pageShares, currentUser.id],
  );
  const members = useMemo(() => {
    const ids = new Set(entries.flatMap(contacts));
    return Array.from(users.values())
      .filter((user) => user.id !== currentUser.id && ids.has(user.id))
      .sort((a, b) => a.name.localeCompare(b.name, "ko"));
  }, [entries, users, currentUser.id]);
  const member = members.find((user) => user.id === memberId);
  const { search: settledQuery, pending } = useDebouncedSearch(query);
  const search = settledQuery.trim().toLocaleLowerCase();
  const searchActive = Boolean(search);
  const results = useMemo(() => {
    const matches = entries.filter((entry) => {
      if (member && !contacts(entry).includes(member.id)) return false;
      return (
        !search ||
        (entry.page.title || "제목 없음")
          .toLocaleLowerCase()
          .includes(search) ||
        matchingContact(entry, search, users)
      );
    });
    return sortSharedPages(matches, sort);
  }, [entries, member, search, sort, users]);
  // Cards and search show every matching page, including nested notes.
  const flat = cards || searchActive;
  const { counts, sections } = useMemo(() => {
    const received = results.filter((entry) => !entry.owned);
    const owned = results.filter((entry) => entry.owned);
    const groups = [
      { id: "received", label: "나에게 공유된 페이지", entries: received },
      { id: "owned", label: "내가 공유한 페이지", entries: owned },
    ] as const;
    return {
      counts: {
        all: results.length,
        received: received.length,
        owned: owned.length,
      },
      sections: groups
        .filter(
          ({ id, entries }) =>
            entries.length && (filter === "all" || filter === id),
        )
        .map(({ id, label, entries }) => ({
          id,
          label,
          count: entries.length,
          nodes: flat
            ? entries.map((entry) => ({
                entry,
                children: [],
                descendantCount: 0,
              }))
            : sharedPageTree(entries),
        })),
    };
  }, [results, flat, filter]);

  return (
    <section
      className="shared-pages-view sharing-workspace"
      data-layout={cards ? "cards" : "list"}
      aria-labelledby="shared-pages-title"
    >
      <header className="sharing-toolbar">
        <div className="sharing-workspace-heading">
          <h1 id="shared-pages-title">공유 페이지</h1>
          <span
            className={
              searchActive ? "sharing-results" : "sharing-visually-hidden"
            }
            role="status"
            aria-atomic="true"
          >
            {searchActive
              ? `검색 결과 ${counts[filter]}개`
              : `${counts[filter]}개 페이지`}
          </span>
        </div>
        <SearchInput
          inputRef={searchRef}
          value={query}
          onValueChange={setQuery}
          label="공유 페이지 검색"
          placeholder="페이지·멤버 검색"
        />
        <div
          className="sharing-filters"
          role="group"
          aria-label="공유 페이지 필터"
        >
          {filters.map(({ id, label }) => (
            <Button
              key={id}
              ref={id === "all" ? allFilterRef : undefined}
              size="small"
              variant="ghost"
              aria-label={`${label} ${counts[id]}`}
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
            >
              {label}
              <span>{counts[id]}</span>
            </Button>
          ))}
        </div>
        <div className="sharing-tools">
          {members.length > 0 && (
            <SharedMemberFilter
              members={members}
              selected={member}
              onChange={setMemberId}
            />
          )}
          <Select
            ariaLabel="공유 페이지 정렬"
            align="end"
            value={sort}
            onValueChange={(value) => setSort(value as SharedPageSort)}
            options={[
              { value: "updated", label: "최근 수정순" },
              { value: "title", label: "이름순" },
            ]}
          />
          <IconButton
            className="sharing-layout"
            label={cards ? "목록으로 보기" : "카드로 보기"}
            onClick={() => setCards(!cards)}
          >
            {cards ? <List size={17} /> : <LayoutGrid size={16} />}
          </IconButton>
        </div>
      </header>
      {counts[filter] > 0 ? (
        <div className="sharing-sections" aria-busy={pending}>
          {sections.map((section) => (
            <ResultsList
              key={section.id}
              {...section}
              users={users}
              pages={pages}
              memberId={member?.id}
              search={search}
              cards={cards}
              expanded={expanded}
              toggleExpanded={toggleExpanded}
              {...actions}
            />
          ))}
        </div>
      ) : (
        <div className="sharing-empty">
          {searchActive ? (
            <SearchX size={28} aria-hidden />
          ) : (
            <UsersRound size={28} aria-hidden />
          )}
          <h2>
            {searchActive
              ? "검색 결과가 없어요"
              : member
                ? "이 멤버와 공유한 페이지가 없어요"
                : filter === "received"
                  ? "아직 공유받은 페이지가 없어요"
                  : filter === "owned"
                    ? "아직 공유한 페이지가 없어요"
                    : "아직 공유 페이지가 없어요"}
          </h2>
          {(searchActive ||
            member ||
            (filter !== "all" && entries.length > 0)) && (
            <Button
              size="small"
              onClick={() => {
                if (searchActive) {
                  setQuery("");
                  searchRef.current?.focus();
                } else {
                  setMemberId(undefined);
                  setFilter("all");
                  allFilterRef.current?.focus();
                }
              }}
            >
              {searchActive ? "검색 초기화" : "전체 보기"}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
