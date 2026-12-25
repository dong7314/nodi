import {
  ArrowDown,
  ArrowUp,
  ListFilter,
  Search,
  X,
  type LucideIcon,
} from "lucide-react";
import type {
  DatabaseFilter,
  DatabaseProperty,
  DatabaseView,
} from "./database-model";
import { useDatabasePopover } from "./DatabasePopoverContext";

export const operators = [
  { value: "contains", label: "포함" },
  { value: "equals", label: "같음" },
  { value: "not_equals", label: "같지 않음" },
  { value: "empty", label: "비어 있음" },
  { value: "not_empty", label: "비어 있지 않음" },
];

export function filterNeedsValue(filter: DatabaseFilter) {
  return filter.operator !== "empty" && filter.operator !== "not_empty";
}

export function getAppliedFilter(
  view: DatabaseView,
  properties: DatabaseProperty[],
) {
  const { filter } = view;
  if (!filter || (filterNeedsValue(filter) && filter.value === "")) return;
  const field = properties.find((item) => item.id === filter.propertyId);
  if (field) return { filter, field };
}

function filterLabel({
  filter,
  field,
}: NonNullable<ReturnType<typeof getAppliedFilter>>) {
  if (!filterNeedsValue(filter))
    return operators.find((op) => op.value === filter.operator)?.label;
  const value =
    field.type === "checkbox"
      ? filter.value === "true"
        ? "체크됨"
        : "체크 안 됨"
      : (field.options.find((o) => o.id === filter.value)?.name ??
        filter.value);
  if (filter.operator === "equals") return value;
  return filter.operator === "not_equals" ? `${value} 제외` : `${value} 포함`;
}

function Condition({
  icon: Icon,
  name,
  text,
  popoverId,
  onClear,
}: {
  icon: LucideIcon;
  name: string;
  text: string;
  popoverId: string;
  onClear?: () => void;
}) {
  const { open, onOpenChange } = useDatabasePopover(popoverId);
  const label = (
    <>
      <Icon size={14} />
      <span>{text}</span>
    </>
  );
  if (!onClear) return <span>{label}</span>;
  return (
    <span>
      <button
        type="button"
        className="db-condition-edit"
        aria-label={`${name} 수정, ${text}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          onOpenChange(true);
        }}
      >
        {label}
      </button>
      <button type="button" aria-label={`${name} 해제`} onClick={onClear}>
        <X size={13} />
      </button>
    </span>
  );
}

export function DatabaseConditions({
  view,
  properties,
  search,
  disabled,
  onUpdateView,
  onClearSearch,
}: {
  view: DatabaseView;
  properties: DatabaseProperty[];
  search: string;
  disabled: boolean;
  onUpdateView: (patch: Partial<DatabaseView>) => void;
  onClearSearch: () => void;
}) {
  const { sort } = view;
  const applied = getAppliedFilter(view, properties);
  const sorted = properties.find((p) => p.id === sort?.propertyId);
  if (!search && !applied && !sorted) return null;
  return (
    <div className="db-conditions">
      {search && (
        <Condition
          icon={Search}
          name="검색"
          text={search}
          popoverId="database-search"
          onClear={onClearSearch}
        />
      )}
      {applied && (
        <Condition
          icon={ListFilter}
          name="필터"
          text={`${applied.field.name || "이름 없음"} · ${filterLabel(applied)}`}
          popoverId={`filter:${view.id}`}
          onClear={
            disabled ? undefined : () => onUpdateView({ filter: undefined })
          }
        />
      )}
      {sorted && sort && (
        <Condition
          icon={sort.direction === "asc" ? ArrowUp : ArrowDown}
          name="정렬"
          text={`${sorted.name || "이름 없음"} · ${sort.direction === "asc" ? "오름차순" : "내림차순"}`}
          popoverId={`sort:${view.id}`}
          onClear={
            disabled ? undefined : () => onUpdateView({ sort: undefined })
          }
        />
      )}
    </div>
  );
}
