import { DRAG_EXCLUSION_CLASSNAME } from "@blocknote/core/extensions";
import { CalendarDays, Plus } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { rangeLabel } from "../../components/ui/date-range";
import { Button } from "../../components/ui/button";
import { Select } from "../../components/ui/select";
import { TAG_COLORS, type TagColor } from "../../types";
import type {
  CellValue,
  DatabaseProperty,
  DatabaseRecord,
  DatabaseView,
} from "./database-model";
import { dateRangeAt, timelineContentLabel } from "./database-view";
import { DatabaseHorizontalScrollArea } from "./DatabaseHorizontalScrollArea";

type BoardProps = {
  view: DatabaseView;
  records: DatabaseRecord[];
  allRecords: DatabaseRecord[];
  properties: DatabaseProperty[];
  disabled: boolean;
  onOpenRecord: (id: string) => void;
  onCreateRecord: (values: DatabaseRecord["values"]) => void;
  onUpdateRecord: (
    recordId: string,
    propertyId: string,
    value: CellValue,
  ) => void;
  onChangeView: (patch: Partial<DatabaseView>) => void;
  onAddStatusProperty: () => void;
};

type Group = { value: CellValue; name: string; color: TagColor };
type Grouping = { property: DatabaseProperty; groups: Group[] };
const cardMime = "application/x-nodi-board-card";

// A secondary text field such as 담당자 is useful on old tables without a
// status. Avoid automatically turning long notes into dozens of columns.
function groupingsFor(
  properties: DatabaseProperty[],
  records: DatabaseRecord[],
  selectedId?: string,
) {
  const choices: Grouping[] = [];
  const title = properties.find((property) => property.type === "text");
  for (const type of ["status", "select", "checkbox", "text"]) {
    for (const property of properties) {
      if (property.type !== type || property === title) continue;
      if (type === "checkbox") {
        choices.push({
          property,
          groups: [
            { value: false, name: "체크 안 됨", color: "gray" },
            { value: true, name: "체크됨", color: "green" },
          ],
        });
      } else if (type === "text") {
        const names = new Set<string>();
        for (const record of records) {
          const value = record.values[property.id];
          if (typeof value === "string" && value.trim()) names.add(value);
          if (names.size > 12 && property.id !== selectedId) break;
        }
        const values = [...names];
        if (
          property.id !== selectedId &&
          (!values.length ||
            values.length > 12 ||
            values.some((v) => v.length > 40))
        )
          continue;
        choices.push({
          property,
          groups: values
            .sort((a, b) => a.localeCompare(b, "ko-KR"))
            .map((name, i) => ({
              value: name,
              name,
              color: TAG_COLORS[i % TAG_COLORS.length],
            })),
        });
      } else if (property.options.length) {
        choices.push({
          property,
          groups: property.options.map(({ id, name, color }) => ({
            value: id,
            name,
            color,
          })),
        });
      }
    }
  }
  return choices;
}

function columnsFor(grouping: Grouping | undefined, records: DatabaseRecord[]) {
  const groups = grouping?.groups ?? [];
  const columns = new Map(
    groups.map((group) => [
      group.value,
      { ...group, cards: [] as DatabaseRecord[] },
    ]),
  );
  const byName = new Map(
    [...columns.values()].map((column) => [column.name, column]),
  );
  const unassigned: DatabaseRecord[] = [];
  for (const record of records) {
    const value = grouping && record.values[grouping.property.id];
    // Migrated project databases can store a status name instead of its ID.
    const key = grouping?.property.type === "checkbox" ? value === true : value;
    const column =
      key === undefined || key === ""
        ? undefined
        : (columns.get(key) ??
          (typeof key === "string" ? byName.get(key) : undefined));
    (column?.cards ?? unassigned).push(record);
  }
  const result = [...columns.values()];
  if (!unassigned.length && result.length) return result;
  // A newly added status has no values yet. Keep those cards in view even
  // when the editor is only wide enough to display one column.
  result.unshift({
    value: "",
    name: grouping ? "미지정" : "전체",
    color: "gray",
    cards: unassigned,
  });
  return result;
}

function CardDetail({
  record,
  property,
}: {
  record: DatabaseRecord;
  property: DatabaseProperty;
}) {
  const value = record.values[property.id];
  if (property.type === "date") {
    const { from, to } = dateRangeAt(value);
    if (!from) return null;
    return (
      <span className="database-board-date" data-nodi-tooltip={property.name}>
        <CalendarDays size={13} aria-hidden />
        <span>{rangeLabel(from, to)}</span>
      </span>
    );
  }
  if (
    typeof value === "string" &&
    ["status", "select", "multi_select"].includes(property.type)
  ) {
    const selected =
      property.type === "multi_select"
        ? value.split(",").filter(Boolean)
        : [value];
    return (
      <>
        {selected.map((id) => {
          const option =
            property.options.find((item) => item.id === id) ??
            property.options.find((item) => item.name === id);
          return (
            <span
              className={
                property.type === "status"
                  ? "page-choice-status"
                  : "page-choice-tag"
              }
              key={id}
              data-tone={option?.color}
              data-nodi-tooltip={property.name}
            >
              <span>{option?.name ?? id}</span>
            </span>
          );
        })}
      </>
    );
  }
  return (
    <span className="database-board-value" data-nodi-tooltip={property.name}>
      {(property.type === "number" || property.type === "checkbox") &&
        `${property.name} `}
      {timelineContentLabel(record, property, "")}
    </span>
  );
}

