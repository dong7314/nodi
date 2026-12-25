import * as Popover from "@radix-ui/react-popover";
import { ListFilter } from "lucide-react";
import {
  filterNeedsValue,
  getAppliedFilter,
  operators,
} from "./DatabaseConditions";
import { Input } from "../../components/ui/input";
import { Select } from "../../components/ui/select";
import type {
  DatabaseFilter,
  DatabaseProperty,
  DatabaseView,
  FilterOperator,
} from "./database-model";
import {
  DatabaseMenuHeader,
  PropertyList,
  RuleFields,
  RuleProperty,
} from "./DatabaseMenu";
import {
  keepParentPopoverOpenForNestedSelect,
  useToolbarPopover,
} from "./DatabasePopoverContext";

export function DatabaseFilterPopover({
  view,
  properties,
  disabled,
  onUpdateView,
}: {
  view: DatabaseView;
  properties: DatabaseProperty[];
  disabled: boolean;
  onUpdateView: (patch: Partial<DatabaseView>) => void;
}) {
  const { open, onOpenChange, focusProps } = useToolbarPopover(
    `filter:${view.id}`,
  );
  const filter = view.filter;
  const property = properties.find((item) => item.id === filter?.propertyId);
  const chooseProperty = (field: DatabaseProperty) => {
    const selectable = [
      "select",
      "multi_select",
      "status",
      "checkbox",
    ].includes(field.type);
    onUpdateView({
      filter: {
        propertyId: field.id,
        operator: selectable ? "equals" : "contains",
        value: field.type === "checkbox" ? "true" : "",
      },
    });
  };
  const updateFilter = (patch: Partial<DatabaseFilter>) =>
    filter && onUpdateView({ filter: { ...filter, ...patch } });
  const applied = getAppliedFilter(view, properties);
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger asChild>
        <button
          className={`db-tool ${applied ? "is-active" : ""}`}
          type="button"
          disabled={disabled}
          aria-label="필터"
          data-nodi-tooltip="필터"
        >
          <ListFilter size={16} />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="database-rule-popover"
          side="bottom"
          align="end"
          aria-label="필터"
          sideOffset={7}
          collisionPadding={12}
          onInteractOutside={keepParentPopoverOpenForNestedSelect}
          {...focusProps}
        >
          <DatabaseMenuHeader
            title={filter ? "필터" : "필터 속성 선택"}
            onReset={
              filter ? () => onUpdateView({ filter: undefined }) : undefined
            }
          />
          {properties.length === 0 ? (
            <p>먼저 속성을 추가해 주세요.</p>
          ) : !filter || !property ? (
            <PropertyList properties={properties} onSelect={chooseProperty} />
          ) : (
            <RuleFields>
              <RuleProperty
                rule="필터"
                properties={properties}
                selected={property}
                onSelect={chooseProperty}
              />
              <div className="db-menu-field">
                <span>조건</span>
                <Select
                  ariaLabel="필터 조건"
                  value={filter.operator}
                  onValueChange={(operator) =>
                    updateFilter({ operator: operator as FilterOperator })
                  }
                  options={operators}
                />
              </div>
              {filterNeedsValue(filter) && (
                <div className="db-menu-field">
                  <span>값</span>
                  {property.type === "select" ||
                  property.type === "status" ||
                  property.type === "multi_select" ? (
                    <Select
                      ariaLabel="필터 값"
                      value={filter.value}
                      onValueChange={(value) => updateFilter({ value })}
                      options={property.options.map((option) => ({
                        value: option.id,
                        label: option.name,
                        className: `tag-${option.color}`,
                      }))}
                      disabled={property.options.length === 0}
                      placeholder={
                        property.options.length ? "옵션 선택" : "옵션 없음"
                      }
                    />
                  ) : property.type === "checkbox" ? (
                    <Select
                      ariaLabel="필터 값"
                      value={filter.value}
                      onValueChange={(value) => updateFilter({ value })}
                      options={[
                        { value: "true", label: "체크됨" },
                        { value: "false", label: "체크 안 됨" },
                      ]}
                    />
                  ) : (
                    <Input
                      appearance="inline"
                      value={filter.value}
                      onChange={(event) =>
                        updateFilter({ value: event.target.value })
                      }
                      placeholder="필터 값"
                      aria-label="필터 값"
                    />
                  )}
                </div>
              )}
            </RuleFields>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
