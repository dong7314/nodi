import { CalendarDays, ChevronDown, CircleDashed, Tag } from "lucide-react";
import { useState } from "react";
import { DatePicker } from "../../components/ui/date-picker";
import type { TagOption } from "../../types";
import { PageChoicePicker } from "./PageChoicePicker";
import { SettingsSwitch } from "./PageAppearance";
import {
  isPropertyVisible,
  type PageProperty,
  type PageSettings,
} from "./page-settings";

const fields = [
  ["status", "상태", CircleDashed],
  ["tags", "태그", Tag],
  ["date", "날짜", CalendarDays],
] as const;

const propertyChevron = (
  <ChevronDown className="ui-select-icon" size={13} aria-hidden />
);

export function PageProperties({
  settings,
  tagOptions,
  compact,
  menu,
  onOpenChange,
  onChange,
}: {
  settings: PageSettings;
  tagOptions: TagOption[];
  compact: boolean;
  menu: PageProperty | null;
  onOpenChange: (field: PageProperty, open: boolean) => void;
  onChange: (settings: PageSettings) => void;
}) {
  const [configuring, setConfiguring] = useState(false);
  const visible = fields.filter(([field]) =>
    isPropertyVisible(settings, field),
  );
  const toggle = (field: PageProperty, show: boolean) => {
    const hidden = settings.hiddenProperties ?? [];
    onChange({
      ...settings,
      hiddenProperties: show
        ? hidden.filter((key) => key !== field)
        : [...hidden, field],
    });
  };
  return (
    <section className="setting-section" aria-labelledby="page-property-title">
      <div className="property-section-title">
        <h3 id="page-property-title">페이지 속성</h3>
        <button
          type="button"
          aria-label={
            configuring
              ? "속성 편집 완료"
              : visible.length
                ? "속성 편집"
                : "속성 추가"
          }
          aria-pressed={configuring}
          onClick={() => setConfiguring(!configuring)}
        >
          {configuring ? "완료" : visible.length ? "편집" : "속성 추가"}
        </button>
      </div>
      {configuring
        ? fields.map(([field, label, Icon]) => (
            <SettingsSwitch
              key={field}
              label={label}
              icon={<Icon aria-hidden size={16} />}
              checked={isPropertyVisible(settings, field)}
              onChange={(checked) => toggle(field, checked)}
            />
          ))
        : visible.map(([field, label, Icon]) => (
            <div
              className="page-setting-field"
              data-page-property-menu={field}
              key={field}
            >
              <span>
                <Icon size={16} aria-hidden />
                {label}
              </span>
              {field === "date" ? (
                <DatePicker
                  trailingIcon={propertyChevron}
                  restoreFocusOnClose
                  open={menu === field}
                  onOpenChange={(open) => onOpenChange(field, open)}
                  compact
                  side="bottom"
                  align="end"
                  collisionPadding={compact ? 12 : 16}
                  value={settings.date}
                  onChange={(date) => onChange({ ...settings, date })}
                  ariaLabel="페이지 날짜"
                />
              ) : (
                <PageChoicePicker
                  trailingIcon={propertyChevron}
                  field={field}
                  settings={settings}
                  onChange={onChange}
                  open={menu === field}
                  onOpenChange={(open) => onOpenChange(field, open)}
                  library={tagOptions}
                />
              )}
            </div>
          ))}
      {visible.length > 0 && !configuring && (
        <SettingsSwitch
          label="제목 아래 속성 표시"
          checked={settings.showProperties}
          onChange={(showProperties) =>
            onChange({ ...settings, showProperties })
          }
        />
      )}
    </section>
  );
}
