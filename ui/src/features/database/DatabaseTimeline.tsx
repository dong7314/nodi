import { ChevronLeft, ChevronRight, PanelLeft } from "lucide-react";
import {
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type CSSProperties,
} from "react";
import { addDays } from "date-fns";
import { compactRangeLabel, rangeLabel } from "../../components/ui/date-range";
import { Select } from "../../components/ui/select";
import { toDateInput } from "../../types";
import type { TimelineScale } from "./database-model";
import { dayDistance, beginningOfWeek } from "./database-view";
import { DatabaseHorizontalScrollArea } from "./DatabaseHorizontalScrollArea";
import {
  useDateItems,
  DateViewNavigation,
  MissingDateProperty,
  rangeValue,
  weekdays,
  type DateItem,
  type DateViewProps,
} from "./DatabaseDates";

const compactDate = (date: Date) => `${date.getMonth() + 1}.${date.getDate()}`;

export function DatabaseTimeline({
  view,
  records,
  properties,
  disabled,
  start,
  onAddDateProperty,
  onChangeView,
  onUpdateRecord,
  onOpenRecord,
  onPrevious,
  onNext,
  onToday,
}: DateViewProps & {
  start: Date;
  onPrevious: (days: number) => void;
  onNext: (days: number) => void;
  onToday: () => void;
}) {
  const { dateProperty, titleProperty, items } = useDateItems(
    view,
    records,
    properties,
  );
  const scale = view.timelineScale ?? "fortnight";
  const periodDays = scale === "month" ? 31 : 14;
  const showTable = view.timelineShowTable !== false;
  const days = Array.from({ length: periodDays }, (_, index) =>
    addDays(start, index),
  );
  const today = toDateInput(new Date());
  const frame = useRef<HTMLDivElement>(null);
  const jumpTo = useRef<Date | null>(null);

  function scrollToDay(index: number) {
    const frameElement = frame.current;
    const track = frameElement?.querySelector<HTMLElement>(".timeline-ruler");
    const scroller = frameElement?.parentElement;
    if (!track?.offsetWidth || !scroller) return;
    const dayWidth = track.offsetWidth / periodDays;
    const width =
      scroller.clientWidth - (frameElement.offsetWidth - track.offsetWidth);
    // Keep a whole first day visible next to the sticky title on narrow screens.
    const firstDay = Math.round(index + 0.5 - width / (2 * dayWidth));
    scroller.scrollLeft = firstDay * dayWidth;
  }

  useLayoutEffect(() => {
    const target = jumpTo.current ? toDateInput(jumpTo.current) : today;
    jumpTo.current = null;
    const day = days.findIndex((date) => toDateInput(date) === target);
    scrollToDay(day === -1 ? 0 : day);
  }, [view.id, start, scale, dateProperty?.id]);

  if (!dateProperty)
    return (
      <MissingDateProperty
        label="타임라인"
        disabled={disabled}
        onAddDateProperty={onAddDateProperty}
      />
    );
  const end = days[periodDays - 1];
  const period = `${start.getFullYear()}년 ${rangeLabel(start, end)}`;
  return (
    <div className="timeline-view" data-nodi-block-selection-ignore="true">
      <DateViewNavigation
        label={period}
        compactLabel={compactRangeLabel(start, end)}
        step="기간"
        onPrevious={() => onPrevious(periodDays)}
        onNext={() => onNext(periodDays)}
        onToday={() => {
          onToday();
          scrollToDay(new Date().getDay());
        }}
      >
        <Select
          ariaLabel="타임라인 기간"
          disabled={disabled}
          value={scale}
          onValueChange={(timelineScale) =>
            onChangeView({ timelineScale: timelineScale as TimelineScale })
          }
          options={[
            { value: "fortnight", label: "2주" },
            { value: "month", label: "한 달" },
          ]}
        />
        <button
          type="button"
          className="db-toggle-titles"
          data-nodi-tooltip={showTable ? "항목 표 숨기기" : "항목 표 표시"}
          aria-label={showTable ? "항목 표 숨기기" : "항목 표 표시"}
          aria-pressed={showTable}
          disabled={disabled}
          onClick={() => onChangeView({ timelineShowTable: !showTable })}
        >
          <PanelLeft size={15} />
        </button>
      </DateViewNavigation>
      <DatabaseHorizontalScrollArea className="timeline-scroll">
        <div
          ref={frame}
          className={`timeline-frame ${showTable ? "shows-table" : "hides-table"}`}
          style={{ "--days": periodDays } as CSSProperties}
        >
          <div className="timeline-header">
            <div className="timeline-row-label" aria-hidden={!showTable}>
              <span>{titleProperty?.name || "항목"}</span>
            </div>
            <div className="timeline-ruler">
              {days.map((date) => (
                <div
                  key={toDateInput(date)}
                  data-day={date.getDay()}
                  aria-current={
                    toDateInput(date) === today ? "date" : undefined
                  }
                >
                  <span>{weekdays[date.getDay()]}</span>
                  <b>
                    {date.getDate() === 1 ? `${date.getMonth() + 1}/` : ""}
                    {date.getDate()}
                  </b>
                </div>
              ))}
            </div>
          </div>
          <div className="db-timeline-grid" aria-hidden="true">
            {days.map((date) => (
              <i
                key={toDateInput(date)}
                data-day={date.getDay()}
                data-today={toDateInput(date) === today}
              />
            ))}
          </div>
          {items.map((item) => (
            <TimelineRow
              key={JSON.stringify([
                item.id,
                dateProperty.id,
                item.from,
                item.to,
              ])}
              item={item}
              start={start}
              days={periodDays}
              showTable={showTable}
              disabled={disabled}
              onOpen={() => onOpenRecord(item.id)}
              onJump={(date) => {
                jumpTo.current = date;
                onNext(dayDistance(start, beginningOfWeek(date)));
              }}
              onChangeRange={(from, to) =>
                onUpdateRecord(item.id, dateProperty.id, rangeValue(from, to))
              }
            />
          ))}
        </div>
      </DatabaseHorizontalScrollArea>
      {!items.length && (
        <div className="timeline-empty">표시할 항목이 없습니다.</div>
      )}
    </div>
  );
}

