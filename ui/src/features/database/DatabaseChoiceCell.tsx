import * as Popover from "@radix-ui/react-popover";
import { Check, ChevronDown, Ellipsis, Plus } from "lucide-react";
import { type Ref, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { IconButton } from "../../components/ui/button";
import { SearchInput } from "../../components/ui/input";
import { isComposingKey } from "../../ime";
import { TAG_COLORS } from "../../types";
import { ChoiceEditor } from "../page-settings/ChoiceEditor";
import { choiceKey } from "../page-settings/property-choices";
import { useDebouncedSearch } from "../search/useDebouncedSearch";
import type { DatabaseOption, DatabaseProperty } from "./database-model";
import type { DatabaseChoiceActions } from "./database-property-actions";
import { useDatabasePopover } from "./DatabasePopoverContext";
import "./database-choice.css";

type ChoiceProps = {
  recordId: string;
  property: DatabaseProperty;
  value: string;
  selected?: DatabaseOption;
  actions: DatabaseChoiceActions;
  onChange: (value: string) => void;
};

export function ChoiceValue({
  status,
  option,
  fallback,
}: {
  status: boolean;
  option?: Pick<DatabaseOption, "name" | "color">;
  fallback?: string;
}) {
  return option ? (
    <span
      className={status ? "page-choice-status" : "page-choice-tag"}
      data-tone={option.color}
    >
      <span data-tooltip-label>{option.name}</span>
    </span>
  ) : (
    <span className="db-choice-empty">{fallback || "선택"}</span>
  );
}

export function DatabaseChoiceCell({
  disabled,
  ...props
}: ChoiceProps & { disabled: boolean }) {
  const { property, recordId, value, selected } = props;
  const { open, onOpenChange } = useDatabasePopover(
    `choice:${recordId}:${property.id}`,
  );
  return (
    <Popover.Root open={open && !disabled} onOpenChange={onOpenChange}>
      <Popover.Trigger asChild>
        <button
          className="shadcn-select-trigger ui-select db-choice"
          aria-label={`${property.name} 선택`}
          aria-haspopup="dialog"
          data-nodi-tooltip=""
          data-tooltip-overflow
          type="button"
          role="combobox"
          disabled={disabled}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              onOpenChange(true);
            }
          }}
        >
          <span className="ui-select-value">
            <ChoiceValue
              status={property.type === "status"}
              option={selected}
              fallback={value}
            />
          </span>
          <span aria-hidden className="ui-select-icon">
            <ChevronDown size={13} />
          </span>
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <ChoiceMenu {...props} open={open} close={() => onOpenChange(false)} />
      </Popover.Portal>
    </Popover.Root>
  );
}

// Mount search, keyboard navigation and editing state only for the open cell.
function ChoiceMenu({
  ref,
  open,
  property,
  recordId,
  value,
  selected,
  actions,
  onChange,
  close,
}: ChoiceProps & {
  ref?: Ref<HTMLDivElement>;
  open: boolean;
  close: () => void;
}) {
  const { options } = property;
  const status = property.type === "status";
  const label = status ? "상태" : "옵션";
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  // A second click can reopen the same portal before its exit animation ends.
  useLayoutEffect(() => {
    if (!open) return;
    setQuery("");
    setEditing(null);
    input.current?.focus({ preventScroll: true });
  }, [open]);
  const edited = options.find((item) => item.id === editing);
  const { search, pending, flush } = useDebouncedSearch(query);
  const term = choiceKey(search);
  const filtered = options.filter((item) =>
    choiceKey(item.name).includes(term),
  );
  const canCreate =
    term && !filtered.some((item) => choiceKey(item.name) === term);
  const choose = (id: string) => {
    onChange(id);
    close();
  };
  const submit = () => {
    const key = choiceKey(query);
    if (!key) return;
    const existing = options.find((item) => choiceKey(item.name) === key);
    if (existing) return choose(existing.id);
    actions.add(property.id, query, recordId);
    close();
  };
  const finishEdit = () => {
    setQuery("");
    setEditing(null);
  };
  return (
    <Popover.Content
      ref={ref}
      className="page-choice-menu db-choice-menu"
      inert={!open}
      aria-label={label + " 관리"}
      align="start"
      sideOffset={6}
      collisionPadding={12}
      onOpenAutoFocus={(event) => event.preventDefault()}
      onCloseAutoFocus={(event) => {
        // A second cell can already have focus while this menu fades out.
        if (document.activeElement !== document.body) event.preventDefault();
      }}
      onEscapeKeyDown={(event) => {
        if (isComposingKey(event)) event.preventDefault();
        else if (edited || query) {
          event.preventDefault();
          finishEdit();
          input.current?.focus({ preventScroll: true });
        }
      }}
      onFocus={(event) => event.stopPropagation()}
      onBlur={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        // Portalled inputs must not trigger the table's Enter-to-next-row shortcut.
        event.stopPropagation();
        if (edited || isComposingKey(event.nativeEvent)) return;
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        event.preventDefault();
        if (pending) flushSync(flush);
        const targets = Array.from(
          event.currentTarget.querySelectorAll<HTMLElement>(
            "input, [role=option], .choice-create",
          ),
        );
        const index = targets.indexOf(document.activeElement as HTMLElement);
        const step = event.key === "ArrowDown" ? 1 : -1;
        targets[(index + step + targets.length) % targets.length]?.focus();
      }}
    >
      {edited ? (
        <ChoiceEditor
          key={edited.id}
          item={edited}
          options={options}
          label={label}
          removePrompt={`‘${edited.name}’ 옵션을 삭제할까요? 모든 보기에서 해당 값이 지워져요.`}
          onCancel={finishEdit}
          onSave={(next) => {
            actions.edit(property.id, edited.id, next);
            finishEdit();
          }}
          onRemove={() => {
            actions.remove(property.id, edited.id);
            finishEdit();
          }}
        />
      ) : (
        <>
          <SearchInput
            autoFocus
            inputRef={input}
            label={label + " 검색 또는 추가"}
            placeholder={label + " 검색 또는 추가"}
            clearLabel="검색어 지우기"
            maxLength={60}
            value={query}
            onValueChange={setQuery}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || isComposingKey(event.nativeEvent))
                return;
              event.preventDefault();
              submit();
            }}
          />
          <div className="choice-results" inert={pending}>
            {canCreate && (
              <button type="button" className="choice-create" onClick={submit}>
                <ChoiceValue
                  status={status}
                  option={{
                    name: search.trim(),
                    color: TAG_COLORS[options.length % TAG_COLORS.length],
                  }}
                />
                <span className="choice-create-action">
                  <Plus size={14} /> 추가
                </span>
              </button>
            )}
            <div role="listbox" aria-label={label + " 목록"}>
              {filtered.map((item) => (
                <div key={item.id} className="choice-row">
                  <button
                    type="button"
                    role="option"
                    aria-selected={item.id === selected?.id}
                    onClick={() =>
                      choose(selected?.id === item.id ? "" : item.id)
                    }
                  >
                    <ChoiceValue status={status} option={item} />
                    {item.id === selected?.id && (
                      <Check size={15} aria-hidden />
                    )}
                  </button>
                  <IconButton
                    label={item.name + " 수정"}
                    size="small"
                    onClick={() => setEditing(item.id)}
                  >
                    <Ellipsis size={16} />
                  </IconButton>
                </div>
              ))}
              {!term && value && !selected && (
                <div className="choice-row">
                  <button
                    type="button"
                    role="option"
                    aria-selected="false"
                    onClick={() => choose("")}
                  >
                    선택 안 함
                  </button>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </Popover.Content>
  );
}
