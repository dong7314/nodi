import * as Dialog from "@radix-ui/react-dialog";
import { Copy, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { Input } from "../../components/ui/input";
import { Button } from "../../components/ui/button";
import { DialogCloseButton } from "../../components/ui/dialog-close-button";
import { isComposingKey } from "../../ime";
import { shortcut } from "../../keyboard-shortcuts";
import { DatabaseCell } from "./DatabaseCell";
import { timelineContentLabel } from "./database-view";
import type {
  CellValue,
  DatabaseProperty,
  DatabaseRecord,
} from "./database-model";
import { propertyTypeOptions } from "./property-options";

type Values = DatabaseRecord["values"];

export function DatabaseRecordDialog({
  record,
  initial,
  properties,
  disabled,
  databaseName,
  onClose,
  onSave,
  onDuplicate,
  onDelete,
}: {
  record?: DatabaseRecord;
  initial: Values;
  properties: DatabaseProperty[];
  databaseName: string;
  disabled: boolean;
  onClose: () => void;
  onSave: (patch: Values) => void;
  onDuplicate: (record: DatabaseRecord) => void;
  onDelete: (record: DatabaseRecord) => void;
}) {
  // Only submit edited fields. A remote change to another cell stays visible.
  type Edit = { base: CellValue | undefined; value: CellValue };
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const opener = useRef<HTMLElement | null>(null);
  const update = (id: string, value: CellValue) => {
    setEdits((changes) => {
      const next = { ...changes };
      const latest = record?.values[id];
      if (record && value === latest) delete next[id];
      else next[id] = { value, base: changes[id] ? changes[id].base : latest };
      return next;
    });
  };
  const title = properties.find((p) => p.type === "text");
  const patch = Object.fromEntries(
    Object.entries(edits).map(([key, edit]) => [key, edit.value]),
  );
  const draft = {
    id: record?.id ?? "new",
    values: { ...(record?.values ?? initial), ...patch },
  };
  const conflicts =
    record &&
    properties.filter((field) => {
      const edit = edits[field.id],
        latest = record.values[field.id];
      return edit && edit.base !== latest && edit.value !== latest;
    });
  const dirty = Object.keys(edits).length > 0;
  const save = () => {
    if (disabled || conflicts?.length) return;
    const values = record ? patch : draft.values;
    const current = Object.fromEntries(
      properties
        .filter((p) => Object.hasOwn(values, p.id))
        .map((p) => [p.id, values[p.id]]),
    );
    if (!record || Object.keys(current).length) onSave(current);
    onClose();
  };
  const closeLabel = disabled ? "닫기" : "취소";
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="db-record-overlay" />
        <Dialog.Content
          className="db-record-dialog"
          aria-describedby={undefined}
          onKeyDown={(event) => {
            if (isComposingKey(event.nativeEvent)) return;
            if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
              event.preventDefault();
              save();
            }
          }}
          onOpenAutoFocus={(event) => {
            const active = document.activeElement;
            if (
              active instanceof HTMLElement &&
              active.closest(".database-block")
            ) {
              opener.current = active;
            }
            if (disabled) return;
            const first = (
              event.target as HTMLElement
            ).querySelector<HTMLElement>(
              ".db-record-fields :is(input,textarea,button):enabled",
            );
            if (first) {
              event.preventDefault();
              first.focus({ preventScroll: true });
            }
          }}
          onCloseAutoFocus={(event) => {
            // Cards and rows share this dialog, so Radix has no single trigger to restore.
            event.preventDefault();
            if (
              document.activeElement === document.body &&
              opener.current?.isConnected
            ) {
              opener.current.focus({ preventScroll: true });
            }
          }}
          onPointerDownOutside={(event) => {
            if (dirty) event.preventDefault();
          }}
          onEscapeKeyDown={(event) => {
            if (isComposingKey(event)) event.preventDefault();
          }}
        >
          <header>
            <Dialog.Title>
              {!record ? "새 항목" : disabled ? "항목 상세" : "항목 편집"}
            </Dialog.Title>
            <span>{databaseName}</span>
            <DialogCloseButton label="항목 닫기" onClick={onClose} />
          </header>
          <div className="db-record-fields">
            {record &&
              conflicts?.map((field) => (
                <div role="alert" key={field.id} className="db-record-conflict">
                  <strong>{field.name} 값이 변경됐어요</strong>
                  <span>
                    최신 값 · {timelineContentLabel(record, field, "비어 있음")}
                  </span>
                  <div>
                    <Button
                      size="small"
                      onClick={() => {
                        const next = { ...edits };
                        delete next[field.id];
                        setEdits(next);
                      }}
                    >
                      최신 값 사용
                    </Button>
                    <Button
                      size="small"
                      onClick={() =>
                        setEdits({
                          ...edits,
                          [field.id]: {
                            ...edits[field.id],
                            base: record.values[field.id],
                          },
                        })
                      }
                    >
                      내 입력 유지
                    </Button>
                  </div>
                </div>
              ))}
            {properties.map((property, index) => (
              <div
                key={property.id}
                className="db-record-field"
                data-title={(index === 0 && property === title) || undefined}
              >
                <span>
                  {
                    propertyTypeOptions.find((t) => t.value === property.type)
                      ?.glyph
                  }
                  <span>{property.name || "이름 없음"}</span>
                </span>
                {property === title ? (
                  <Input
                    appearance="inline"
                    className="database-cell-input"
                    aria-label={`${property.name} 값`}
                    value={String(draft.values[property.id] ?? "")}
                    placeholder={
                      disabled ? "비어 있음" : `${property.name || "값"} 입력`
                    }
                    disabled={disabled}
                    onChange={(e) => update(property.id, e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !isComposingKey(e.nativeEvent)) {
                        e.preventDefault();
                        e.stopPropagation();
                        save();
                      }
                    }}
                  />
                ) : (
                  <DatabaseCell
                    detail
                    property={property}
                    record={draft}
                    disabled={disabled}
                    onChange={(value) => update(property.id, value)}
                  />
                )}
              </div>
            ))}
          </div>
          <footer>
            {record && !disabled && (
              <div>
                <Button
                  variant="ghost"
                  size="small"
                  disabled={dirty}
                  onClick={() => {
                    onDuplicate(record);
                    onClose();
                  }}
                  aria-label="항목 복제"
                  data-nodi-tooltip="항목 복제"
                >
                  <Copy size={15} />
                </Button>
                <Button
                  variant="ghost"
                  size="small"
                  disabled={dirty}
                  onClick={() => {
                    onDelete(record);
                    onClose();
                  }}
                  aria-label="항목 삭제"
                  data-nodi-tooltip="항목 삭제"
                >
                  <Trash2 size={15} />
                </Button>
              </div>
            )}
            <div className="dialog-actions">
              <Button className="dialog-action" onClick={onClose}>
                {closeLabel}
              </Button>
              {!disabled && (
                <Button
                  variant="primary"
                  className="dialog-action"
                  data-nodi-tooltip={shortcut("Enter")}
                  disabled={Boolean(conflicts?.length)}
                  onClick={save}
                >
                  {record ? "저장" : "추가"}
                </Button>
              )}
            </div>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
