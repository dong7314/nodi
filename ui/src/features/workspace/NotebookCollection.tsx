import { ChevronDown } from "lucide-react";
import {
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { isComposingKey } from "../../ime";
import type { StoredFolders, StoredPage, StoredPages } from "../../page-store";
import { NavItem } from "./NavigationRow";
import { NotebookCard } from "./NotebookCard";
import { revealLibraryItem } from "./revealLibraryItem";
import type { LibraryFilter } from "./useFolderBrowser";

export function useNotebookLayout(
  pagesScrollRef: RefObject<HTMLDivElement | null>,
) {
  const [cards, setCards] = useState(false);
  const switchAnchor = useRef<string | undefined>(undefined);
  const toggleLayout = () => {
    switchAnchor.current = undefined;
    const viewport = pagesScrollRef.current;
    if (viewport) {
      const bounds = viewport.getBoundingClientRect();
      const rows = viewport.querySelectorAll<HTMLElement>("[data-note-id]");
      // Keep a visible note in view when its height changes between layouts.
      for (const row of rows) {
        const rect = row.getBoundingClientRect();
        if (rect.top >= bounds.bottom) break;
        if (rect.bottom <= bounds.top) continue;
        if (row.hasAttribute("aria-current")) {
          switchAnchor.current = row.dataset.noteId;
          break;
        }
        switchAnchor.current ??= row.dataset.noteId;
      }
    }
    setCards((previous) => !previous);
  };
  useLayoutEffect(() => {
    const id = switchAnchor.current;
    if (!id) return;
    switchAnchor.current = undefined;
    const row = pagesScrollRef.current?.querySelector<HTMLElement>(
      `[data-note-id="${CSS.escape(id)}"]`,
    );
    if (row) revealLibraryItem(row);
  }, [cards, pagesScrollRef]);
  return { cards, toggleLayout };
}

function navigateNotes(event: KeyboardEvent<HTMLDivElement>) {
  const row = event.target;
  if (
    !(row instanceof HTMLButtonElement) ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    isComposingKey(event.nativeEvent)
  )
    return;
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
  event.preventDefault();
  const next =
    event.key === "ArrowDown"
      ? row.nextElementSibling
      : row.previousElementSibling;
  if (next instanceof HTMLButtonElement) {
    next.focus({ preventScroll: true });
    revealLibraryItem(next);
  }
}

type NotebookCollectionProps = {
  filter: Exclude<LibraryFilter, "all">;
  collection: StoredPage[];
  pages: StoredPages;
  folders: StoredFolders;
  activeId: string;
  cards: boolean;
  showCovers: boolean;
  onOpen: (id: string) => void;
};

export function NotebookCollection({
  filter,
  collection,
  pages,
  folders,
  activeId,
  cards,
  showCovers,
  onOpen,
}: NotebookCollectionProps) {
  const [expanded, setExpanded] = useState(false);
  return (
    <>
      <div
        key={cards ? "cards" : "list"}
        className={`home-library-items ${cards ? "is-grid" : "is-list"}`}
        onKeyDown={navigateNotes}
      >
        {(expanded ? collection : collection.slice(0, 4)).map((page) => {
          if (!cards) {
            return (
              <NavItem
                key={page.id}
                page={page}
                active={activeId === page.id}
                onClick={() => onOpen(page.id)}
              />
            );
          }
          const parent = page.parentId && pages[page.parentId];
          return (
            <NotebookCard
              key={page.id}
              page={page}
              parentTitle={
                parent && !parent.archived
                  ? parent.title || "제목 없음"
                  : undefined
              }
              folderTitle={
                page.folderId ? folders[page.folderId]?.title : undefined
              }
              active={activeId === page.id}
              showCovers={showCovers}
              onOpen={onOpen}
            />
          );
        })}
      </div>
      {!collection.length && (
        <p className="library-empty">
          {filter === "starred"
            ? "즐겨찾기가 없습니다."
            : "최근 페이지가 없습니다."}
        </p>
      )}
      {collection.length > 4 && (
        <button
          type="button"
          className="library-expand"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "접기" : "전체 보기"}
          <ChevronDown size={14} />
        </button>
      )}
    </>
  );
}
