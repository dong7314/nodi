import {
  MAX_FOLDER_DEPTH,
  ROOT_PAGE_ID,
  type StoredFolder,
  type StoredFolders,
  type StoredPage,
  type StoredPages,
} from "../../page-store";

export function getFolderPath(folders: StoredFolders, folderId: string | null) {
  let currentFolderId = folderId;
  const visited = new Set<string>();
  while (currentFolderId && !visited.has(currentFolderId)) {
    const folder = folders[currentFolderId];
    if (!folder) break;
    visited.add(currentFolderId);
    currentFolderId = folder.parentId;
  }
  return visited;
}

/** Jump and move pickers use the same full paths for folders with duplicate names. */
export function getFolderDestinations(folders: StoredFolders) {
  const collator = new Intl.Collator("ko", { numeric: true });
  return Object.values(folders)
    .map(({ id, title }) => {
      const parents = Array.from(getFolderPath(folders, id))
        .slice(1)
        .reverse()
        .map((key) => folders[key].title);
      return { id, title, parents, path: [...parents, title].join(" / ") };
    })
    .sort((a, b) => collator.compare(a.path, b.path));
}

export function getFolderDepth(
  folders: StoredFolders,
  folderId: string | null,
) {
  return getFolderPath(folders, folderId).size;
}

export function getFolderSubtreeHeight(
  folders: StoredFolders,
  folderId: string,
  visited = new Set<string>(),
): number {
  if (visited.has(folderId)) return 0;
  const nextVisited = new Set(visited).add(folderId);
  const childHeights = Object.values(folders)
    .filter((folder) => folder.parentId === folderId)
    .map((folder) => getFolderSubtreeHeight(folders, folder.id, nextVisited));
  return 1 + Math.max(0, ...childHeights);
}

export function canPlaceFolderAtParent(
  folders: StoredFolders,
  folderId: string,
  parentId: string | null,
) {
  return (
    getFolderDepth(folders, parentId) +
      getFolderSubtreeHeight(folders, folderId) <=
    MAX_FOLDER_DEPTH
  );
}

export type SidebarContextMenuState = {
  x: number;
  y: number;
  trigger?: HTMLElement;
} & ({ kind: "page"; pageId: string } | { kind: "folder"; folderId: string });

export type SidebarRenameState =
  | { kind: "page"; id: string }
  | { kind: "folder"; id: string };

type SidebarDropTarget =
  | { kind: "page"; pageId: string; placement: "before" | "after" }
  | {
      kind: "folder";
      folderId: string;
      placement: "before" | "inside" | "after";
    }
  | { kind: "up"; folderId: string | null };

export type SidebarPageDropTarget = SidebarDropTarget;
export type SidebarFolderDropTarget = SidebarDropTarget;

export function sameSidebarDropTarget(
  a: SidebarDropTarget | null,
  b: SidebarDropTarget | null,
) {
  if (!a || !b) return a === b;
  if (a.kind === "page")
    return (
      b.kind === "page" && a.pageId === b.pageId && a.placement === b.placement
    );
  if (a.kind === "folder")
    return (
      b.kind === "folder" &&
      a.folderId === b.folderId &&
      a.placement === b.placement
    );
  return b.kind === "up" && a.folderId === b.folderId;
}

export type SidebarOrderedItem =
  | {
      kind: "page";
      id: string;
      order: number;
      createdAt: string;
      page: StoredPage;
    }
  | {
      kind: "folder";
      id: string;
      order: number;
      createdAt: string;
      folder: StoredFolder;
    };

export function getPageSidebarParentId(
  page: StoredPage,
  folders: StoredFolders,
) {
  return page.folderId && folders[page.folderId] ? page.folderId : null;
}

export function groupSidebarItems(
  pages: StoredPages,
  folders: StoredFolders,
  onlyParent?: string | null,
) {
  const groups = new Map<string | null, SidebarOrderedItem[]>();
  const append = (parentId: string | null, item: SidebarOrderedItem) => {
    if (onlyParent !== undefined && parentId !== onlyParent) return;
    const items = groups.get(parentId);
    if (items) items.push(item);
    else groups.set(parentId, [item]);
  };

  for (const page of Object.values(pages)) {
    if (
      page.id === ROOT_PAGE_ID ||
      page.archived ||
      (page.permission ?? "owner") !== "owner"
    )
      continue;
    const { id, order, createdAt } = page;
    append(getPageSidebarParentId(page, folders), {
      kind: "page",
      id,
      order,
      createdAt,
      page,
    });
  }
  for (const folder of Object.values(folders)) {
    const { id, order, createdAt, parentId } = folder;
    append(parentId, { kind: "folder", id, order, createdAt, folder });
  }

  for (const [parentId, items] of groups) {
    // Older workspaces numbered pages and folders separately.
    const pageOrders = new Set(
      items.filter((i) => i.kind === "page").map((i) => i.order),
    );
    const separate = items.some(
      (i) => i.kind === "folder" && pageOrders.has(i.order),
    );
    const firstKind = parentId === null ? "page" : "folder";
    items.sort((a, b) => {
      if (separate && a.kind !== b.kind) return a.kind === firstKind ? -1 : 1;
      return (
        a.order - b.order ||
        a.createdAt.localeCompare(b.createdAt) ||
        a.kind.localeCompare(b.kind)
      );
    });
  }
  return groups;
}

export function getSidebarOrderedItems(
  pages: StoredPages,
  folders: StoredFolders,
  parentId: string | null,
): SidebarOrderedItem[] {
  return groupSidebarItems(pages, folders, parentId).get(parentId) ?? [];
}

