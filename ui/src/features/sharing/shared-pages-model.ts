import type { StoredPage, StoredPages } from "../../page-store";
import type {
  NodiUser,
  PageShareRecord,
  SharePermission,
  StoredPageShares,
} from "../../sharing-store";

export type SharedPageEntry = {
  page: StoredPage;
  share: PageShareRecord;
  owned: boolean;
  permission: SharePermission | "owner";
};
export type SharedPageNode = {
  entry: SharedPageEntry;
  children: SharedPageNode[];
  descendantCount: number;
};
export type SharedPageFilter = "all" | "received" | "owned";
export type SharedPageSort = "updated" | "title";

export function sharedPageEntries(
  pages: StoredPages,
  shares: StoredPageShares,
  userId: string,
): SharedPageEntry[] {
  return Object.values(shares).flatMap((share) => {
    const page = pages[share.pageId];
    if (!page || page.archived) return [];
    const owned = share.ownerId === userId;
    const membership = share.members.find((member) => member.userId === userId);
    if (owned ? !share.members.length : !membership) return [];
    return [
      {
        page,
        share,
        owned,
        permission: owned ? "owner" : membership!.permission,
      },
    ];
  });
}

export function sortSharedPages(
  entries: SharedPageEntry[],
  sort: SharedPageSort,
) {
  return [...entries].sort((a, b) =>
    sort === "title"
      ? (a.page.title || "제목 없음").localeCompare(
          b.page.title || "제목 없음",
          "ko",
        )
      : b.page.updatedAt.localeCompare(a.page.updatedAt) ||
        a.page.id.localeCompare(b.page.id),
  );
}

// Group only pages the current user can access. A missing parent leaves a page
// at the root; malformed cycles must never hide an otherwise accessible page.
export function sharedPageTree(entries: SharedPageEntry[]): SharedPageNode[] {
  const nodes = new Map(
    entries.map((entry) => [
      entry.page.id,
      { entry, children: [], descendantCount: 0 } as SharedPageNode,
    ]),
  );
  const roots: SharedPageNode[] = [];
  for (const node of nodes.values()) {
    const parent = node.entry.page.parentId
      ? nodes.get(node.entry.page.parentId)
      : undefined;
    const seen = new Set([node.entry.page.id]);
    let cursor = parent;
    while (cursor && !seen.has(cursor.entry.page.id)) {
      seen.add(cursor.entry.page.id);
      cursor = cursor.entry.page.parentId
        ? nodes.get(cursor.entry.page.parentId)
        : undefined;
    }
    if (
      parent &&
      !cursor &&
      parent.entry.share.ownerId === node.entry.share.ownerId
    )
      parent.children.push(node);
    else roots.push(node);
  }
  const count = (node: SharedPageNode): number => {
    node.descendantCount = node.children.reduce(
      (sum, child) => sum + 1 + count(child),
      0,
    );
    return node.descendantCount;
  };
  roots.forEach(count);
  return roots;
}

// Each row represents a relationship with the owner or the people invited
// by this user. Keep the search field and the member picker in agreement.
export function contacts({ owned, share }: SharedPageEntry) {
  return owned ? share.members.map((member) => member.userId) : [share.ownerId];
}

export function matchingContact(
  entry: SharedPageEntry,
  query: string,
  users: Map<string, NodiUser>,
) {
  if (!query) return;
  return contacts(entry).find((id) => {
    const user = users.get(id);
    const name = user?.name ?? (entry.owned ? "" : entry.share.ownerName);
    return (
      name.toLocaleLowerCase().includes(query) ||
      user?.email.toLocaleLowerCase().includes(query)
    );
  });
}

export function sharedPageDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const today = new Date();
  if (today.toDateString() === date.toDateString()) return "오늘";
  const sameYear = today.getFullYear() === date.getFullYear();
  return date.toLocaleDateString(
    "ko-KR",
    sameYear
      ? { month: "short", day: "numeric" }
      : { year: "2-digit", month: "numeric", day: "numeric" },
  );
}
