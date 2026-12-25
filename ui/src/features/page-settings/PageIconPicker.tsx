import { useState, useRef, useLayoutEffect, useMemo } from "react";
import { flushSync } from "react-dom";
import { Check } from "lucide-react";
import { PageGlyph } from "../../components/ui/page-glyph";
import { SearchInput } from "../../components/ui/input";
import { PAGE_ICON_GROUPS } from "../../page-icons";
import { isComposingKey } from "../../ime";
import { useDebouncedSearch } from "../search/useDebouncedSearch";
import { lineGroups, lineIcon, inkColors } from "./line-icons";
import { moveChoiceFocus } from "./choice-keys";

const emojiGroups = PAGE_ICON_GROUPS.map(({ label, icons }) => ({
  label,
  items: icons.map(({ icon, name, keywords }) => ({
    id: icon,
    name,
    keywords: icon + " " + keywords,
  })),
}));
const symbols = lineGroups.map(({ label, items }) => ({
  label,
  items: items.map(([id, name, , keywords]) => ({
    id,
    name,
    keywords: [id, label, keywords].join(" "),
  })),
}));

function filterIcons(isSymbol: boolean, query: string) {
  const groups = isSymbol ? symbols : emojiGroups;
  const term = query.trim().toLowerCase();
  if (!term) return groups;
  const terms = term.split(/\s+/);
  return groups
    .map(({ label, items }) => ({
      label,
      items: items.filter(({ name, keywords }) => {
        const text = (name + " " + keywords).toLowerCase();
        return terms.every((word) => text.includes(word));
      }),
    }))
    .filter(({ items }) => items.length);
}

export function PageIconPicker({
  icon,
  onChange,
}: {
  icon: string;
  onChange: (value: string) => void;
}) {
  const selected = lineIcon(icon);
  const [mode, setMode] = useState(selected ? "symbol" : "emoji");
  const [ink, setInk] = useState<string>(selected?.color[0] ?? "gray");
  const [query, setQuery] = useState("");
  const { search, pending, flush } = useDebouncedSearch(query, mode);
  const scroller = useRef<HTMLDivElement>(null);
  const isSymbol = mode === "symbol";
  const value = icon === "✦" ? "📄" : icon;
  const groups = useMemo(
    () => filterIcons(isSymbol, search),
    [isSymbol, search],
  );
  useLayoutEffect(() => {
    const list = scroller.current;
    if (!list) return;
    // Returning to a long catalog should show the saved choice. Keep the
    // editor's scroll position and the search field's keyboard focus intact.
    const active = !search && list.querySelector("button[aria-pressed=true]");
    list.scrollTop = active
      ? list.scrollTop +
        active.getBoundingClientRect().top -
        list.getBoundingClientRect().top -
        (list.clientHeight - active.clientHeight) / 2
      : 0;
  }, [search, mode]);
  const keyFor = (id: string) => (isSymbol ? `line:${id}:${ink}` : id);
  return (
    <div className="icon-picker">
      <div className="icon-picker-tools">
        <div className="icon-picker-types">
          <div
            role="group"
            aria-label="아이콘 형식"
            className="setting-segment"
          >
            <button
              type="button"
              aria-pressed={!isSymbol}
              onClick={() => setMode("emoji")}
            >
              이모지
            </button>
            <button
              type="button"
              aria-pressed={isSymbol}
              onClick={() => setMode("symbol")}
            >
              심볼
            </button>
          </div>
          <button
            type="button"
            className="icon-reset"
            disabled={value === "📄"}
            onClick={() => onChange("📄")}
          >
            <PageGlyph size={15} />
            기본으로
          </button>
        </div>
        <div
          onKeyDown={(event) => {
            if (isComposingKey(event.nativeEvent)) return;
            if (event.key === "Escape" && query) {
              event.preventDefault();
              setQuery("");
            }
            if (event.key === "ArrowDown") {
              event.preventDefault();
              if (pending) flushSync(flush);
              const list = scroller.current;
              const active =
                !query.trim() &&
                list?.querySelector<HTMLButtonElement>(
                  "button[aria-pressed=true]",
                );
              (active || list?.querySelector("button"))?.focus();
            }
            if (
              event.key === "Enter" &&
              event.target instanceof HTMLInputElement &&
              query.trim()
            ) {
              event.preventDefault();
              const matches = pending ? filterIcons(isSymbol, query) : groups;
              if (pending) flush();
              if (matches.length) onChange(keyFor(matches[0].items[0].id));
            }
          }}
        >
          <SearchInput
            label="아이콘 검색"
            placeholder="아이콘 검색"
            value={query}
            onValueChange={setQuery}
          />
        </div>
        {isSymbol && (
          <div
            className="symbol-colors"
            role="group"
            aria-label="심볼 색상"
            onKeyDown={moveChoiceFocus}
          >
            {inkColors.map(([id, label, light, dark]) => (
              <button
                key={id}
                type="button"
                data-nodi-tooltip={label}
                aria-label={label}
                aria-pressed={ink === id}
                tabIndex={ink === id ? 0 : -1}
                style={
                  {
                    "--ink-light": light,
                    "--ink-dark": dark,
                  } as React.CSSProperties
                }
                onClick={() => {
                  setInk(id);
                  if (selected) onChange(`line:${selected.id}:${id}`);
                }}
              >
                {ink === id && <Check aria-hidden size={15} />}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="icon-picker-list" ref={scroller} inert={pending}>
        {!groups.length && <p role="status">검색 결과가 없습니다.</p>}
        {groups.map(({ label, items }) => {
          const hasSelection = items.some(({ id }) => keyFor(id) === value);
          return (
            <section key={label} aria-label={label}>
              <h3>{label}</h3>
              <div className="page-icon-grid" onKeyDown={moveChoiceFocus}>
                {items.map(({ id, name }, i) => {
                  const key = keyFor(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-label={name}
                      data-nodi-tooltip={name}
                      tabIndex={
                        value === key || (!hasSelection && i === 0) ? 0 : -1
                      }
                      aria-pressed={value === key}
                      onClick={() => onChange(key)}
                    >
                      <PageGlyph size={isSymbol ? 21 : 26} icon={key} />
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