export function DatabaseBoard({
  view,
  records,
  allRecords,
  properties,
  disabled,
  onOpenRecord,
  onCreateRecord,
  onUpdateRecord,
  onChangeView,
  onAddStatusProperty,
}: BoardProps) {
  const choices = useMemo(
    () => groupingsFor(properties, allRecords, view.groupPropertyId),
    [properties, allRecords, view.groupPropertyId],
  );
  const grouping =
    choices.find(({ property }) => property.id === view.groupPropertyId) ??
    choices[0];
  const field = grouping?.property;
  const columns = useMemo(
    () => columnsFor(grouping, records),
    [grouping, records],
  );
  const title = properties.find(
    (p) =>
      p.type === "text" &&
      p !== field &&
      !view.hiddenPropertyIds?.includes(p.id),
  );
  const details = properties.filter(
    (p) =>
      p !== field && p !== title && !view.hiddenPropertyIds?.includes(p.id),
  );
  const [dropTarget, setDropTarget] = useState<CellValue | null>(null);
  const drag = useRef<{ id: string; field: string; source: CellValue } | null>(
    null,
  );
  const endDrag = () => {
    drag.current = null;
    setDropTarget(null);
  };

  return (
    <div className="database-board">
      <div className="database-board-controls">
        {field ? (
          <>
            <span>그룹 기준</span>
            {!disabled && choices.length > 1 ? (
              <Select
                ariaLabel="보드 그룹 기준"
                value={field.id}
                onValueChange={(groupPropertyId) =>
                  onChangeView({ groupPropertyId })
                }
                options={choices.map(({ property }) => ({
                  value: property.id,
                  label: property.name || "이름 없음",
                }))}
              />
            ) : (
              <strong>{field.name || "이름 없음"}</strong>
            )}
          </>
        ) : (
          <span>그룹 기준 없음</span>
        )}
        {!disabled &&
          !choices.some(({ property }) => property.type === "status") && (
            <Button
              variant="ghost"
              size="small"
              onClick={onAddStatusProperty}
              leadingIcon={<Plus size={14} />}
            >
              상태 속성 추가
            </Button>
          )}
      </div>
      <DatabaseHorizontalScrollArea
        key={field?.id}
        className="database-board-scroll"
      >
        {/* Exclude the entire grid, including gaps. A moved card is remounted
            before dragend and must not retain the exclusion on its own. */}
        <div className={`database-board-grid ${DRAG_EXCLUSION_CLASSNAME}`}>
          {columns.map(({ value, name, color, cards }) => (
            <section
              key={String(value)}
              className="database-board-column"
              aria-label={name}
              data-drop={dropTarget === value || undefined}
              onDragOverCapture={(event) => {
                if (!event.dataTransfer.types.includes(cardMime)) return;
                event.stopPropagation();
                if (
                  disabled ||
                  !field ||
                  drag.current?.field !== field.id ||
                  drag.current.source === value
                )
                  return;
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
                setDropTarget(value);
              }}
              onDragLeave={(event) => {
                if (
                  event.relatedTarget instanceof Node &&
                  event.currentTarget.contains(event.relatedTarget)
                )
                  return;
                setDropTarget((current) =>
                  current === value ? null : current,
                );
              }}
              onDropCapture={(event) => {
                if (!event.dataTransfer.types.includes(cardMime)) return;
                event.preventDefault();
                event.stopPropagation();
                const item = drag.current;
                endDrag();
                if (
                  disabled ||
                  !field ||
                  item?.field !== field.id ||
                  item.source === value
                )
                  return;
                if (event.dataTransfer.getData(cardMime) !== item.id) return;
                const source = columns.find(
                  (column) => column.value === item.source,
                );
                if (source?.cards.some((record) => record.id === item.id))
                  onUpdateRecord(item.id, field.id, value);
              }}
            >
              <div className="database-board-heading">
                <span
                  className="page-choice-status"
                  data-tone={color}
                  data-nodi-tooltip=""
                  data-tooltip-overflow
                >
                  <span data-tooltip-label>{name}</span>
                </span>
                <span className="database-board-count">{cards.length}</span>
                {!disabled && properties.length > 0 && (
                  <button
                    type="button"
                    className="database-board-add"
                    aria-label={`${name}에 항목 추가`}
                    data-nodi-tooltip={`${name}에 항목 추가`}
                    onClick={() =>
                      onCreateRecord(field ? { [field.id]: value } : {})
                    }
                  >
                    <Plus size={16} />
                  </button>
                )}
              </div>
              {cards.map((record) => {
                const cardTitle =
                  title && timelineContentLabel(record, title, "").trim();
                const fields = details.filter(
                  (p) =>
                    record.values[p.id] !== undefined &&
                    record.values[p.id] !== "",
                );
                return (
                  <button
                    type="button"
                    className="database-board-card"
                    key={record.id}
                    draggable={!disabled && !!field && columns.length > 1}
                    onClick={() => onOpenRecord(record.id)}
                    onDragStartCapture={(event) => {
                      if (disabled || !field) return;
                      // Keep ProseMirror from serializing this drag as a block move.
                      event.stopPropagation();
                      event.dataTransfer.effectAllowed = "move";
                      event.dataTransfer.setData(cardMime, record.id);
                      drag.current = {
                        id: record.id,
                        field: field.id,
                        source: value,
                      };
                    }}
                    onDragEnd={endDrag}
                  >
                    {(title || !fields.length) && (
                      <span className="database-board-title">
                        {cardTitle || "제목 없음"}
                      </span>
                    )}
                    {fields.length > 0 && (
                      <span className="database-board-details">
                        {fields.map((property) => (
                          <CardDetail
                            key={property.id}
                            record={record}
                            property={property}
                          />
                        ))}
                      </span>
                    )}
                  </button>
                );
              })}
            </section>
          ))}
        </div>
      </DatabaseHorizontalScrollArea>
    </div>
  );
}
