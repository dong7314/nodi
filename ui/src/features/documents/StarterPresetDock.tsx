import { useMemo } from "react";
import { navigate } from "../../components/ui/button-navigation";
import { PageGlyph } from "../../components/ui/page-glyph";
import type { StarterPreset } from "../../starter-presets";
import { useTabStrip } from "../workspace/useTabStrip";

export function StarterPresetDock({
  presets,
  selectedId,
  onSelect,
  onApply,
}: {
  presets: StarterPreset[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onApply: () => void;
}) {
  const ids = useMemo(() => presets.map((preset) => preset.id), [presets]);
  const { stripRef } = useTabStrip(selectedId ?? "", "starter", ids);

  return (
    <div
      className="template-dock"
      role="group"
      aria-label="새 페이지 시작 프리셋"
    >
      <button
        className="dock-start-button"
        type="button"
        disabled={!selectedId}
        onClick={onApply}
      >
        시작하기
      </button>
      <span className="dock-separator" aria-hidden="true" />
      <div className="dock-preset-strip" ref={stripRef} onKeyDown={navigate}>
        <div className="dock-preset-list">
          {presets.map((preset) => (
            <button
              className="dock-preset-button"
              type="button"
              key={preset.id}
              data-active={selectedId === preset.id}
              aria-pressed={selectedId === preset.id}
              data-tooltip-overflow
              onClick={() => onSelect(preset.id)}
            >
              <PageGlyph icon={preset.icon} size={16} />
              <span data-tooltip-label>{preset.name}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