type Range = { from: Date; to?: Date };
type Drag = {
  startX: number;
  pixelsPerDay: number;
  action: "start" | "end" | "move";
  original: Range;
  target: HTMLElement;
};

function shiftRange({ action, original }: Drag, delta: number): Range {
  const { from, to } = original;
  if (!delta) return original;
  if (action === "move")
    return { from: addDays(from, delta), to: to && addDays(to, delta) };
  if (action === "start") {
    const next = addDays(from, delta);
    const end = to ?? from;
    return next < end ? { from: next, to: end } : { from: end };
  }
  const next = addDays(to ?? from, delta);
  return { from, to: next > from ? next : undefined };
}

function TimelineRow({
  item,
  start,
  days,
  showTable,
  disabled,
  onOpen,
  onJump,
  onChangeRange,
}: {
  item: DateItem;
  start: Date;
  days: number;
  showTable: boolean;
  disabled: boolean;
  onOpen: () => void;
  onJump: (date: Date) => void;
  onChangeRange: (from: Date, to?: Date) => void;
}) {
  const [preview, setPreview] = useState<Range>();
  const drag = useRef<Drag | null>(null);
  const dragged = useRef(false);
  const { from, to } = preview ?? item;
  const fromIndex = from ? dayDistance(start, from) : -1;
  const toIndex = to ? dayDistance(start, to) : fromIndex;
  const first = Math.max(0, fromIndex);
  const last = Math.min(days - 1, toIndex);
  const visible = Boolean(from) && toIndex >= 0 && fromIndex < days;
  const label = rangeLabel(from, to);
  const barLabel = preview
    ? preview.to
      ? `${compactDate(preview.from)}–${compactDate(preview.to)}`
      : compactDate(preview.from)
    : item.content;
  const content =
    !item.content || item.title === item.content
      ? item.title
      : `${item.title} · ${item.content}`;
  const context = `${content} · ${label}`;
  const outside = from && (toIndex < 0 || fromIndex >= days);
  const jumpDate = toIndex < 0 ? (to ?? from) : from;

  function beginDrag(event: ReactPointerEvent<HTMLDivElement>) {
    dragged.current = false;
    drag.current = null;
    if (disabled || !item.from || event.button !== 0) return;
    const element = event.target as HTMLElement;
    const target = element.closest("button") ?? element;
    const action = target.classList.contains("is-start")
      ? "start"
      : target.classList.contains("is-end")
        ? "end"
        : "move";
    if (event.pointerType !== "mouse" && action === "move") return;
    const track = event.currentTarget.parentElement;
    if (!track) return;
    // Keep pointer capture on the clicked button so an ordinary click still opens it.
    target.setPointerCapture(event.pointerId);
    drag.current = {
      startX: event.clientX,
      pixelsPerDay: track.getBoundingClientRect().width / days,
      action,
      original: { from: item.from, to: item.to },
      target,
    };
  }

  function dragRange(event: ReactPointerEvent<HTMLDivElement>) {
    const gesture = drag.current;
    if (!gesture?.target.hasPointerCapture(event.pointerId) || disabled) return;
    const delta = Math.round(
      (event.clientX - gesture.startX) / gesture.pixelsPerDay,
    );
    if (delta !== 0) dragged.current = true;
    if (!dragged.current) return;
    // Dropping over a different row or outside the grid should not save a date.
    const underPointer = document.elementFromPoint(
      event.clientX,
      event.clientY,
    );
    if (
      !underPointer ||
      !event.currentTarget.parentElement?.contains(underPointer)
    )
      return;
    const result = shiftRange(gesture, delta);
    const end = result.to ?? result.from;
    if (dayDistance(start, result.from) >= days || dayDistance(start, end) < 0)
      return;
    return result;
  }

  return (
    <div className="timeline-row">
      <button
        type="button"
        className="timeline-row-label"
        inert={!showTable}
        aria-hidden={!showTable}
        onClick={onOpen}
        aria-label={`${item.title} 열기`}
        data-nodi-tooltip={context}
      >
        <span>
          <strong>{item.title}</strong>
          <small>{label}</small>
        </span>
      </button>
      <div className="timeline-track">
        {!from && (
          <button
            type="button"
            className="db-timeline-missing"
            onClick={onOpen}
          >
            {showTable
              ? disabled
                ? "항목 보기"
                : "날짜 지정"
              : `${item.title} · 날짜 없음`}
          </button>
        )}
        {outside && jumpDate && (
          <button
            type="button"
            className="db-timeline-jump"
            data-before={toIndex < 0}
            aria-label={`${item.title} 일정으로 이동`}
            onClick={() => onJump(jumpDate)}
          >
            {toIndex < 0 && <ChevronLeft size={13} />}
            <span>
              {!showTable && `${item.title} · `}
              {label}
            </span>
            {fromIndex >= days && <ChevronRight size={13} />}
          </button>
        )}
        {visible && (
          <div
            className="timeline-bar db-schedule"
            data-tone={item.color}
            style={{
              left: `${(first / days) * 100}%`,
              width: `${((last - first + 1) / days) * 100}%`,
            }}
            data-single-day={first === last}
            data-before={fromIndex < 0}
            data-after={toIndex >= days}
            data-dragging={!!preview}
            onPointerDown={beginDrag}
            onPointerMove={(event) => {
              if (drag.current) setPreview(dragRange(event));
            }}
            onPointerUp={(event) => {
              const result = dragRange(event);
              if (
                result &&
                item.from &&
                rangeValue(item.from, item.to) !==
                  rangeValue(result.from, result.to)
              )
                onChangeRange(result.from, result.to);
              setPreview(undefined);
            }}
            onLostPointerCapture={() => {
              drag.current = null;
              setPreview(undefined);
            }}
          >
            {!disabled && fromIndex >= 0 && (
              <span
                className="timeline-resize-handle is-start"
                role="separator"
                aria-orientation="vertical"
                aria-label={`${item.title} 시작일 조절`}
              />
            )}
            <button
              type="button"
              className="db-timeline-item"
              aria-label={context}
              data-nodi-tooltip={context}
              onClick={(event) => {
                if (!event.detail || !dragged.current) onOpen();
              }}
            >
              <span>{barLabel}</span>
            </button>
            {!disabled && toIndex < days && (
              <span
                className="timeline-resize-handle is-end"
                role="separator"
                aria-orientation="vertical"
                aria-label={`${item.title} 종료일 조절`}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
