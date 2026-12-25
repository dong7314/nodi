import { readPendingDatabaseSnapshot } from "../../database-cache";
import { TAG_COLORS } from "../../types";
import type {
  DatabaseOption,
  DatabaseProperty,
  DatabaseRecord,
  DatabaseState,
  PropertyType,
} from "./database-model";

export type LegacyRecord = {
  id: string;
  name?: string;
  status?: string;
  tags?: string[];
  date?: string;
  endDate?: string;
  progress?: number;
  customValues?: Record<string, string>;
};

export const LEGACY_DATABASE_ID = "legacy-project-database";

export const LEGACY_DATABASE_STORAGE_KEY = "nodi:quick-note:project-database";

export const databaseStorageKey = (databaseId: string) =>
  `nodi:database:${databaseId}`;

export function emptyDatabase(): DatabaseState {
  return {
    name: "새 데이터베이스",
    properties: [],
    records: [],
    trash: [],
    views: [],
    activeViewId: null,
  };
}

export function migrateLegacyDatabase(value: {
  records?: LegacyRecord[];
  trash?: LegacyRecord[];
  customProperties?: Array<{ id: string; name: string; type: PropertyType }>;
  tagOptions?: DatabaseOption[];
}): DatabaseState {
  const legacyProperties: DatabaseProperty[] = [
    { id: "legacy-name", name: "이름", type: "text", options: [] },
    {
      id: "legacy-status",
      name: "상태",
      type: "select",
      options: ["대기", "진행 중", "완료"].map((name, index) => ({
        id: `legacy-status-${index}`,
        name,
        color: TAG_COLORS[index],
      })),
    },
    { id: "legacy-tags", name: "태그", type: "text", options: [] },
    { id: "legacy-date", name: "날짜", type: "date", options: [] },
    { id: "legacy-progress", name: "진행률", type: "number", options: [] },
    ...(value.customProperties ?? []).map((property) => ({
      ...property,
      options: [],
    })),
  ];
  const convert = (record: LegacyRecord): DatabaseRecord => ({
    id: record.id,
    values: {
      "legacy-name": record.name ?? "",
      "legacy-status": record.status ?? "",
      "legacy-tags": record.tags?.join(", ") ?? "",
      "legacy-date": record.date
        ? `${record.date}${record.endDate ? `..${record.endDate}` : ""}`
        : "",
      "legacy-progress": String(record.progress ?? ""),
      ...(record.customValues ?? {}),
    },
  });
  return {
    name: "프로젝트 계획",
    properties: legacyProperties,
    records: (value.records ?? []).map(convert),
    trash: (value.trash ?? []).map(convert),
    views: [{ id: "legacy-table", name: "테이블", type: "table" }],
    activeViewId: "legacy-table",
  };
}

export function loadDatabase(databaseId: string): DatabaseState {
  const pending = readPendingDatabaseSnapshot(databaseId);
  if (pending) return pending;
  try {
    const stored =
      window.localStorage.getItem(databaseStorageKey(databaseId)) ??
      (databaseId === LEGACY_DATABASE_ID
        ? window.localStorage.getItem(LEGACY_DATABASE_STORAGE_KEY)
        : null);
    if (!stored) return emptyDatabase();
    const parsed = JSON.parse(stored) as Partial<DatabaseState> & {
      customProperties?: Array<{
        id: string;
        name: string;
        type: PropertyType;
      }>;
      tagOptions?: DatabaseOption[];
    };
    if (!parsed.views) return migrateLegacyDatabase(parsed);
    return {
      name: parsed.name?.trim() || "새 데이터베이스",
      properties: parsed.properties ?? [],
      records: parsed.records ?? [],
      trash: parsed.trash ?? [],
      views: parsed.views ?? [],
      activeViewId: parsed.activeViewId ?? parsed.views?.[0]?.id ?? null,
    };
  } catch {
    return emptyDatabase();
  }
}
