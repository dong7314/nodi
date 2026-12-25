import * as Popover from "@radix-ui/react-popover";
import { Plus, Trash2, X } from "lucide-react";
import { useRef, useState } from "react";
import { Input } from "../../components/ui/input";
import { isComposingKey } from "../../ime";
import type { DatabaseProperty, PropertyType } from "./database-model";
import { useToolbarPopover } from "./DatabasePopoverContext";
import { propertyTypeOptions } from "./property-options";

export function PropertyCreatorPopover({
  disabled,
  onAdd,
  label,
  className = "",
}: {
  disabled: boolean;
  onAdd: (name: string, type: PropertyType) => void;
  label?: string;
  className?: string;
}) {
  const { open, onOpenChange, focusProps } = useToolbarPopover(
    label ? "toolbar-property-add" : "table-property-add",
  );
  const [name, setName] = useState("");
  const [type, setType] = useState<PropertyType>("text");
  const creatingRef = useRef(false);
  const createProperty = () => {
    if (!name.trim() || creatingRef.current) return;
    creatingRef.current = true;
    onAdd(name, type);
    setName("");
    setType("text");
    onOpenChange(false);
    window.setTimeout(() => {
      creatingRef.current = false;
    }, 0);
  };
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger asChild>
        <button
          className={`database-add-property-trigger ${className}`}
          type="button"
          disabled={disabled}
          aria-label="새 속성 추가"
          data-nodi-tooltip="속성 추가"
        >
          <Plus size={16} />
          {label && <span>{label}</span>}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="database-property-popover"
          side="bottom"
          align="start"
          sideOffset={7}
          collisionPadding={10}
          {...focusProps}
        >
          <label>
            속성 이름
            <Input
              appearance="inline"
              autoFocus
              value={name}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (isComposingKey(event.nativeEvent)) return;
                if (
                  event.key === "Enter" &&
                  !event.nativeEvent.isComposing &&
                  event.nativeEvent.keyCode !== 229
                ) {
                  event.preventDefault();
                  event.stopPropagation();
                  createProperty();
                }
              }}
              placeholder="예: 마감일"
            />
          </label>
          <div>
            <span>유형 선택</span>
            <div className="property-type-grid">
              {propertyTypeOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={option.value === type ? "active" : ""}
                  aria-pressed={option.value === type}
                  onClick={() => setType(option.value)}
                >
                  <b>{option.glyph}</b>
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          <button
            className="create-property-button dialog-action"
            type="button"
            disabled={!name.trim()}
            onClick={createProperty}
          >
            속성 만들기
          </button>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function PropertyHeaderPopover({
  property,
  disabled,
  onUpdate,
  onRemove,
  onAddOption,
  onRemoveOption,
}: {
  property: DatabaseProperty;
  disabled: boolean;
  onUpdate: (propertyId: string, patch: Partial<DatabaseProperty>) => void;
  onRemove: (propertyId: string) => void;
  onAddOption: (propertyId: string, name: string) => void;
  onRemoveOption: (propertyId: string, optionId: string) => void;
}) {
  const { open, onOpenChange, focusProps } = useToolbarPopover(
    `property:${property.id}`,
  );
  const [optionName, setOptionName] = useState("");
  const type = propertyTypeOptions.find(
    (option) => option.value === property.type,
  );
  const hasOptions =
    property.type === "select" ||
    property.type === "multi_select" ||
    property.type === "status";
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger asChild>
        <button
          className="database-property-heading"
          type="button"
          disabled={disabled}
          aria-label={`${property.name || "이름 없음"} 속성 설정`}
          data-nodi-tooltip=""
          data-tooltip-overflow
        >
          <span className="database-property-glyph">{type?.glyph}</span>
          <span data-tooltip-label>{property.name || "이름 없음"}</span>
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="database-property-popover property-editor-popover"
          side="bottom"
          align="start"
          sideOffset={7}
          collisionPadding={10}
          {...focusProps}
        >
          <label>
            속성 이름
            <Input
              appearance="inline"
              value={property.name}
              disabled={disabled}
              onChange={(event) =>
                onUpdate(property.id, { name: event.target.value })
              }
              placeholder="속성 이름"
            />
          </label>
          <div>
            <span>유형 선택</span>
            <div className="property-type-grid">
              {propertyTypeOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  disabled={disabled}
                  className={option.value === property.type ? "active" : ""}
                  aria-pressed={option.value === property.type}
                  onClick={() => onUpdate(property.id, { type: option.value })}
                >
                  <b>{option.glyph}</b>
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          {hasOptions && (
            <div className="property-option-editor">
              <span>선택 옵션</span>
              <div>
                {property.options.map((option) => (
                  <span
                    className={
                      property.type === "status"
                        ? "page-choice-status"
                        : "page-choice-tag"
                    }
                    key={option.id}
                    data-tone={option.color}
                  >
                    <span>{option.name}</span>
                    <button
                      type="button"
                      disabled={disabled}
                      aria-label={`${option.name} 옵션 삭제`}
                      onClick={() => onRemoveOption(property.id, option.id)}
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!optionName.trim()) return;
                  onAddOption(property.id, optionName);
                  setOptionName("");
                }}
              >
                <Input
                  appearance="inline"
                  disabled={disabled}
                  value={optionName}
                  onChange={(event) => setOptionName(event.target.value)}
                  placeholder="옵션 이름"
                  aria-label="옵션 이름"
                />
                <button type="submit" disabled={disabled || !optionName.trim()}>
                  <Plus size={13} /> 옵션 추가
                </button>
              </form>
            </div>
          )}
          <button
            className="delete-property-button dialog-action"
            type="button"
            disabled={disabled}
            onClick={() => {
              onRemove(property.id);
              onOpenChange(false);
            }}
          >
            <Trash2 size={14} /> 속성 삭제
          </button>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
