import { useLayoutEffect, useMemo } from "react";
import { navigate } from "../../components/ui/button-navigation";
import { PageGlyph } from "../../components/ui/page-glyph";
import type { StarterPreset } from "../../starter-presets";
import { blockPlainText } from "../editor/clipboard";
import { SidebarScrollOverlay } from "../workspace/SidebarScrollOverlay";
import { useTabStrip } from "../workspace/useTabStrip";
import { builtinPresets } from "./builtin-presets";

type Props = {
  presets: StarterPreset[];
  selected: StarterPreset;
  builtin: boolean;
  disabled: boolean;
  onSelect: (item: StarterPreset, builtin: boolean) => void;
};

function outline(item: StarterPreset) {
  const titles = item.blocks
    .slice(0, 30)
    .filter((block) => block?.type === "heading")
    .map((block) => blockPlainText(block).trim())
    .filter(Boolean)
    .slice(0, 3);
  if (titles.length) return titles.join(" · ");
  return item.name !== item.pageTitle ? item.pageTitle : "";
}

export function PresetList({
  presets,
  selected,
  builtin,
  disabled,
  onSelect,
}: Props) {
  const groups = useMemo(
    () => [
      {
        name: "내 프리셋",
        count: presets.length,
        items: presets,
        builtin: false,
      },
      {
        name: "기본 제공",
        count: builtinPresets.length,
        items: builtinPresets,
        builtin: true,
      },
    ],
    [presets],
  );
  const outlines = useMemo(
    () =>
      new Map(
        [...presets, ...builtinPresets].map((item) => [item, outline(item)]),
      ),
    [presets],
  );
  const ids = useMemo(
    () => groups.flatMap((group) => group.items.map((item) => item.id)),
    [groups],
  );
  const { stripRef } = useTabStrip(
    selected.id,
    builtin ? "builtin" : "personal",
    ids,
  );

  useLayoutEffect(() => {
    const list = stripRef.current;
    const item = list?.querySelector<HTMLElement>("[data-active=true]");
    if (!list || !item || list.scrollHeight <= list.clientHeight) return;
    const bounds = list.getBoundingClientRect();
    const row = item.getBoundingClientRect();
    if (row.top < bounds.top) list.scrollTop += row.top - bounds.top - 12;
    if (row.bottom > bounds.bottom)
      list.scrollTop += row.bottom - bounds.bottom + 12;
  }, [selected.id, builtin, stripRef]);

  return (
    <div className="preset-browser">
      <div
        className="preset-groups"
        role="group"
        aria-label="프리셋 분류"
        onKeyDown={navigate}
      >
        {groups.map((group) => (
          <button
            key={group.name}
            type="button"
            aria-pressed={group.builtin === builtin}
            disabled={!group.items.length || disabled}
            onClick={() => {
              if (group.builtin !== builtin)
                onSelect(group.items[0], group.builtin);
            }}
          >
            {group.name} <span>{group.count}</span>
          </button>
        ))}
      </div>
      <div className="sidebar-scroll-shell">
        <div
          className="preset-list sidebar-native-scroll"
          ref={stripRef}
          role="group"
          aria-label="프리셋 목록"
          onKeyDown={(event) =>
            navigate(
              event,
              event.key !== "ArrowLeft" && event.key !== "ArrowRight",
            )
          }
        >
          <div>
            {groups.map((group) => (
              <div
                key={group.name}
                className="preset-group"
                data-current={group.builtin === builtin}
              >
                <button
                  type="button"
                  className="preset-section"
                  disabled={!group.items.length || disabled}
                  onClick={() => onSelect(group.items[0], group.builtin)}
                >
                  {group.name} <span>{group.count}</span>
                </button>
                {!group.items.length && <p>저장한 프리셋이 없어요.</p>}
                {group.items.map((item) => {
                  const current =
                    item.id === selected.id && group.builtin === builtin;
                  const detail = outlines.get(item);
                  return (
                    <button
                      type="button"
                      className="preset-option"
                      key={item.id}
                      data-active={current}
                      disabled={disabled}
                      aria-label={item.name}
                      aria-pressed={current}
                      data-tooltip-overflow
                      onClick={() => onSelect(item, group.builtin)}
                    >
                      <PageGlyph icon={item.icon} size={23} />
                      <span>
                        <strong data-tooltip-label>{item.name}</strong>
                        {detail && <small>{detail}</small>}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
        <SidebarScrollOverlay targetRef={stripRef} compact edgeFades />
      </div>
    </div>
  );
}
