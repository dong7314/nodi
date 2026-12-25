import { Check } from "lucide-react";
import type { PageSettings } from "./page-settings";

export function PageDisplayOptions({
  settings,
  onChange,
}: {
  settings: PageSettings;
  onChange: (settings: PageSettings) => void;
}) {
  return (
    <section
      className="setting-section page-display-options"
      aria-labelledby="display-options-title"
    >
      <h3 id="display-options-title">본문 너비</h3>
      <div
        className="width-options"
        role="group"
        aria-labelledby="display-options-title"
      >
        {[false, true].map((fullWidth) => (
          <button
            key={String(fullWidth)}
            type="button"
            aria-pressed={settings.fullWidth === fullWidth}
            onClick={() => onChange({ ...settings, fullWidth })}
          >
            <span className="layout-sample" data-wide={fullWidth} aria-hidden>
              <span>
                <i />
                <i />
                <i />
                <i />
              </span>
            </span>
            <span>{fullWidth ? "전체 너비" : "기본 너비"}</span>
            {settings.fullWidth === fullWidth && (
              <Check aria-hidden size={14} />
            )}
          </button>
        ))}
      </div>
      <div className="text-size-row">
        <span id="text-size-label">글자 크기</span>
        <div
          role="group"
          aria-labelledby="text-size-label"
          className="setting-segment"
        >
          {[true, false].map((smallText) => (
            <button
              key={String(smallText)}
              type="button"
              aria-pressed={settings.smallText === smallText}
              onClick={() => onChange({ ...settings, smallText })}
            >
              <span aria-hidden>가</span>
              {smallText ? "작게" : "기본"}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
