import * as Popover from "@radix-ui/react-popover";
import { Check, Ellipsis, Plus } from "lucide-react";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { SearchInput } from "../../components/ui/input";
import { IconButton } from "../../components/ui/button";
import { isComposingKey } from "../../ime";
import { TAG_COLORS } from "../../types";
import { useDebouncedSearch } from "../search/useDebouncedSearch";
import { ChoiceEditor } from "./ChoiceEditor";
import {
  applyChoice,
  choiceKey,
  getPageChoices,
  type ChoiceChange,
  type ChoiceField,
} from "./property-choices";
import type { PageSettings, PropertyChoice } from "./page-settings";

type PickerProps = {
  trailingIcon?: ReactNode;
  field: ChoiceField;
  settings: PageSettings;
  library?: PropertyChoice[];
  onChange: (next: PageSettings) => void;
  disabled?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

const emptyLibrary: PropertyChoice[] = [];

function filterChoices(
  query: string,
  choices: PropertyChoice[],
  library: PropertyChoice[],
) {
  const term = choiceKey(query);
  const matches = (item: PropertyChoice) => choiceKey(item.name).includes(term);
  const available = choices.filter(matches);
  const suggestions = library.filter(
    (item) =>
      matches(item) &&
      !choices.some((o) => choiceKey(o.name) === choiceKey(item.name)),
  );
  const exact = [...available, ...suggestions].find(
    (item) => choiceKey(item.name) === term,
  );
  const newChoice: PropertyChoice | null =
    term && !exact
      ? {
          name: query.trim(),
          color: TAG_COLORS[choices.length % TAG_COLORS.length],
        }
      : null;
  return { term, available, suggestions, exact, newChoice };
}

function ChoiceLabel({
  field,
  item,
}: {
  field: ChoiceField;
  item: PropertyChoice;
}) {
  return (
    <span
      className={field === "tags" ? "page-choice-tag" : "page-choice-status"}
      data-tone={item.color}
    >
      <span>{item.name}</span>
    </span>
  );
}

export function PageChoiceValue({
  field,
  settings,
  library,
  compact = false,
}: Pick<PickerProps, "field" | "settings" | "library"> & {
  compact?: boolean;
}) {
  const choices = getPageChoices(settings, field, library);
  const selected =
    field === "tags" ? settings.tags : settings.status ? [settings.status] : [];
  if (!selected.length)
    return (
      <span className="choice-placeholder">
        {field === "tags" ? "태그 추가" : "상태 선택"}
      </span>
    );
  const visible = compact ? selected.slice(0, 2) : selected;
  return (
    <span className="choice-values">
      {visible.map((name) => (
        <ChoiceLabel
          key={name}
          field={field}
          item={choices.find((o) => o.name === name) ?? { name, color: "gray" }}
        />
      ))}
      {visible.length < selected.length && (
        <span className="choice-count">
          +{selected.length - visible.length}
        </span>
      )}
    </span>
  );
}

export function PageChoicePicker({
  field,
  trailingIcon,
  settings,
  library = emptyLibrary,
  disabled,
  open,
  onOpenChange,
  onChange,
}: PickerProps) {
  const [localOpen, setLocalOpen] = useState(false);
  const [query, setQuery] = useState("");
  const { search: settledQuery, pending, flush } = useDebouncedSearch(query);
  const [editing, setEditing] = useState<string | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const isOpen = (open ?? localOpen) && !disabled;
  const tags = field === "tags";
  const label = tags ? "태그" : "상태";
  const choices = useMemo(
    () => getPageChoices(settings, field, library),
    [settings, field, library],
  );
  const edited = choices.find((item) => item.name === editing);
  const selected = tags
    ? settings.tags
    : settings.status
      ? [settings.status]
      : [];
  const tagLibrary = tags ? library : emptyLibrary;
  const results = useMemo(
    () => filterChoices(settledQuery, choices, tagLibrary),
    [settledQuery, choices, tagLibrary],
  );
  const { term, available, suggestions, newChoice } = results;
  const clearSearch = () => {
    setQuery("");
    search.current?.focus({ preventScroll: true });
  };
  const changeOpen = (next: boolean) => {
    if (open === undefined) setLocalOpen(next);
    onOpenChange?.(next);
    if (!next) {
      setEditing(null);
      setQuery("");
    }
  };
  const commit = (change: ChoiceChange) => {
    onChange(applyChoice(settings, field, choices, change));
    setEditing(null);
    setQuery("");
    if (!tags && (change.type === "select" || change.type === "create"))
      changeOpen(false);
    else search.current?.focus({ preventScroll: true });
  };
  const create = (option: PropertyChoice) => commit({ type: "create", option });
  const select = (item: PropertyChoice) => {
    if (choices.includes(item)) commit({ type: "select", name: item.name });
    else create(item);
  };
  return (
    <Popover.Root open={isOpen} onOpenChange={changeOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          className="page-choice-trigger"
          disabled={disabled}
          aria-label={tags ? "태그 편집" : "페이지 상태"}
          role={tags ? undefined : "combobox"}
          aria-haspopup="dialog"
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              changeOpen(true);
            }
          }}
        >
          <PageChoiceValue
            {...{ field, settings, library }}
            compact={open !== undefined}
          />
          {trailingIcon}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className={
            "page-choice-menu " +
            (tags ? "tag-picker-menu" : "page-settings-status-menu")
          }
          side="bottom"
          align={open === undefined ? "start" : "end"}
          sideOffset={5}
          collisionPadding={12}
          aria-label={label + " 관리"}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            search.current?.focus({ preventScroll: true });
          }}
          onEscapeKeyDown={(e) => {
            if (isComposingKey(e)) {
              e.preventDefault();
              return;
            }
            if (edited) {
              e.preventDefault();
              setEditing(null);
            } else if (query) {
              e.preventDefault();
              clearSearch();
            }
          }}
          onKeyDown={(e) => {
            if (edited || isComposingKey(e.nativeEvent)) return;
            if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
            if (pending) flushSync(flush);
            const rows = Array.from(
              e.currentTarget.querySelectorAll<HTMLElement>(
                "input, [role=option], .choice-create",
              ),
            );
            const index = rows.indexOf(document.activeElement as HTMLElement);
            if (index < 0) return;
            e.preventDefault();
            rows[
              (index + (e.key === "ArrowDown" ? 1 : -1) + rows.length) %
                rows.length
            ].focus();
          }}
        >
          {edited ? (
            <ChoiceEditor
              key={edited.name}
              label={label}
              item={edited}
              options={choices}
              onCancel={() => setEditing(null)}
              onSave={(option) =>
                commit({ type: "edit", name: edited.name, option })
              }
              onRemove={() => commit({ type: "remove", name: edited.name })}
            />
          ) : (
            <>
              <SearchInput
                inputRef={search}
                clearLabel="검색어 지우기"
                autoFocus
                value={query}
                maxLength={60}
                label={label + " 검색 또는 추가"}
                placeholder={label + " 검색 또는 추가"}
                onValueChange={setQuery}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" || isComposingKey(e.nativeEvent))
                    return;
                  e.preventDefault();
                  const current = pending
                    ? filterChoices(query, choices, tagLibrary)
                    : results;
                  if (current.exact) select(current.exact);
                  else if (current.newChoice) create(current.newChoice);
                }}
              />
              <div className="choice-results" inert={pending}>
                {newChoice && (
                  <button
                    className="choice-create"
                    type="button"
                    onClick={() => create(newChoice)}
                  >
                    <ChoiceLabel field={field} item={newChoice} />
                    <span className="choice-create-action">
                      <Plus size={14} aria-hidden />
                      추가
                    </span>
                  </button>
                )}
                <div
                  role="listbox"
                  aria-label={label + " 목록"}
                  aria-multiselectable={tags}
                >
                  {available.map((item) => (
                    <div className="choice-row" key={item.name}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={selected.includes(item.name)}
                        onClick={() => select(item)}
                      >
                        <ChoiceLabel field={field} item={item} />
                        {selected.includes(item.name) && (
                          <Check size={15} aria-hidden />
                        )}
                      </button>
                      <IconButton
                        size="small"
                        label={item.name + " 수정"}
                        onClick={() => setEditing(item.name)}
                      >
                        <Ellipsis size={16} />
                      </IconButton>
                    </div>
                  ))}
                  {suggestions.length > 0 && (
                    <div role="group" aria-label="내 태그">
                      <div className="choice-heading">내 태그</div>
                      {suggestions.map((item) => (
                        <div className="choice-row" key={item.name}>
                          <button
                            type="button"
                            role="option"
                            aria-selected="false"
                            onClick={() => create(item)}
                          >
                            <ChoiceLabel field={field} item={item} />
                            <Plus size={14} aria-hidden />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                {!term && !available.length && !suggestions.length && (
                  <div className="choice-heading">
                    이름을 입력해 {label}를 추가하세요.
                  </div>
                )}
              </div>
            </>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
