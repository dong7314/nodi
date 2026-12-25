import { useMemo, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { isComposingKey } from "../../ime";
import {
  ROOT_PAGE_ID,
  type StoredPage,
  type StoredPages,
} from "../../page-store";
import { useDebouncedSearch } from "./useDebouncedSearch";

export function noteTitle(page: StoredPage) {
  return page.id === ROOT_PAGE_ID ? "홈 메모" : page.title || "제목 없음";
}

export function usePersonalNotes(
  pages: StoredPages,
  userId: string,
  { open = true, includeHome = false } = {},
) {
  const [query, setQuery] = useState("");
  const { search, pending, flush } = useDebouncedSearch(query, userId);
  const personal = useMemo(() => {
    if (!open) return [];
    return Object.values(pages)
      .filter(
        (page) =>
          !page.archived &&
          (includeHome || page.id !== ROOT_PAGE_ID) &&
          (page.permission ?? "owner") === "owner" &&
          (!page.ownerId || page.ownerId === userId),
      )
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [open, includeHome, userId, pages]);
  const notes = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return term
      ? personal.filter((page) =>
          noteTitle(page).toLocaleLowerCase().includes(term),
        )
      : personal;
  }, [personal, search]);

  function onSearchKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (
      isComposingKey(event.nativeEvent) ||
      !(event.target instanceof HTMLInputElement) ||
      !["ArrowDown", "ArrowUp", "Enter"].includes(event.key)
    )
      return;
    event.preventDefault();
    if (pending) flushSync(flush);
    const results = event.currentTarget.querySelectorAll<HTMLButtonElement>(
      "[data-note-results] button",
    );
    if (event.key === "Enter") results[0]?.click();
    else results[event.key === "ArrowUp" ? results.length - 1 : 0]?.focus();
  }

  return {
    notes,
    total: personal.length,
    query,
    setQuery,
    search,
    pending,
    onSearchKeyDown,
  };
}
