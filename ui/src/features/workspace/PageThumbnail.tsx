import { coverStyle } from "../page-settings/covers";
import { memo } from "react";
import { PageGlyph } from "../../components/ui/page-glyph";
import type { StoredPage } from "../../page-store";
import { blockPlainText } from "../editor/clipboard";

export const PageThumbnail = memo(function PageThumbnail({
  page,
  showCovers,
}: {
  page: StoredPage;
  showCovers: boolean;
}) {
  if (showCovers && page.settings.cover !== "none") {
    return (
      <span
        className={`home-thumbnail cover--${page.settings.cover}`}
        style={coverStyle(
          page.settings.cover,
          true,
          page.settings.coverPosition,
        )}
        aria-hidden="true"
      />
    );
  }

  // Limit the work per card even for very long notes.
  const lines = page.blocks
    .slice(0, 8)
    .map((block) => blockPlainText(block).trim().slice(0, 100))
    .filter(Boolean)
    .slice(0, 3);
  return (
    <span className="home-thumbnail is-paper" aria-hidden="true">
      {lines.length > 0 ? (
        <span className="home-excerpt">
          {lines.map((text, index) => (
            <span key={index}>{text}</span>
          ))}
        </span>
      ) : (
        <PageGlyph size={28} />
      )}
    </span>
  );
});
