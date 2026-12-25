import { ArrowUpLeft, BookOpenText } from "lucide-react";
import { navigate } from "../../components/ui/button-navigation";
import { SearchInput } from "../../components/ui/input";
import { PageGlyph } from "../../components/ui/page-glyph";
import {
  ROOT_PAGE_ID,
  type StoredPage,
  type StoredPages,
} from "../../page-store";
import { noteExcerpt } from "../documents/note-excerpt";
import { blockPlainText } from "../editor/clipboard";
import { noteTitle, usePersonalNotes } from "../search/usePersonalNotes";
import { formatHomePageUpdatedAt } from "../workspace/home-model";

function noteText(blocks: StoredPage["blocks"]): string {
  return blocks
    .map((block) => {
      const line = blockPlainText(block);
      const prefix =
        block.type === "checkListItem"
          ? block.props?.checked
            ? "[완료] "
            : "[ ] "
          : "";
      return (
        prefix +
        line +
        (block.children?.length ? "\n" + noteText(block.children) : "")
      );
    })
    .join("\n")
    .trim();
}

export function NoteSource({
  pages,
  userId,
  onUse,
  recent = false,
}: {
  pages: StoredPages;
  userId: string;
  onUse: (text: string, label: string) => void;
  recent?: boolean;
}) {
  const { query, setQuery, notes, total, pending, onSearchKeyDown } =
    usePersonalNotes(pages, userId, { includeHome: true });
  if (recent && !notes.length) return null;
  return (
    <div
      className="assistant-notes"
      data-recent={recent}
      onKeyDown={onSearchKeyDown}
    >
      {recent ? (
        <h2>최근 노트에서 가져오기</h2>
      ) : (
        <SearchInput
          label="내 노트 검색"
          placeholder="노트 제목 검색"
          value={query}
          onValueChange={setQuery}
        />
      )}
      <div
        className="assistant-note-list"
        style={
          recent
            ? undefined
            : { height: Math.min(6, Math.max(2, total)) * 44 + 6 }
        }
        data-note-results=""
        aria-busy={pending}
        onKeyDown={(event) => navigate(event, true)}
      >
        {(recent ? notes.slice(0, 4) : notes).map((note) => (
          <button
            key={note.id}
            type="button"
            disabled={pending}
            aria-label={noteTitle(note)}
            data-nodi-tooltip={
              recent ? noteTitle(note) + " 가져오기" : undefined
            }
            onClick={() => onUse(noteText(note.blocks), noteTitle(note))}
          >
            {note.id === ROOT_PAGE_ID ? (
              <BookOpenText size={16} />
            ) : (
              <PageGlyph icon={note.settings.icon} size={17} />
            )}
            <span className="assistant-note-name">{noteTitle(note)}</span>
            {recent && (
              <span className="assistant-note-excerpt">
                {noteExcerpt(note).replace(/\s+/g, " ")}
              </span>
            )}
            <time dateTime={note.updatedAt}>
              {formatHomePageUpdatedAt(note.updatedAt)}
            </time>
            {recent && (
              <ArrowUpLeft size={16} className="assistant-take" aria-hidden />
            )}
          </button>
        ))}
        {!notes.length && <p>일치하는 노트가 없어요.</p>}
      </div>
    </div>
  );
}
