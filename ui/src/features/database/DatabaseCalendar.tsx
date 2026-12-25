import * as Popover from "@radix-ui/react-popover";
import { addDays, addMonths, startOfMonth } from "date-fns";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useMemo, useRef, useState, type PointerEvent } from "react";
import { rangeLabel } from "../../components/ui/date-range";
import { Select } from "../../components/ui/select";
import { toDateInput } from "../../types";
import { beginningOfWeek, dayDistance } from "./database-view";
import {
  useDateItems,
  DateViewNavigation,
  MissingDateProperty,
  rangeValue,
  weekdays,
  type DateItem,
  type DateViewProps,
} from "./DatabaseDates";
import type { DatabaseRecord } from "./database-model";

type CalendarProps = DateViewProps & {
  onCreateRecord: (values: DatabaseRecord["values"]) => void;
};

const visibleLanes = 2;

// A range is a single bar per week. Overflow belongs to the affected days only.
function layoutWeek(start: Date, items: DateItem[]) {
  const days = weekdays.map((_, index) => ({
    date: addDays(start, index),
    items: [] as DateItem[],
    hidden: 0,
  }));
  const bars: {
    item: DateItem;
    left: number;
    right: number;
    lane: number;
    before: boolean;
    after: boolean;
  }[] = [];
  const occupied = Array.from({ length: visibleLanes }, () =>
    Array<boolean>(7).fill(false),
  );
  for (const item of items) {
    if (!item.from) continue;
    const first = dayDistance(start, item.from);
    const last = item.to ? dayDistance(start, item.to) : first;
    if (first > 6 || last < 0) continue;
    const left = Math.max(first, 0);
    const right = Math.min(last, 6);
    const lane = occupied.findIndex(
      (used) => !used.slice(left, right + 1).includes(true),
    );
    for (let i = left; i <= right; i++) {
      days[i].items.push(item);
      if (lane === -1) days[i].hidden++;
      else occupied[lane][i] = true;
    }
    if (lane !== -1)
      bars.push({
        item,
        left,
        right,
        lane,
        before: first < 0,
        after: last > 6,
      });
  }
  return { days, bars };
}

