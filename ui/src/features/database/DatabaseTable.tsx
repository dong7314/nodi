import { Maximize2, Plus } from "lucide-react";
import { createPortal } from "react-dom";
import { ConfirmDialog } from "../../components/ui/confirm-dialog";
import { isComposingKey } from "../../ime";
import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  DATABASE_COLUMN_RESIZE_START_EVENT,
  type CellValue,
  type DatabaseProperty,
  type DatabaseRecord,
  type PropertyType,
} from "./database-model";
import { recordLabel } from "./database-view";
import { DatabaseCell } from "./DatabaseCell";
import type { DatabaseChoiceActions } from "./database-property-actions";
import { DatabaseHorizontalScrollArea } from "./DatabaseHorizontalScrollArea";
import {
  PropertyCreatorPopover,
  PropertyHeaderPopover,
} from "./PropertyPopovers";
import { RecordActions, RecordMenuItems } from "./RecordActions";

export function DatabaseTable({
  records,
  allRecords,
  properties,
  disabled,
  hasHiddenProperties,
  isFiltered,
  columnWidths,
  onColumnWidthsChange,
  onAddRecord,
  onOpenRecord,
  onAddProperty,
  onUpdateProperty,
  onRemoveProperty,
  choiceActions,
  onUpdate,
  onDuplicate,
  onDelete,
}: {
  records: DatabaseRecord[];
  allRecords: DatabaseRecord[];
  properties: DatabaseProperty[];
  disabled: boolean;
  hasHiddenProperties: boolean;
  isFiltered: boolean;
  columnWidths: Record<string, number>;
  onColumnWidthsChange: (columnWidths: Record<string, number>) => void;
  onAddRecord: () => void;
  onOpenRecord: (id: string) => void;
  onAddProperty: (name: string, type: PropertyType) => void;
  onUpdateProperty: (
    propertyId: string,
    patch: Partial<DatabaseProperty>,
  ) => void;
  onRemoveProperty: (propertyId: string) => void;
  choiceActions: DatabaseChoiceActions;
  onUpdate: (recordId: string, propertyId: string, value: CellValue) => void;
  onDuplicate: (record: DatabaseRecord) => void;
  onDelete: (record: DatabaseRecord) => void;
}) {
  const [contextMenu, setContextMenu] = useState<{
    record: DatabaseRecord;
    label: string;
    x: number;
    y: number;
  } | null>(null);
  // Keep an input mounted while its own edits change the search, filter or sort order.
  const [editing, setEditing] = useState<{ id: string; index: number } | null>(
    null,
  );
  const focused =
    editing && allRecords.find((record) => record.id === editing.id);
  let rows = records;
  if (editing && focused && records[editing.index]?.id !== focused.id) {
    rows = records.filter((record) => record.id !== focused.id);
    rows.splice(editing.index, 0, focused);
  }
  const tableRef = useRef<HTMLTableElement>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const removing = properties.find((property) => property.id === removingId);
  useEffect(() => {
    if (removingId && (disabled || !removing)) setRemovingId(null);
  }, [disabled, removingId, removing]);
  const resizeCleanupRef = useRef<(() => void) | null>(null);
  const widths = properties.map((property, index) => {
    if (columnWidths[property.id]) return columnWidths[property.id];
    if (index === 0 && property.type === "text") return 240;
    if (property.type === "checkbox") return 100;
    if (property.type === "date" || property.type === "multi_select")
      return 184;
    return 146;
  });
  const fluidTitle =
    properties[0]?.type === "text" && !columnWidths[properties[0].id];
  const fixedWidth =
    widths.reduce((sum, width) => sum + width, 0) -
    (fluidTitle ? widths[0] : 0);
  const tableWidth = `calc(${fixedWidth}px + ${fluidTitle ? "var(--db-title-width)" : "0px"} + var(--db-actions-width))`;
  const handleCellKey = (
    event: React.KeyboardEvent<HTMLTableCellElement>,
    index: number,
  ) => {
    if (
      event.key !== "Enter" ||
      !(event.target instanceof HTMLInputElement) ||
      isComposingKey(event.nativeEvent)
    )
      return;
    event.preventDefault();
    event.stopPropagation();
    const row = event.currentTarget.parentElement;
    const nextRow = event.shiftKey
      ? row?.previousElementSibling
      : row?.nextElementSibling;
    const next =
      nextRow?.children[index]?.querySelector<HTMLInputElement>("input");
    if (next) next.focus();
    else event.target.blur();
  };
  useEffect(() => {
    const closeMenu = () => setContextMenu(null);
    if (!contextMenu) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setContextMenu(null);
    };
    window.addEventListener("pointerdown", closeMenu);
    window.addEventListener("blur", closeMenu);
    window.addEventListener("keydown", escape);
    window.addEventListener("scroll", closeMenu, true);
    return () => {
      window.removeEventListener("pointerdown", closeMenu);
      window.removeEventListener("blur", closeMenu);
      window.removeEventListener("keydown", escape);
      window.removeEventListener("scroll", closeMenu, true);
    };
  }, [contextMenu]);
  useEffect(() => () => resizeCleanupRef.current?.(), []);
  const startColumnResize = (
    event: ReactPointerEvent<HTMLSpanElement>,
    propertyId: string,
  ) => {
    if (disabled) return;
    event.preventDefault();
    event.stopPropagation();
    window.dispatchEvent(new CustomEvent(DATABASE_COLUMN_RESIZE_START_EVENT));
    resizeCleanupRef.current?.();
    const measuredWidths = Object.fromEntries(
      Array.from(
        tableRef.current?.querySelectorAll<HTMLTableCellElement>(
          "th[data-property-id]",
        ) ?? [],
      ).map((header) => [
        header.dataset.propertyId ?? "",
        Math.round(header.getBoundingClientRect().width),
      ]),
    );
    const startingWidths = { ...columnWidths, ...measuredWidths };
    const startingWidth = startingWidths[propertyId];
    const index = properties.findIndex((p) => p.id === propertyId);
    const adjacent = properties[index + 1]?.id;
    const fit =
      tableRef.current &&
      tableRef.current.offsetWidth <=
        (tableRef.current.parentElement?.clientWidth ?? 0) + 1;
    const startingX = event.clientX;
    const previousCursor = document.body.style.cursor;
    const previousUserSelect = document.body.style.userSelect;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    const move = (moveEvent: PointerEvent) => {
      const rawDelta = Math.round(moveEvent.clientX - startingX);
      const width = Math.max(100, startingWidth + rawDelta);
      const next = { ...startingWidths, [propertyId]: width };
      // Preserve the width of the sticky action column even when there is spare room.
      if (adjacent && fit) {
        next[adjacent] = Math.max(
          100,
          startingWidths[adjacent] + startingWidth - width,
        );
      }
      onColumnWidthsChange(next);
    };
    const finish = () => {
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousUserSelect;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      if (resizeCleanupRef.current === finish) resizeCleanupRef.current = null;
    };
    resizeCleanupRef.current = finish;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  };
  return (
    <div
      className="database-table-section"
      data-nodi-block-selection-ignore="true"
    >
      <div className="database-table-frame">
        <DatabaseHorizontalScrollArea className="database-table-wrap">
          <table
            ref={tableRef}
            className="database-table is-resizable"
            data-readonly={disabled}
            style={{ width: tableWidth }}
          >
            <colgroup>
              {properties.map((property, index) => (
                <col
                  key={property.id}
                  style={{
                    width:
                      index === 0 && !columnWidths[property.id]
                        ? "auto"
                        : widths[index],
                  }}
                />
              ))}
              {!properties.length && <col />}
              <col style={{ width: "var(--db-actions-width)" }} />
            </colgroup>
            <thead>
              <tr>
                {properties.map((property) => (
                  <th
                    key={property.id}
                    className="database-property-column"
                    data-property-id={property.id}
                  >
                    <PropertyHeaderPopover
                      property={property}
                      disabled={disabled}
                      onUpdate={onUpdateProperty}
                      onRemove={setRemovingId}
                      onAddOption={choiceActions.add}
                      onRemoveOption={choiceActions.remove}
                    />
                    {!disabled && (
                      <span
                        className="database-column-resize-handle"
                        data-nodi-block-selection-ignore="true"
                        role="separator"
                        aria-orientation="vertical"
                        aria-label={`${property.name} 열 너비 조절`}
                        onPointerDown={(event) =>
                          startColumnResize(event, property.id)
                        }
                        onMouseDown={(event) => event.stopPropagation()}
                        onClick={(event) => event.stopPropagation()}
                      />
                    )}
                  </th>
                ))}
                {!properties.length && (
                  <th className="db-no-columns">
                    {hasHiddenProperties
                      ? "모든 속성이 숨겨져 있어요"
                      : "속성 없음"}
                  </th>
                )}
                <th className="database-table-actions-column">
                  {!disabled && (
                    <PropertyCreatorPopover
                      disabled={disabled}
                      onAdd={onAddProperty}
                    />
                  )}
                </th>
              </tr>
            </thead>
            <tbody>
              {properties.length > 0 &&
                rows.map((record, index) => {
                  const label = recordLabel(record, properties, index);
                  return (
                    <tr
                      key={record.id}
                      data-context-open={
                        contextMenu?.record.id === record.id || undefined
                      }
                      onFocus={(event) => {
                        if (
                          event.target instanceof HTMLInputElement &&
                          event.target.type !== "checkbox"
                        )
                          setEditing({ id: record.id, index });
                      }}
                      onBlur={(event) => {
                        if (event.target instanceof HTMLInputElement)
                          setEditing(null);
                      }}
                      onContextMenu={(event) => {
                        if (
                          disabled ||
                          (event.target instanceof HTMLInputElement &&
                            event.target.selectionStart !==
                              event.target.selectionEnd)
                        )
                          return;
                        event.preventDefault();
                        event.stopPropagation();
                        setContextMenu({
                          record,
                          label,
                          x: Math.max(
                            8,
                            Math.min(window.innerWidth - 184, event.clientX),
                          ),
                          y: Math.max(
                            8,
                            Math.min(window.innerHeight - 170, event.clientY),
                          ),
                        });
                      }}
                    >
                      {properties.map((property, i) => (
                        <td
                          key={property.id}
                          data-field={property.type}
                          data-empty={!record.values[property.id] || undefined}
                          onKeyDown={(e) => handleCellKey(e, i)}
                        >
                          <DatabaseCell
                            record={record}
                            property={property}
                            disabled={disabled}
                            choiceActions={choiceActions}
                            onChange={(value) =>
                              onUpdate(record.id, property.id, value)
                            }
                          />
                        </td>
                      ))}
                      <td className="database-table-actions-cell">
                        <div>
                          {disabled ? (
                            <button
                              className="db-open"
                              type="button"
                              aria-label={`${label} 열기`}
                              data-nodi-tooltip="항목 열기"
                              onClick={() => onOpenRecord(record.id)}
                            >
                              <Maximize2 size={14} />
                            </button>
                          ) : (
                            <RecordActions
                              recordId={record.id}
                              label={label}
                              onOpen={() => onOpenRecord(record.id)}
                              onDuplicate={() => onDuplicate(record)}
                              onDelete={() => onDelete(record)}
                            />
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </DatabaseHorizontalScrollArea>
      </div>
      {!properties.length ? (
        <div className="db-empty">
          {hasHiddenProperties
            ? "보기 설정에서 표시할 속성을 선택하세요."
            : disabled
              ? "표시할 속성이 없어요."
              : "오른쪽 + 버튼으로 첫 속성을 추가하세요."}
        </div>
      ) : (
        !rows.length &&
        (isFiltered || disabled) && (
          <div className="db-empty">
            {isFiltered ? "조건에 맞는 항목이 없어요." : "항목이 없어요."}
          </div>
        )
      )}
      {properties.length > 0 && !disabled && (
        <button
          type="button"
          className="database-bottom-add"
          onClick={onAddRecord}
        >
          <Plus size={15} /> 새 행
        </button>
      )}
      {removing && !disabled && (
        <ConfirmDialog
          ariaLabel="데이터베이스 속성 삭제"
          title={`‘${removing.name || "이름 없음"}’ 속성을 삭제할까요?`}
          description="모든 보기에서 이 속성과 입력한 값이 사라져요. 삭제한 속성은 복원할 수 없어요."
          confirmLabel="삭제"
          onCancel={() => setRemovingId(null)}
          onConfirm={() => {
            setRemovingId(null);
            onRemoveProperty(removing.id);
          }}
        />
      )}
      {contextMenu &&
        !disabled &&
        createPortal(
          <div
            className="record-context-menu"
            style={{ left: contextMenu.x, top: contextMenu.y }}
            role="menu"
            onPointerDown={(event) => event.stopPropagation()}
          >
            <span>{contextMenu.label}</span>
            <RecordMenuItems
              context
              onOpen={() => {
                onOpenRecord(contextMenu.record.id);
                setContextMenu(null);
              }}
              onDuplicate={() => {
                onDuplicate(contextMenu.record);
                setContextMenu(null);
              }}
              onDelete={() => {
                onDelete(contextMenu.record);
                setContextMenu(null);
              }}
            />
          </div>,
          document.body,
        )}
    </div>
  );
}
