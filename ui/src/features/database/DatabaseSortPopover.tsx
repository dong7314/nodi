import * as Popover from "@radix-ui/react-popover";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import type { DatabaseProperty, DatabaseView } from "./database-model";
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

export function DatabaseSortPopover({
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
    `sort:${view.id}`,
  );
  const sort = view.sort;
  const property = properties.find((p) => p.id === sort?.propertyId);
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger asChild>
        <button
          className={`db-tool ${property ? "is-active" : ""}`}
          type="button"
          disabled={disabled}
          aria-label="정렬"
          data-nodi-tooltip="정렬"
        >
          <ArrowUpDown size={16} />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="database-rule-popover"
          side="bottom"
          align="end"
          aria-label="정렬"
          sideOffset={7}
          collisionPadding={12}
          onInteractOutside={keepParentPopoverOpenForNestedSelect}
          {...focusProps}
        >
          <DatabaseMenuHeader
            title={sort ? "정렬" : "정렬 속성 선택"}
            onReset={sort ? () => onUpdateView({ sort: undefined }) : undefined}
          />
          {properties.length === 0 ? (
            <p>먼저 속성을 추가해 주세요.</p>
          ) : !property || !sort ? (
            <PropertyList
              properties={properties}
              onSelect={(field) =>
                onUpdateView({
                  sort: { propertyId: field.id, direction: "asc" },
                })
              }
            />
          ) : (
            <RuleFields>
              <RuleProperty
                rule="정렬"
                properties={properties}
                selected={property}
                onSelect={(field) =>
                  onUpdateView({ sort: { ...sort, propertyId: field.id } })
                }
              />
              <div className="db-menu-field">
                <span>방향</span>
                <div
                  className="db-sort-direction"
                  role="group"
                  aria-label="정렬 방향"
                >
                  {(["asc", "desc"] as const).map((direction) => (
                    <button
                      key={direction}
                      type="button"
                      aria-pressed={sort.direction === direction}
                      onClick={() =>
                        onUpdateView({ sort: { ...sort, direction } })
                      }
                    >
                      {direction === "asc" ? (
                        <>
                          <ArrowUp size={14} />
                          오름차순
                        </>
                      ) : (
                        <>
                          <ArrowDown size={14} />
                          내림차순
                        </>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </RuleFields>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