export function assignSidebarItemOrder(
  nextPages: StoredPages,
  nextFolders: StoredFolders,
  parentId: string | null,
  items: SidebarOrderedItem[],
) {
  items.forEach((item, order) => {
    if (item.kind === "page") {
      const page = nextPages[item.id];
      if (page) nextPages[item.id] = { ...page, folderId: parentId, order };
      return;
    }
    const folder = nextFolders[item.id];
    if (folder) nextFolders[item.id] = { ...folder, parentId, order };
  });
}

export function getNextSidebarOrder(
  pages: StoredPages,
  folders: StoredFolders,
  parentId: string | null,
) {
  return (
    Math.max(
      -1,
      ...getSidebarOrderedItems(pages, folders, parentId).map(
        (item) => item.order,
      ),
    ) + 1
  );
}

/** Both drag types use the same row edges and the same destination for gaps. */
export function getSidebarDropTargetFromPoint(
  clientX: number,
  clientY: number,
  dragged: Pick<SidebarOrderedItem, "kind" | "id">,
): SidebarDropTarget | null {
  const hit = document.elementFromPoint(clientX, clientY);
  if (!hit || hit.closest("[inert]")) return null;

  const up = hit.closest<HTMLElement>("[data-folder-up-target]");
  if (up) return { kind: "up", folderId: up.dataset.folderUpTarget || null };

  // Resolve the innermost list first. A gap in an expanded folder also has
  // that folder's outer wrapper as an ancestor, but is not part of its header.
  const list =
    hit.closest<HTMLElement>("[data-folder-scope]") ??
    hit
      .closest(".pages-section")
      ?.querySelector<HTMLElement>(
        '.sidebar-unfiled-pages[data-folder-scope=""]',
      );
  if (!list) return null;

  const page = hit.closest<HTMLElement>("[data-sidebar-page-id]");
  if (page?.parentElement === list && page.dataset.sidebarPageId) {
    const pageId = page.dataset.sidebarPageId;
    if (dragged.kind === "page" && pageId === dragged.id) return null;
    const rect = page.getBoundingClientRect();
    return {
      kind: "page",
      pageId,
      placement: clientY < rect.top + rect.height / 2 ? "before" : "after",
    };
  }
  const folder = hit.closest<HTMLElement>("[data-sidebar-folder-id]");
  if (folder?.parentElement === list && folder.dataset.sidebarFolderId) {
    const folderId = folder.dataset.sidebarFolderId;
    if (dragged.kind === "folder" && folderId === dragged.id) return null;
    const row = folder.querySelector(":scope > [data-sidebar-folder-row-id]");
    if (!row) return null;
    const rect = row.getBoundingClientRect();
    // elementFromPoint can return the wrapper while its body is inert.
    if (!rect.height || clientY < rect.top || clientY > rect.bottom)
      return null;
    const ratio = (clientY - rect.top) / rect.height;
    return {
      kind: "folder",
      folderId,
      placement: ratio < 0.27 ? "before" : ratio > 0.73 ? "after" : "inside",
    };
  }

  // Use whole groups here so a gap after an open group is still a sibling
  // insertion. The same logic appends in the blank area below the root list.
  let last: SidebarDropTarget | null = null;
  for (const child of list.children) {
    const pageId = child.getAttribute("data-sidebar-page-id");
    const folderId = child.getAttribute("data-sidebar-folder-id");
    if ((!pageId && !folderId) || child.hasAttribute("inert")) continue;
    if ((dragged.kind === "page" ? pageId : folderId) === dragged.id) continue;
    const rect = child.getBoundingClientRect();
    if (!rect.height) continue;
    const placement = clientY < rect.top + rect.height / 2 ? "before" : "after";
    if (pageId) last = { kind: "page", pageId, placement };
    else if (folderId) last = { kind: "folder", folderId, placement };
    if (placement === "before") break;
  }
  // An empty section has an add button instead of a row to insert beside.
  const scopeId = list.dataset.folderScope;
  if (
    !last &&
    scopeId &&
    !(dragged.kind === "folder" && dragged.id === scopeId)
  )
    return { kind: "folder", folderId: scopeId, placement: "inside" };
  return last;
}

/** A removed target is invalid (undefined), not a request to move to the root (null). */
export function getSidebarDropParent(
  pages: StoredPages,
  folders: StoredFolders,
  target: SidebarDropTarget,
): string | null | undefined {
  if (target.kind === "page") {
    const page = pages[target.pageId];
    if (
      !page ||
      page.id === ROOT_PAGE_ID ||
      page.archived ||
      (page.permission ?? "owner") !== "owner" ||
      (page.folderId && !folders[page.folderId])
    )
      return undefined;
    return page.folderId ?? null;
  }
  if (target.folderId !== null && !folders[target.folderId]) return undefined;
  if (target.kind === "up" || target.placement === "inside")
    return target.folderId;
  const parentId = folders[target.folderId].parentId;
  return parentId && !folders[parentId] ? undefined : parentId;
}

export function getSidebarInsertionIndex(
  items: SidebarOrderedItem[],
  target: SidebarDropTarget,
) {
  if (target.kind === "up" || target.placement === "inside")
    return items.length;
  const id = target.kind === "page" ? target.pageId : target.folderId;
  const index = items.findIndex(
    (item) => item.kind === target.kind && item.id === id,
  );
  if (index < 0) return -1;
  return index + (target.placement === "after" ? 1 : 0);
}

export type SidebarFolderPointerDragState = {
  pointerId: number;
  folderId: string;
  startX: number;
  startY: number;
  dragging: boolean;
};
export type SidebarPagePointerDragState = {
  pointerId: number;
  pageId: string;
  startX: number;
  startY: number;
  dragging: boolean;
};