function CalendarDayMenu({
  date,
  items,
  hidden = 0,
  onOpenRecord,
  onAdd,
  today,
}: {
  date?: Date;
  items: DateItem[];
  hidden?: number;
  today?: boolean;
  onOpenRecord: CalendarProps["onOpenRecord"];
  onAdd?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const label = date ? toDateInput(date) : "날짜 없음";
  if (date && !items.length)
    return (
      <button
        className="db-month-day"
        type="button"
        aria-label={onAdd ? `${label} 새 일정` : label}
        aria-current={today ? "date" : undefined}
        disabled={!onAdd}
        onClick={onAdd}
      >
        <span>{date.getDate()}</span>
        <i aria-hidden="true" />
      </button>
    );
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          className={date ? "db-month-day" : "db-month-undated"}
          type="button"
          aria-label={
            date
              ? `${label} 일정 ${items.length}개`
              : `날짜 없음 ${items.length}`
          }
          aria-current={today ? "date" : undefined}
        >
          {date ? (
            <>
              <span>{date.getDate()}</span>
              {hidden > 0 && <small>+{hidden}개</small>}
              <i aria-hidden="true">
                {items.slice(0, 3).map((item) => (
                  <i
                    key={item.id}
                    className="db-schedule"
                    data-tone={item.color}
                  />
                ))}
              </i>
            </>
          ) : (
            <>
              날짜 없음 <span>{items.length}</span>
            </>
          )}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          sideOffset={6}
          collisionPadding={12}
          className="db-calendar-popover"
          aria-label={`${label} 항목`}
          onCloseAutoFocus={(event) => {
            if (document.querySelector(".db-record-dialog"))
              event.preventDefault();
          }}
        >
          <strong>
            {date
              ? `${rangeLabel(date)} ${weekdays[date.getDay()]}요일`
              : label}
          </strong>
          {items.map((item) => (
            <button
              type="button"
              key={item.id}
              onClick={() => {
                setOpen(false);
                onOpenRecord(item.id);
              }}
            >
              <i className="db-schedule" data-tone={item.color} />
              <span>{item.title}</span>
            </button>
          ))}
          {onAdd && (
            <button
              type="button"
              className="db-month-menu-add"
              onClick={() => {
                setOpen(false);
                onAdd();
              }}
            >
              <Plus size={14} />
              항목 추가
            </button>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function dateUnderPointer(event: PointerEvent<HTMLButtonElement>) {
  const grid = event.currentTarget.closest(".db-month-grid");
  const week = document
    .elementFromPoint(event.clientX, event.clientY)
    ?.closest(".db-month-week");
  if (!week || !grid?.contains(week)) return;
  const rect = week.getBoundingClientRect();
  const index = Math.floor(((event.clientX - rect.left) * 7) / rect.width);
  return week.querySelectorAll<HTMLElement>("[data-day]")[index]?.dataset.day;
}

// Offer a shortcut to a populated month, especially after a narrow search.
function nearestEvent(month: Date, items: DateItem[]) {
  const end = addMonths(month, 1);
  let nearest: Date | undefined;
  let distance = Infinity;
  for (const { from, to } of items) {
    if (!from) continue;
    const last = to ?? from;
    if (last >= month && from < end) return;
    const gap =
      last < month ? dayDistance(last, month) : dayDistance(end, from) + 1;
    if (gap < distance) {
      distance = gap;
      nearest = last < month ? last : from;
    }
  }
  return nearest;
}

export function DatabaseCalendar({
  view,
  records,
  properties,
  disabled,
  onAddDateProperty,
  onOpenRecord,
  onCreateRecord,
  onChangeView,
  onUpdateRecord,
}: CalendarProps) {
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [target, setTarget] = useState<string>();
  const drag = useRef<{
    origin: string;
    source: string;
    property: string;
    x: number;
    y: number;
    moved: boolean;
  } | null>(null);
  const { items, dateProperties, dateProperty } = useDateItems(
    view,
    records,
    properties,
  );
  const calendarWeeks = useMemo(() => {
    const start = beginningOfWeek(month);
    const weeks = Math.ceil(dayDistance(start, addMonths(month, 1)) / 7);
    return Array.from({ length: weeks }, (_, index) =>
      layoutWeek(addDays(start, index * 7), items),
    );
  }, [month, items]);
  if (!dateProperty)
    return (
      <MissingDateProperty
        label="캘린더"
        disabled={disabled}
        onAddDateProperty={onAddDateProperty}
      />
    );
  const undated = items.filter((item) => !item.from);
  const nearest = nearestEvent(month, items);
  const today = toDateInput(new Date());

  function dragEvent(item: DateItem) {
    return {
      onPointerDown(event: PointerEvent<HTMLButtonElement>) {
        drag.current = null;
        if (
          disabled ||
          !item.from ||
          event.button !== 0 ||
          event.pointerType !== "mouse"
        )
          return;
        const origin = dateUnderPointer(event);
        if (!origin) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = {
          origin,
          source: rangeValue(item.from, item.to),
          property: dateProperty.id,
          x: event.clientX,
          y: event.clientY,
          moved: false,
        };
      },
      onPointerMove(event: PointerEvent<HTMLButtonElement>) {
        if (
          !drag.current ||
          !event.currentTarget.hasPointerCapture(event.pointerId)
        )
          return;
        if (
          Math.hypot(
            event.clientX - drag.current.x,
            event.clientY - drag.current.y,
          ) > 5
        )
          drag.current.moved = true;
        if (drag.current.moved) setTarget(dateUnderPointer(event));
      },
      onPointerUp(event: PointerEvent<HTMLButtonElement>) {
        setTarget(undefined);
        if (
          disabled ||
          !drag.current?.moved ||
          !item.from ||
          drag.current.property !== dateProperty.id ||
          drag.current.source !== rangeValue(item.from, item.to) ||
          !event.currentTarget.hasPointerCapture(event.pointerId)
        )
          return;
        const day = dateUnderPointer(event);
        if (!day || day === drag.current.origin) return;
        const offset = dayDistance(
          new Date(drag.current.origin + "T00:00:00"),
          new Date(day + "T00:00:00"),
        );
        onUpdateRecord(
          item.id,
          dateProperty.id,
          rangeValue(
            addDays(item.from, offset),
            item.to && addDays(item.to, offset),
          ),
        );
      },
      onLostPointerCapture() {
        setTarget(undefined);
      },
      onClick(event: React.MouseEvent<HTMLButtonElement>) {
        if (!event.detail || !drag.current?.moved) onOpenRecord(item.id);
        drag.current = null;
      },
    };
  }

  return (
    <div className="database-calendar" data-nodi-block-selection-ignore="true">
      <DateViewNavigation
        label={`${month.getFullYear()}년 ${month.getMonth() + 1}월`}
        step="달"
        onPrevious={() => setMonth(addMonths(month, -1))}
        onNext={() => setMonth(addMonths(month, 1))}
        onToday={() => setMonth(startOfMonth(new Date()))}
      >
        {nearest && (
          <button
            type="button"
            className="db-month-jump"
            onClick={() => setMonth(startOfMonth(nearest))}
          >
            {nearest < month ? (
              <>
                <ChevronLeft size={14} />
                이전 일정
              </>
            ) : (
              <>
                다음 일정
                <ChevronRight size={14} />
              </>
            )}
          </button>
        )}
        {undated.length > 0 && (
          <CalendarDayMenu items={undated} onOpenRecord={onOpenRecord} />
        )}
        {dateProperties.length > 1 && (
          <Select
            ariaLabel="캘린더 날짜 속성"
            disabled={disabled}
            value={dateProperty.id}
            onValueChange={(datePropertyId) => onChangeView({ datePropertyId })}
            options={dateProperties.map((property) => ({
              value: property.id,
              label: property.name || "이름 없음",
            }))}
          />
        )}
      </DateViewNavigation>
      <div className="db-month-grid" data-dragging={Boolean(target)}>
        <div className="db-month-weekdays">
          {weekdays.map((day) => (
            <span key={day}>{day}</span>
          ))}
        </div>
        {calendarWeeks.map(({ days, bars }) => {
          return (
            <div className="db-month-week" key={toDateInput(days[0].date)}>
              {days.map(({ date, items, hidden }, column) => {
                const day = toDateInput(date);
                const add = disabled
                  ? undefined
                  : () => onCreateRecord({ [dateProperty.id]: day });
                return (
                  <div
                    key={day}
                    className="db-month-cell"
                    data-day={day}
                    data-outside={date.getMonth() !== month.getMonth()}
                    data-target={day === target}
                    style={{ gridColumn: column + 1 }}
                  >
                    <CalendarDayMenu
                      date={date}
                      items={items}
                      hidden={hidden}
                      today={day === today}
                      onAdd={add}
                      onOpenRecord={onOpenRecord}
                    />
                    {add && (
                      <button
                        type="button"
                        className="db-month-add"
                        aria-label={`${day} 항목 추가`}
                        onClick={add}
                      >
                        <Plus size={14} />
                      </button>
                    )}
                  </div>
                );
              })}
              {bars.map(({ item, left, right, lane, before, after }) => (
                <button
                  type="button"
                  key={item.id}
                  className="database-calendar-event db-schedule"
                  data-tone={item.color}
                  style={{
                    gridColumn: `${left + 1} / ${right + 2}`,
                    gridRow: lane + 2,
                  }}
                  aria-label={`${item.title} · ${rangeLabel(item.from, item.to)}`}
                  data-nodi-tooltip={`${item.title} · ${rangeLabel(item.from, item.to)}`}
                  data-before={before}
                  data-after={after}
                  {...dragEvent(item)}
                >
                  {item.title}
                </button>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
