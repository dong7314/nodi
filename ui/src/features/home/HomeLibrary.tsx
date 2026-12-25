import { useState } from "react";
import { ChevronRight, Search } from "lucide-react";
import { PageGlyph } from "../../components/ui/page-glyph";
import type { StoredPage, StoredPages } from "../../page-store";
import type { StoredPageShares } from "../../sharing-store";
import { RelativeUpdatedAt } from "../documents/RelativeUpdatedAt";
import {
  sharedPageEntries,
  sortSharedPages,
} from "../sharing/shared-pages-model";
import type { InboxNotification } from "../workspace/inbox-model";
import type { HomeTask } from "./home-tasks";
import { HomeMore } from "./HomeMore";
import { HomeSectionBody } from "./HomeSectionBody";
import { HomeActivity } from "./HomeActivity";

const filters = [
  ["recent", "최근 노트", "아직 작성한 노트가 없어요."],
  ["starred", "즐겨찾기", "즐겨찾기한 노트가 없어요."],
  ["received", "공유받음", "공유받은 노트가 없어요."],
] as const;
const limit = 5;

type HomeLibraryProps = {
  home: StoredPage;
  onOpenTask: (task: HomeTask) => void;
  recent: StoredPage[];
  favorites: StoredPage[];
  pages: StoredPages;
  shares: StoredPageShares;
  userId: string;
  notifications: InboxNotification[];
  onOpenNotification: (notification: InboxNotification) => void;
  onOpen: (id: string) => void;
  onShared: () => void;
  onSearch: () => void;
};

export function HomeLibrary({
  home,
  onOpenTask,
  recent,
  favorites,
  pages,
  shares,
  userId,
  notifications,
  onOpenNotification,
  onOpen,
  onShared,
  onSearch,
}: HomeLibraryProps) {
  const [filter, setFilter] = useState<(typeof filters)[number][0]>("recent");
  const [visible, setVisible] = useState(limit);
  const notes =
    filter === "recent"
      ? recent
      : filter === "starred"
        ? favorites
        : sortSharedPages(
            sharedPageEntries(pages, shares, userId).filter(
              (entry) => !entry.owned,
            ),
            "updated",
          ).map((entry) => entry.page);
  return (
    <aside className="home-library" aria-label="홈 바로가기">
      <section className="home-notes" aria-label="홈 노트 목록">
        <div className="home-section-head">
          <div className="home-filters" role="group" aria-label="노트 분류">
            {filters.map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={filter === id}
                onClick={() => {
                  if (filter !== id) {
                    setFilter(id);
                    setVisible(limit);
                  }
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="desk-icon"
            aria-label="워크스페이스 검색 열기"
            data-nodi-tooltip="노트 검색"
            onClick={onSearch}
          >
            <Search size={16} />
          </button>
        </div>
        <HomeSectionBody key={filter}>
          <div className="home-note-list">
            {notes.slice(0, visible).map((note) => {
              const title = note.title.trim() || "제목 없음";
              return (
                <button
                  key={note.id}
                  type="button"
                  className="home-note-link"
                  aria-label={`${title} 노트 열기`}
                  data-tooltip-overflow
                  onClick={() => onOpen(note.id)}
                >
                  <PageGlyph icon={note.settings.icon} size={19} />
                  <span data-tooltip-label>{title}</span>
                  <RelativeUpdatedAt value={note.updatedAt} />
                </button>
              );
            })}
            {!notes.length && (
              <p className="home-empty">
                {filters.find((item) => item[0] === filter)?.[2]}
              </p>
            )}
          </div>
          {filter === "received" ? (
            <button className="home-more" type="button" onClick={onShared}>
              공유 목록 열기
              <ChevronRight size={14} />
            </button>
          ) : (
            <HomeMore
              count={notes.length}
              step={limit}
              visible={visible}
              onChange={setVisible}
            />
          )}
        </HomeSectionBody>
      </section>
      <HomeActivity
        home={home}
        recent={recent}
        onOpenTask={onOpenTask}
        notifications={notifications}
        onOpen={onOpenNotification}
      />
    </aside>
  );
}
