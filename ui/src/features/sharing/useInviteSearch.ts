import { useEffect, useMemo, useState } from "react";
import type { NodiUser, PageShareMember } from "../../sharing-store";
import { SEARCH_DELAY_MS } from "../search/search-delay";

export type SearchUsers = (
  query: string,
  signal: AbortSignal,
) => Promise<NodiUser[]>;

type SearchResult = {
  query: string;
  status: "searching" | "ready" | "error";
  users: NodiUser[];
};

export function useInviteSearch(
  query: string,
  ownerId: string,
  members: PageShareMember[],
  registeredUsers: NodiUser[],
  searchUsers: SearchUsers,
) {
  const [result, setResult] = useState<SearchResult | null>(null);
  // Debounce the raw input, even if the search term differs only in case or spacing.
  const term = query.trim().toLocaleLowerCase();
  useEffect(() => {
    if (!term) {
      setResult(null);
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    const timer = window.setTimeout(async () => {
      // Only the first search needs a loading row. Keep the last list in
      // place for subsequent keystrokes until the new response arrives.
      setResult(
        (previous) => previous ?? { query, status: "searching", users: [] },
      );
      try {
        const users = await searchUsers(term, signal);
        if (!signal.aborted) setResult({ query, status: "ready", users });
      } catch {
        if (!signal.aborted) setResult({ query, status: "error", users: [] });
      }
    }, SEARCH_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, term, searchUsers]);

  const current = term ? result : null;
  const refreshing = current !== null && current.query !== query;
  const matches = useMemo(() => {
    if (!current) return [];
    const displayedTerm = current.query.trim().toLocaleLowerCase();
    const memberIds = new Set(members.map((member) => member.userId));
    memberIds.add(ownerId);
    const users = new Map(
      [...registeredUsers, ...current.users].map((user) => [user.id, user]),
    );
    return Array.from(users.values())
      .filter(
        (user) =>
          !memberIds.has(user.id) &&
          [user.name, user.email].some((value) =>
            value.toLocaleLowerCase().includes(displayedTerm),
          ),
      )
      .slice(0, 5);
  }, [ownerId, members, registeredUsers, current]);

  return { matches, status: current?.status, refreshing };
}
