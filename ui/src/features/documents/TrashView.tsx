import { PageGlyph } from "../../components/ui/page-glyph";
import { Folder, RotateCcw, Search, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { SearchInput } from "../../components/ui/input";
import type { StoredFolders, StoredPage, StoredPages } from "../../page-store";
import { useDebouncedSearch } from "../search/useDebouncedSearch";

type TrashViewProps = {
  pages: StoredPages;
  folders: StoredFolders;
  busyPageId: string | null;
  onRestore: (pageId: string) => void;
  onDeletePermanently: (pageId: string) => void;
  onEmptyTrash: () => void;
};

function deletedAtLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "삭제 시각을 알 수 없음";
  return new Intl.DateTimeFormat("ko-KR", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function pageLocation(
  page: StoredPage,
  pages: StoredPages,
  folders: StoredFolders,
) {
  const segments: string[] = [];
  const visitedFolders = new Set<string>();
  let folderId = page.folderId;
  while (folderId && folders[folderId] && !visitedFolders.has(folderId)) {
    visitedFolders.add(folderId);
    segments.unshift(folders[folderId].title || "제목 없는 폴더");
    folderId = folders[folderId].parentId;
  }

  const parent = page.parentId ? pages[page.parentId] : undefined;
  if (parent) segments.push(parent.title || "제목 없는 페이지");
  return segments.length > 0 ? segments.join(" / ") : "페이지 최상위";
}

export function TrashView({
  pages,
  folders,
  busyPageId,
  onRestore,
  onDeletePermanently,
  onEmptyTrash,
}: TrashViewProps) {
  const [query, setQuery] = useState("");
  const archivedPages = useMemo(
    () =>
      Object.values(pages)
        .filter(
          (page) => page.archived && (page.permission ?? "owner") === "owner",
        )
        .sort((first, second) =>
          second.updatedAt.localeCompare(first.updatedAt),
        ),
    [pages],
  );
  const { search, pending } = useDebouncedSearch(query);
  const normalizedQuery = search.trim().toLocaleLowerCase("ko-KR");
  const visiblePages = useMemo(() => {
    if (!normalizedQuery) return archivedPages;
    return archivedPages.filter((page) => {
      const location = pageLocation(page, pages, folders);
      return `${page.title} ${location}`
        .toLocaleLowerCase("ko-KR")
        .includes(normalizedQuery);
    });
  }, [archivedPages, normalizedQuery, pages, folders]);

  return (
    <section className="trash-view" aria-labelledby="trash-view-title">
      <header className="trash-heading">
        <h1 id="trash-view-title">휴지통</h1>
        <span role="status" aria-label="휴지통 요약">
          {normalizedQuery ? `${visiblePages.length} / ` : null}
          {archivedPages.length}
        </span>
      </header>

      <div className="trash-toolbar">
        <SearchInput
          value={query}
          onValueChange={setQuery}
          label="휴지통에서 검색"
          placeholder="휴지통에서 검색"
          clearLabel="검색어 지우기"
        />
        <button
          className="trash-empty-button"
          type="button"
          disabled={archivedPages.length === 0 || busyPageId !== null}
          onClick={onEmptyTrash}
        >
          <Trash2 size={14} /> 휴지통 비우기
        </button>
      </div>

      {visiblePages.length > 0 ? (
        <div
          className="trash-list"
          role="list"
          aria-label="삭제된 페이지"
          inert={pending}
          aria-busy={pending}
        >
          <div className="trash-list-labels" aria-hidden="true">
            <span>페이지</span>
            <span>삭제한 날짜</span>
          </div>
          {visiblePages.map((page) => {
            const busy = busyPageId === page.id || busyPageId === "all";
            const location = pageLocation(page, pages, folders);
            return (
              <article
                className="trash-row"
                role="listitem"
                aria-busy={busy}
                key={page.id}
              >
                <span className="trash-page-icon" aria-hidden="true">
                  <PageGlyph icon={page.settings.icon} />
                </span>
                <div className="trash-page-copy">
                  <strong title={page.title}>
                    {page.title || "제목 없음"}
                  </strong>
                  <span title={location}>
                    <Folder size={13} aria-hidden="true" />
                    <span>{location}</span>
                  </span>
                </div>
                <time dateTime={page.updatedAt}>
                  {deletedAtLabel(page.updatedAt)}
                </time>
                <div className="trash-row-actions">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onRestore(page.id)}
                  >
                    <RotateCcw size={14} /> 복원
                  </button>
                  <button
                    className="is-danger"
                    type="button"
                    disabled={busy}
                    onClick={() => onDeletePermanently(page.id)}
                  >
                    <Trash2 size={14} /> 영구 삭제
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="trash-empty-state">
          <span>
            {normalizedQuery ? <Search size={24} /> : <Trash2 size={24} />}
          </span>
          <strong>
            {archivedPages.length === 0
              ? "휴지통이 비어 있어요."
              : "검색 결과가 없어요."}
          </strong>
          {normalizedQuery && (
            <p>페이지 제목이나 이전 위치로 다시 검색해 보세요.</p>
          )}
          {normalizedQuery && (
            <button type="button" onClick={() => setQuery("")}>
              검색 초기화
            </button>
          )}
        </div>
      )}
    </section>
  );
}
