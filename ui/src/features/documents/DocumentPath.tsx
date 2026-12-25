import { ChevronLeft, ChevronRight, UsersRound } from "lucide-react";
import { PageGlyph } from "../../components/ui/page-glyph";
import type { StoredPage } from "../../page-store";

export function DocumentPath({
  ancestors,
  openPage,
  shared,
  openShared,
  onChangeIcon,
  icon,
}: {
  ancestors: StoredPage[];
  openPage: (id: string) => void;
  shared: boolean;
  openShared: () => void;
  onChangeIcon?: () => void;
  icon: string;
}) {
  if (!ancestors.length && !shared && !onChangeIcon) return null;
  return (
    <nav aria-label="페이지 경로" className="document-path">
      {shared && (
        <button
          type="button"
          aria-label="공유 목록으로 돌아가기"
          onClick={openShared}
        >
          <UsersRound size={15} />
          공유 페이지
        </button>
      )}
      {!shared &&
        ancestors.map((page, i) => (
          <button
            key={page.id}
            type="button"
            aria-label={`${page.title} 페이지로 돌아가기`}
            onClick={() => openPage(page.id)}
          >
            {i === 0 ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
            <span>{page.title || "제목 없음"}</span>
          </button>
        ))}
      {onChangeIcon && (
        <button
          className="page-symbol"
          type="button"
          aria-label="페이지 아이콘 설정"
          data-nodi-tooltip="페이지 아이콘 설정"
          onClick={onChangeIcon}
        >
          <PageGlyph icon={icon} size={34} />
        </button>
      )}
    </nav>
  );
}
