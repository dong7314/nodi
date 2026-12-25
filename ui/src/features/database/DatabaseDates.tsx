import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, type ReactNode } from "react";
import { toDateInput, type TagColor } from "../../types";
import type {
  CellValue,
  DatabaseProperty,
  DatabaseRecord,
  DatabaseView,
} from "./database-model";
import { dateRangeAt, timelineContentLabel } from "./database-view";
import { DatePropertyCreator } from "./ViewSettingsPopover";

export type DateViewProps = {
  view: DatabaseView;
  records: DatabaseRecord[];
  properties: DatabaseProperty[];
  disabled: boolean;
  onAddDateProperty: (name: string) => void;
  onChangeView: (patch: Partial<DatabaseView>) => void;
  onUpdateRecord: (
    recordId: string,
    propertyId: string,
    value: CellValue,
  ) => void;
  onOpenRecord: (id: string) => void;
};

export type DateItem = {
  id: string;
  title: string;
  content: string;
  color: TagColor;
  from?: Date;
  to?: Date;
};

export const weekdays = ["일", "월", "화", "수", "목", "금", "토"];

export function useDateItems(
  view: DatabaseView,
  records: DatabaseRecord[],
  properties: DatabaseProperty[],
) {
  return useMemo(
    () => dateItems(view, records, properties),
    [view, records, properties],
  );
}

function dateItems(
  view: DatabaseView,
  records: DatabaseRecord[],
  properties: DatabaseProperty[],
) {
  const dateProperties = properties.filter((p) => p.type === "date");
  const dateProperty =
    dateProperties.find((p) => p.id === view.datePropertyId) ??
    dateProperties[0];
  const titleProperty =
    properties.find((p) => p.id === view.timelineContentPropertyId) ??
    properties.find((p) => p.type === "text") ??
    properties[0];
  const contentProperty = properties.find(
    (p) => p.id === view.timelineCardContentPropertyId,
  );
  const status =
    properties.find((p) => p.type === "status") ??
    properties.find((p) => p.type === "select");
  // When the title is pinned at the left, avoid repeating it on the bar.
  // An explicitly selected content property always wins.
  const detail =
    status ??
    properties.find(
      (p) => p.type === "text" && /담당|assignee|owner/i.test(p.name),
    );
  const autoContent =
    view.timelineShowTable === false
      ? titleProperty
      : detail !== titleProperty
        ? detail
        : undefined;
  const colors = new Map<string, TagColor>();
  for (const option of status?.options ?? []) {
    colors.set(option.id, option.color);
    if (!colors.has(option.name)) colors.set(option.name, option.color);
  }
  const items: DateItem[] = records.map((record, index) => {
    const { from, to } = dateRangeAt(
      dateProperty && record.values[dateProperty.id],
    );
    const title = timelineContentLabel(
      record,
      titleProperty,
      `항목 ${index + 1}`,
    );
    return {
      id: record.id,
      title,
      color: status
        ? (colors.get(String(record.values[status.id])) ?? "gray")
        : "blue",
      content: timelineContentLabel(
        record,
        contentProperty ?? autoContent,
        view.timelineShowTable === false ? title : "",
      ),
      from,
      to: to && from && to >= from ? to : undefined,
    };
  });
  return {
    dateProperties,
    dateProperty,
    titleProperty,
    items,
  };
}

export function rangeValue(from: Date, to?: Date) {
  return to ? `${toDateInput(from)}..${toDateInput(to)}` : toDateInput(from);
}

export function DateViewNavigation({
  label,
  compactLabel,
  step,
  onPrevious,
  onNext,
  onToday,
  children,
}: {
  label: string;
  compactLabel?: string;
  step: "달" | "기간";
  onPrevious: () => void;
  onNext: () => void;
  onToday: () => void;
  children: ReactNode;
}) {
  return (
    <div className="db-date-controls">
      <div className="db-date-heading">
        <div className="db-date-navigation" role="group" aria-label="날짜 이동">
          <button
            type="button"
            aria-label={`이전 ${step}`}
            onClick={onPrevious}
          >
            <ChevronLeft size={15} />
          </button>
          <button type="button" className="db-date-today" onClick={onToday}>
            오늘
          </button>
          <button type="button" aria-label={`다음 ${step}`} onClick={onNext}>
            <ChevronRight size={15} />
          </button>
        </div>
        <strong aria-live="polite">
          {compactLabel ? (
            <>
              <span className="db-date-full">{label}</span>
              <span className="db-date-short">{compactLabel}</span>
            </>
          ) : (
            label
          )}
        </strong>
      </div>
      <div className="db-date-options">{children}</div>
    </div>
  );
}

export function MissingDateProperty({
  label,
  disabled,
  onAddDateProperty,
}: Pick<DateViewProps, "disabled" | "onAddDateProperty"> & { label: string }) {
  return (
    <div className="database-empty timeline-empty-state">
      <strong>{label}에 쓸 날짜 속성이 없습니다.</strong>
      {!disabled && (
        <DatePropertyCreator disabled={disabled} onAdd={onAddDateProperty} />
      )}
    </div>
  );
}
