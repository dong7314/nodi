import { CornerDownRight, Folder } from "lucide-react";
import { useId, useMemo } from "react";
import { PageGlyph } from "../../components/ui/page-glyph";
import type { StoredPage } from "../../page-store";
import { noteExcerpt } from "../documents/note-excerpt";
import { formatHomePageUpdatedAt } from "./home-model";
import { PageThumbnail } from "./PageThumbnail";

type NotebookCardProps = {
  page: StoredPage;
  parentTitle?: string;
  folderTitle?: string;
  showCovers: boolean;
  active: boolean;
  onOpen: (pageId: string) => void;
};

export function NotebookCard({
  page,
  parentTitle,
  folderTitle,
  showCovers,
  active,
  onOpen,
}: NotebookCardProps) {
  const detailsId = useId();
  const title = page.title || "제목 없음";
  const excerpt = useMemo(() => noteExcerpt(page), [page]);
  const location = parentTitle || folderTitle;
  const LocationIcon = parentTitle ? CornerDownRight : Folder;
  return (
    <button
      type="button"
      className="nav-item notebook-card"
      data-note-id={page.id}
      aria-current={active ? "page" : undefined}
      aria-label={title}
      aria-describedby={detailsId}
      data-tooltip-overflow
      onClick={() => onOpen(page.id)}
    >
      {showCovers && page.settings.cover !== "none" && (
        <PageThumbnail page={page} showCovers={showCovers} />
      )}
      <span className="notebook-card-body">
        <span className="notebook-card-heading">
          <PageGlyph icon={page.settings.icon} />
          <span className="note-name" data-tooltip-label>
            {title}
          </span>
        </span>
        {excerpt && <span className="note-summary">{excerpt}</span>}
        <span className="notebook-card-meta" id={detailsId}>
          {location && (
            <span className="notebook-card-location">
              <LocationIcon size={13} aria-hidden />
              <span>{location}</span>
            </span>
          )}
          <time dateTime={page.updatedAt}>
            {formatHomePageUpdatedAt(page.updatedAt)}
          </time>
        </span>
      </span>
    </button>
  );
}
