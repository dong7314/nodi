import type { TagColor } from "../../types";

export const INLINE_DATABASE_REALTIME_EVENT = "nodi:inline-database-realtime";

export const DATABASE_COLUMN_RESIZE_START_EVENT =
  "nodi:database-column-resize-start";

export type PropertyType =
  | "text"
  | "select"
  | "multi_select"
  | "status"
  | "date"
  | "number"
  | "checkbox"
  | "url"
  | "email"
  | "phone";

export const viewNames = {
  table: "테이블",
  board: "보드",
  calendar: "캘린더",
  timeline: "타임라인",
} as const;

export type ViewType = keyof typeof viewNames;

export type CellValue = string | boolean;

export type FilterOperator =
  | "contains"
  | "equals"
  | "not_equals"
  | "empty"
  | "not_empty";

export type SortDirection = "asc" | "desc";

export type DatabaseOption = { id: string; name: string; color: TagColor };

export type DatabaseProperty = {
  id: string;
  name: string;
  type: PropertyType;
  options: DatabaseOption[];
};

export type DatabaseRecord = { id: string; values: Record<string, CellValue> };

export type TimelineScale = "fortnight" | "month";

export type DatabaseFilter = {
  propertyId: string;
  operator: FilterOperator;
  value: string;
};

export type DatabaseSort = { propertyId: string; direction: SortDirection };

export type DatabaseView = {
  id: string;
  name: string;
  type: ViewType;
  groupPropertyId?: string;
  datePropertyId?: string;
  timelineContentPropertyId?: string;
  timelineCardContentPropertyId?: string;
  timelineScale?: TimelineScale;
  timelineShowTable?: boolean;
  columnWidths?: Record<string, number>;
  hiddenPropertyIds?: string[];
  filter?: DatabaseFilter;
  sort?: DatabaseSort;
};

export type DatabaseState = {
  name: string;
  properties: DatabaseProperty[];
  records: DatabaseRecord[];
  trash: DatabaseRecord[];
  views: DatabaseView[];
  activeViewId: string | null;
};
