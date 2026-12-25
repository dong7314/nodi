import * as Popover from "@radix-ui/react-popover";
import { CalendarDays, Columns3, Plus, Table2, ChartGantt } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { Input } from "../../components/ui/input";
import { isComposingKey } from "../../ime";
import { viewNames, type DatabaseView, type ViewType } from "./database-model";
import { useDatabasePopover } from "./DatabasePopoverContext";

const viewIcons = {
  table: Table2,
  board: Columns3,
  calendar: CalendarDays,
  timeline: ChartGantt,
};
const types = Object.keys(viewNames) as ViewType[];

export function DatabaseViewTabs({
  views,
  activeViewId,
  disabled,
  onSelect,
  onRename,
  onAddView,
}: {
  views: DatabaseView[];
  activeViewId: string;
  disabled: boolean;
  onSelect: (viewId: string) => void;
  onRename: (viewId: string, name: string) => void;
  onAddView: (type: ViewType) => void;
}) {
  const [editingViewId, setEditingViewId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const scroll = useRef<HTMLDivElement>(null);
  const { open, onOpenChange } = useDatabasePopover("view-add");
  const rename = (view: DatabaseView) => {
    if (disabled) return;
    setEditingViewId(view.id);
    setEditingName(view.name);
  };
  const finishRenaming = (view: DatabaseView) => {
    const name = editingName.trim();
    if (name && name !== view.name) onRename(view.id, name);
    setEditingViewId(null);
  };
  useLayoutEffect(() => {
    const list = scroll.current;
    if (!list) return;
    const reveal = () => {
      const active = list.querySelector<HTMLElement>(
        editingViewId ? "input" : '[aria-selected="true"]',
      );
      if (!active) return;
      const rect = active.getBoundingClientRect(),
        bounds = list.getBoundingClientRect();
      // Measure in scroll coordinates so the indicator moves with the tabs.
      const left = rect.left - bounds.left + list.scrollLeft;
      list.style.setProperty("--tab-left", `${left + 4}px`);
      list.style.setProperty("--tab-width", `${Math.max(0, rect.width - 8)}px`);
      const inset = Math.min(18, Math.max(0, (bounds.width - rect.width) / 2));
      if (rect.left < bounds.left + inset) list.scrollLeft = left - inset;
      else if (rect.right > bounds.right - inset)
        list.scrollLeft = left + rect.width - bounds.width + inset;
    };
    const fade = () => {
      list.dataset.left = String(list.scrollLeft > 1);
      list.dataset.right = String(
        list.scrollWidth - list.clientWidth - list.scrollLeft > 1,
      );
    };
    const wheel = (event: WheelEvent) => {
      if (
        event.ctrlKey ||
        event.metaKey ||
        Math.abs(event.deltaY) <= Math.abs(event.deltaX) ||
        list.scrollWidth <= list.clientWidth
      )
        return;
      const factor =
        event.deltaMode === 1
          ? 16
          : event.deltaMode === 2
            ? list.clientWidth
            : 1;
      const previous = list.scrollLeft;
      list.scrollLeft += event.deltaY * factor;
      if (list.scrollLeft !== previous) event.preventDefault();
    };
    const refresh = () => {
      reveal();
      fade();
    };
    refresh();
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(refresh);
    });
    observer.observe(list);
    for (const tab of list.children) observer.observe(tab);
    list.addEventListener("scroll", fade, { passive: true });
    list.addEventListener("wheel", wheel, { passive: false });
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      list.removeEventListener("scroll", fade);
      list.removeEventListener("wheel", wheel);
    };
  }, [activeViewId, editingViewId, views]);
  return (
    <div className="db-views">
      <div
        className="db-tabs"
        role="tablist"
        aria-label="데이터베이스 보기"
        ref={scroll}
      >
        {views.map((view, index) => {
          const Icon = viewIcons[view.type] ?? Table2;
          return !disabled && editingViewId === view.id ? (
            <Input
              key={view.id}
              appearance="inline"
              className="database-tab-name-input"
              aria-label={`${view.name} 탭 이름`}
              autoFocus
              value={editingName}
              onFocus={(event) => event.currentTarget.select()}
              onChange={(event) => setEditingName(event.target.value)}
              onBlur={() => finishRenaming(view)}
              onKeyDown={(event) => {
                if (isComposingKey(event.nativeEvent)) return;
                if (event.key === "Enter" || event.key === "Escape") {
                  event.preventDefault();
                  event.stopPropagation();
                  if (event.key === "Enter") event.currentTarget.blur();
                  else setEditingViewId(null);
                }
              }}
            />
          ) : (
            <button
              key={view.id}
              type="button"
              role="tab"
              tabIndex={view.id === activeViewId ? 0 : -1}
              aria-selected={view.id === activeViewId}
              onClick={() => onSelect(view.id)}
              data-tooltip-overflow
              data-nodi-tooltip=""
              onDoubleClick={() => rename(view)}
              onKeyDown={(event) => {
                const next = {
                  ArrowLeft: index - 1,
                  ArrowRight: index + 1,
                  Home: 0,
                  End: views.length - 1,
                }[event.key];
                if (next === undefined) return;
                event.preventDefault();
                event.stopPropagation();
                const pos = (next + views.length) % views.length;
                onSelect(views[pos].id);
                (scroll.current?.children[pos] as HTMLElement)?.focus({
                  preventScroll: true,
                });
              }}
            >
              <Icon size={15} />
              <span data-tooltip-label>
                {view.name || viewNames[view.type]}
              </span>
            </button>
          );
        })}
      </div>
      {!disabled && (
        <Popover.Root open={open} onOpenChange={onOpenChange}>
          <Popover.Trigger asChild>
            <button
              className="add-view-trigger"
              type="button"
              aria-label="새 탭 추가"
              data-nodi-tooltip="보기 추가"
            >
              <Plus size={16} />
            </button>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              className="add-view-menu"
              side="bottom"
              align="start"
              sideOffset={6}
              collisionPadding={10}
            >
              <span>보기 추가</span>
              {types.map((type) => {
                const Icon = viewIcons[type];
                return (
                  <button
                    key={type}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onAddView(type);
                      onOpenChange(false);
                    }}
                  >
                    <Icon size={16} />
                    {viewNames[type]}
                  </button>
                );
              })}
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      )}
    </div>
  );
}

export function BlankDatabase({
  disabled,
  onAddView,
}: {
  disabled: boolean;
  onAddView: (type: ViewType) => void;
}) {
  return (
    <div className="db-start">
      <span>{disabled ? "표시할 보기가 없습니다." : "보기 선택"}</span>
      {!disabled && (
        <div>
          {types.map((type) => {
            const Icon = viewIcons[type];
            return (
              <button type="button" key={type} onClick={() => onAddView(type)}>
                <Icon size={17} />
                {viewNames[type]}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
