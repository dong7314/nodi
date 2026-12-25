import { ChevronRight } from "lucide-react";
import { useRef, useLayoutEffect, type ReactNode } from "react";
import { navigate } from "../../components/ui/button-navigation";
import { Select } from "../../components/ui/select";
import type { DatabaseProperty } from "./database-model";
import { propertyTypeOptions } from "./property-options";

export function DatabaseMenuHeader({
  title,
  onReset,
}: {
  title: string;
  onReset?: () => void;
}) {
  return (
    <header className="db-menu-header">
      <strong>{title}</strong>
      {onReset && (
        <button type="button" aria-label={`${title} 제거`} onClick={onReset}>
          초기화
        </button>
      )}
    </header>
  );
}

// Switching between the property list and the editor removes the focused button.
// Radix handles the initial open and returns focus to the original trigger.
function useRuleFocus() {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // WebKit may focus the popover itself when a button is clicked.
    const active = document.activeElement;
    if (active !== document.body && active !== ref.current?.parentElement)
      return;
    ref.current
      ?.querySelector<HTMLElement>("button:enabled, input:enabled")
      ?.focus({ preventScroll: true });
  }, []);
  return ref;
}

export function RuleFields({ children }: { children: ReactNode }) {
  const ref = useRuleFocus();
  return (
    <div ref={ref} className="database-rule-fields">
      {children}
    </div>
  );
}

export function PropertyList({
  properties,
  onSelect,
}: {
  properties: DatabaseProperty[];
  onSelect: (property: DatabaseProperty) => void;
}) {
  const ref = useRuleFocus();
  return (
    <div
      ref={ref}
      className="db-rule-properties"
      onKeyDown={(event) => navigate(event, true)}
    >
      {properties.map((property) => (
        <button
          type="button"
          key={property.id}
          data-nodi-tooltip=""
          data-tooltip-overflow
          onClick={() => onSelect(property)}
        >
          {propertyTypeOptions.find((t) => t.value === property.type)?.glyph}
          <span data-tooltip-label>{property.name || "이름 없음"}</span>
          <ChevronRight className="db-rule-next" size={14} />
        </button>
      ))}
    </div>
  );
}

export function RuleProperty({
  rule,
  properties,
  selected,
  onSelect,
}: {
  rule: "필터" | "정렬";
  properties: DatabaseProperty[];
  selected: DatabaseProperty;
  onSelect: (field: DatabaseProperty) => void;
}) {
  return (
    <div className="db-menu-field">
      <span>속성</span>
      <Select
        ariaLabel={`${rule} 속성`}
        value={selected.id}
        onValueChange={(id) => {
          const next = properties.find((p) => p.id === id);
          if (next && next !== selected) onSelect(next);
        }}
        options={properties.map((item) => ({
          value: item.id,
          label: item.name || "이름 없음",
        }))}
        renderValue={() => (
          <span className="db-rule-value">
            {
              propertyTypeOptions.find((type) => type.value === selected.type)
                ?.glyph
            }
            <span>{selected.name || "이름 없음"}</span>
          </span>
        )}
      />
    </div>
  );
}
