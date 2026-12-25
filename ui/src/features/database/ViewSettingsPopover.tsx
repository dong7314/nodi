import * as Popover from "@radix-ui/react-popover";
import { Copy, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
import { useState } from "react";
import { Input } from "../../components/ui/input";
import { Select } from "../../components/ui/select";
import type {
  DatabaseProperty,
  DatabaseRecord,
  DatabaseView,
} from "./database-model";
import {
  keepParentPopoverOpenForNestedSelect,
  useToolbarPopover,
} from "./DatabasePopoverContext";
import { DatabaseMenuHeader } from "./DatabaseMenu";
import { DatabaseTrash } from "./DatabaseTrash";
import { propertyTypeOptions } from "./property-options";

export function ViewSettingsPopover({
  view,
  properties,
  trash,
  disabled,
  onAddDateProperty,
  onUpdateView,
  onDuplicateView,
  onDeleteView,
  onRestoreRecord,
}: {
  view: DatabaseView;
  properties: DatabaseProperty[];
  trash: DatabaseRecord[];
  disabled: boolean;
  onAddDateProperty: (name: string) => void;
  onUpdateView: (patch: Partial<DatabaseView>) => void;
  onDuplicateView: () => void;
  onDeleteView: () => void;
  onRestoreRecord: (recordId: string) => void;
}) {
  const dateProperties = properties.filter(
    (property) => property.type === "date",
  );
  const titleProperty =
    properties.find(
      (property) => property.id === view.timelineContentPropertyId,
    ) ??
    properties.find((property) => property.type === "text") ??
    properties[0];
  const cardContentProperty = properties.find(
    (property) => property.id === view.timelineCardContentPropertyId,
  );
  const { open, onOpenChange, focusProps } = useToolbarPopover(
    `view-settings:${view.id}`,
  );
  const toggleProperty = (propertyId: string) => {
    const hidden = view.hiddenPropertyIds ?? [];
    onUpdateView({
      hiddenPropertyIds: hidden.includes(propertyId)
        ? hidden.filter((id) => id !== propertyId)
        : [...hidden, propertyId],
    });
  };
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger asChild>
        <button
          className="db-tool"
          type="button"
          disabled={disabled}
          aria-label="보기 설정"
          data-nodi-tooltip="보기 설정"
        >
          <SlidersHorizontal size={14} />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="database-settings-popover"
          side="bottom"
          align="end"
          aria-label="보기 설정"
          sideOffset={7}
          collisionPadding={12}
          onInteractOutside={keepParentPopoverOpenForNestedSelect}
          {...focusProps}
        >
          <DatabaseMenuHeader title="보기 설정" />
          <div className="db-view-fields">
            <label className="db-menu-field">
              <span>보기 이름</span>
              <Input
                appearance="inline"
                disabled={disabled}
                value={view.name}
                onChange={(event) => onUpdateView({ name: event.target.value })}
              />
            </label>
            {(view.type === "timeline" || view.type === "calendar") && (
              <div className="timeline-property-setting">
                <span>날짜 속성</span>
                {dateProperties.length > 0 ? (
                  <Select
                    ariaLabel={
                      view.type === "calendar"
                        ? "캘린더 날짜 속성"
                        : "타임라인 날짜 속성"
                    }
                    disabled={disabled}
                    value={
                      dateProperties.find((p) => p.id === view.datePropertyId)
                        ?.id ?? dateProperties[0].id
                    }
                    onValueChange={(datePropertyId) =>
                      onUpdateView({ datePropertyId })
                    }
                    options={dateProperties.map((property) => ({
                      value: property.id,
                      label: property.name || "이름 없음",
                    }))}
                  />
                ) : (
                  <DatePropertyCreator
                    disabled={disabled}
                    onAdd={onAddDateProperty}
                    compact
                  />
                )}
                {titleProperty && (
                  <>
                    <span>제목 속성</span>
                    <Select
                      ariaLabel={
                        view.type === "calendar"
                          ? "캘린더 제목 속성"
                          : "타임라인 제목 속성"
                      }
                      disabled={disabled}
                      value={titleProperty.id}
                      onValueChange={(timelineContentPropertyId) =>
                        onUpdateView({ timelineContentPropertyId })
                      }
                      options={properties.map((property) => ({
                        value: property.id,
                        label: property.name || "이름 없음",
                      }))}
                    />
                    {view.type === "timeline" && (
                      <>
                        <span>내용 속성</span>
                        <Select
                          ariaLabel="타임라인 내용 속성"
                          disabled={disabled}
                          value={cardContentProperty?.id ?? "__title__"}
                          onValueChange={(timelineCardContentPropertyId) =>
                            onUpdateView({
                              timelineCardContentPropertyId:
                                timelineCardContentPropertyId === "__title__"
                                  ? undefined
                                  : timelineCardContentPropertyId,
                            })
                          }
                          options={[
                            { value: "__title__", label: "자동" },
                            ...properties.map((property) => ({
                              value: property.id,
                              label: property.name || "이름 없음",
                            })),
                          ]}
                        />
                      </>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
          {(view.type === "table" || view.type === "board") && (
            <div className="database-property-visibility">
              <div className="db-visibility-header">
                <span>속성 표시</span>
                {properties.some((p) =>
                  view.hiddenPropertyIds?.includes(p.id),
                ) && (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onUpdateView({ hiddenPropertyIds: [] })}
                  >
                    모두 표시
                  </button>
                )}
              </div>
              {properties.length === 0 ? (
                <small>표시할 속성이 없어요.</small>
              ) : (
                properties.map((property) => {
                  const visible = !view.hiddenPropertyIds?.includes(
                    property.id,
                  );
                  return (
                    <button
                      type="button"
                      key={property.id}
                      data-nodi-tooltip=""
                      data-tooltip-overflow
                      aria-pressed={visible}
                      disabled={disabled}
                      onClick={() => toggleProperty(property.id)}
                    >
                      <span>
                        {
                          propertyTypeOptions.find(
                            (option) => option.value === property.type,
                          )?.glyph
                        }
                        <span data-tooltip-label>
                          {property.name || "이름 없음"}
                        </span>
                      </span>
                      <span
                        className="db-visibility-switch"
                        aria-hidden="true"
                      />
                    </button>
                  );
                })
              )}
            </div>
          )}
          {trash.length > 0 && (
            <DatabaseTrash
              records={trash}
              properties={properties}
              disabled={disabled}
              onRestore={onRestoreRecord}
            />
          )}
          <div className="database-view-danger-zone">
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                onDuplicateView();
                onOpenChange(false);
              }}
            >
              <Copy size={14} /> 보기 복제
            </button>
            <button
              className="delete-view-button"
              type="button"
              disabled={disabled}
              onClick={() => {
                onDeleteView();
                onOpenChange(false);
              }}
            >
              <Trash2 size={14} /> 보기 삭제
            </button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function DatePropertyCreator({
  disabled,
  onAdd,
  compact = false,
}: {
  disabled: boolean;
  onAdd: (name: string) => void;
  compact?: boolean;
}) {
  const [name, setName] = useState("날짜");
  return (
    <form
      className={`timeline-date-creator ${compact ? "is-compact" : ""}`}
      onSubmit={(event) => {
        event.preventDefault();
        onAdd(name.trim() || "날짜");
      }}
    >
      <Input
        appearance="inline"
        disabled={disabled}
        value={name}
        onChange={(event) => setName(event.target.value)}
        aria-label="새 날짜 속성 이름"
        placeholder="날짜 속성 이름"
      />
      <button type="submit" disabled={disabled}>
        <Plus size={14} /> 날짜 속성 만들기
      </button>
    </form>
  );
}
