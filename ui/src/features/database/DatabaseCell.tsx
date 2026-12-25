import * as Popover from "@radix-ui/react-popover";
import { Check } from "lucide-react";
import { DatePicker } from "../../components/ui/date-picker";
import { Input } from "../../components/ui/input";
import { Select } from "../../components/ui/select";
import type {
  CellValue,
  DatabaseProperty,
  DatabaseRecord,
} from "./database-model";
import { DatabaseChoiceCell, ChoiceValue } from "./DatabaseChoiceCell";
import type { DatabaseChoiceActions } from "./database-property-actions";
import { useDatabasePopover } from "./DatabasePopoverContext";

export function DatabaseCell({
  record,
  property,
  disabled,
  onChange,
  choiceActions,
  detail = false,
}: {
  detail?: boolean;
  choiceActions?: DatabaseChoiceActions;
  record: DatabaseRecord;
  property: DatabaseProperty;
  disabled: boolean;
  onChange: (value: CellValue) => void;
}) {
  const value = record.values[property.id];
  if (property.type === "date")
    return (
      <DatePicker
        compact={!detail}
        allowRange
        ariaLabel={`${property.name} 날짜`}
        disabled={disabled}
        value={typeof value === "string" ? value : ""}
        onChange={onChange}
      />
    );
  if (property.type === "checkbox")
    return (
      <label className="database-checkbox">
        <input
          aria-label={`${property.name} 체크`}
          disabled={disabled}
          type="checkbox"
          checked={value === true}
          onChange={(event) => onChange(event.target.checked)}
        />
        <Check size={13} />
      </label>
    );
  if (property.type === "multi_select")
    return (
      <MultiSelectCell
        detail={detail}
        recordId={detail ? "detail:" + record.id : record.id}
        property={property}
        disabled={disabled}
        value={typeof value === "string" ? value : ""}
        onChange={onChange}
      />
    );
  if (property.type === "select" || property.type === "status") {
    const current =
      property.options.find((option) => option.id === value) ??
      property.options.find((option) => option.name === value);
    if (choiceActions)
      return (
        <DatabaseChoiceCell
          property={property}
          recordId={record.id}
          value={typeof value === "string" ? value : ""}
          selected={current}
          actions={choiceActions}
          disabled={disabled}
          onChange={onChange}
        />
      );
    const options = [
      { value: "__none__", label: "선택 안 함" },
      ...property.options.map((option) => ({
        value: option.id,
        label: option.name,
        className: `tag-${option.color}`,
      })),
    ];
    const selectedValue =
      current?.id ?? (typeof value === "string" && value ? value : "__none__");
    return (
      <Select
        ariaLabel={`${property.name} 선택`}
        disabled={disabled || property.options.length === 0}
        value={selectedValue}
        className="db-choice"
        renderValue={() => (
          <ChoiceValue
            status={property.type === "status"}
            option={current}
            fallback={
              typeof value === "string" && value
                ? value
                : property.options.length
                  ? "선택"
                  : "옵션 없음"
            }
          />
        )}
        onValueChange={(nextValue) =>
          onChange(nextValue === "__none__" ? "" : nextValue)
        }
        options={options}
        placeholder={property.options.length ? "선택" : "옵션 설정 필요"}
      />
    );
  }
  const inputType =
    property.type === "number"
      ? "number"
      : property.type === "email"
        ? "email"
        : property.type === "phone"
          ? "tel"
          : property.type === "url"
            ? "url"
            : "text";
  if (detail && property.type === "text")
    return (
      <textarea
        className="db-field-text"
        rows={1}
        aria-label={`${property.name} 값`}
        disabled={disabled}
        placeholder="입력"
        value={typeof value === "string" ? value : ""}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  return (
    <Input
      appearance="inline"
      className="database-cell-input"
      data-nodi-tooltip={detail ? undefined : ""}
      data-tooltip-overflow={!detail || undefined}
      aria-label={`${property.name} 값`}
      disabled={disabled}
      type={inputType}
      value={typeof value === "string" ? value : ""}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

export function MultiSelectCell({
  recordId,
  detail = false,
  property,
  disabled,
  value,
  onChange,
}: {
  recordId: string;
  detail?: boolean;
  property: DatabaseProperty;
  disabled: boolean;
  value: string;
  onChange: (value: CellValue) => void;
}) {
  const { open, onOpenChange } = useDatabasePopover(
    `multi:${recordId}:${property.id}`,
  );
  const selectedIds = value.split(",").filter(Boolean);
  const toggle = (optionId: string) =>
    onChange(
      selectedIds.includes(optionId)
        ? selectedIds.filter((id) => id !== optionId).join(",")
        : [...selectedIds, optionId].join(","),
    );
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger asChild>
        <button
          className="database-multi-select-trigger"
          type="button"
          disabled={disabled || property.options.length === 0}
          aria-label={`${property.name} 다중 선택`}
        >
          {selectedIds.length === 0 ? (
            <span>{property.options.length ? "선택" : "옵션 없음"}</span>
          ) : (
            selectedIds.slice(0, detail ? undefined : 2).map((id) => {
              const option = property.options.find((item) => item.id === id);
              return (
                <span
                  className="page-choice-tag"
                  data-tone={option?.color}
                  key={id}
                >
                  <span>{option?.name ?? id}</span>
                </span>
              );
            })
          )}
          {!detail && selectedIds.length > 2 && (
            <small>+{selectedIds.length - 2}</small>
          )}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="database-multi-select-popover"
          side="bottom"
          align="start"
          sideOffset={4}
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          <strong>{property.name}</strong>
          {property.options.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => toggle(option.id)}
            >
              <span className={`tag-chip tag-${option.color}`}>
                {option.name}
              </span>
              <Check
                size={14}
                className={selectedIds.includes(option.id) ? "is-selected" : ""}
              />
            </button>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
