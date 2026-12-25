import type { PartialBlock } from "@blocknote/core";
import { jsonEqual } from "../../json-equal";
import type { StoredPage } from "../../page-store";

export const sameServerValue = jsonEqual;

type PageServerPatch = Partial<
  Pick<
    StoredPage,
    | "parentId"
    | "folderId"
    | "order"
    | "title"
    | "settings"
    | "blocks"
    | "archived"
    | "revision"
  >
>;

export function getPageServerPatch(
  previous: StoredPage,
  next: StoredPage,
): PageServerPatch {
  const permission = previous.permission ?? next.permission ?? "owner";
  const patch: PageServerPatch = {};
  if (permission === "owner") {
    if (previous.parentId !== next.parentId) patch.parentId = next.parentId;
    if (previous.folderId !== next.folderId) patch.folderId = next.folderId;
    if (previous.order !== next.order) patch.order = next.order;
    if (previous.archived !== next.archived) patch.archived = next.archived;
  }
  if (permission !== "view") {
    if (previous.title !== next.title) patch.title = next.title;
    if (!sameServerValue(previous.settings, next.settings))
      patch.settings = next.settings;
    if (!sameServerValue(previous.blocks, next.blocks))
      patch.blocks = next.blocks;
  }
  return patch;
}

export function getPageEditableSnapshot(page: StoredPage) {
  return {
    parentId: page.parentId,
    folderId: page.folderId,
    order: page.order,
    title: page.title,
    settings: page.settings,
    blocks: page.blocks,
    archived: page.archived,
  };
}

type RealtimeBlockPatch = {
  blocks: PartialBlock[];
  changedBlockIds: string[];
  deletedBlockIds: string[];
  structural: boolean;
};

export function realtimeBlockId(block: PartialBlock): string {
  return String((block as PartialBlock & { id?: string }).id ?? "");
}

export function cloneRealtimeBlocks(blocks: PartialBlock[]): PartialBlock[] {
  return JSON.parse(JSON.stringify(blocks)) as PartialBlock[];
}

export function buildRealtimeBlockPatch(
  previous: PartialBlock[],
  next: PartialBlock[],
): RealtimeBlockPatch | null {
  const previousById = new Map(
    previous.map((block) => [realtimeBlockId(block), block]),
  );
  const nextById = new Map(
    next.map((block) => [realtimeBlockId(block), block]),
  );
  const previousIds = previous.map(realtimeBlockId).filter(Boolean);
  const nextIds = next.map(realtimeBlockId).filter(Boolean);
  if (nextIds.length !== next.length) return null;

  const changedBlockIds = nextIds.filter((id) => {
    const previousBlock = previousById.get(id);
    const nextBlock = nextById.get(id);
    return !previousBlock || !sameServerValue(previousBlock, nextBlock);
  });
  const deletedBlockIds = previousIds.filter((id) => !nextById.has(id));
  const structural =
    previousIds.length !== nextIds.length ||
    previousIds.some((id, index) => nextIds[index] !== id);
  if (
    !structural &&
    changedBlockIds.length === 0 &&
    deletedBlockIds.length === 0
  )
    return null;
  return {
    blocks: cloneRealtimeBlocks(next),
    changedBlockIds,
    deletedBlockIds,
    structural,
  };
}
