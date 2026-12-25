import { useDebouncedCallback, useMediaQuery } from "@mantine/hooks";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, ImagePlus, Image as ImageIcon } from "lucide-react";
import { CoverSurface } from "./CoverSurface";
import { PageGlyph } from "../../components/ui/page-glyph";
import {
  coverStyle,
  coverLabel,
  photos,
  colors,
  illustrations,
  isPhotoCover,
  isAnimatedCover,
  type CoverTheme,
} from "./covers";
import type { PageSettings, SettingsTab } from "./page-settings";
import { moveChoiceFocus } from "./choice-keys";

type SummaryProps = {
  title: string;
  settings: PageSettings;
  onTabChange: (tab: SettingsTab) => void;
};

export function AppearanceSummary({
  title,
  settings,
  onTabChange,
}: SummaryProps) {
  const hasCover = settings.cover !== "none";
  return (
    <div className="appearance-summary" data-cover={hasCover}>
      <button
        type="button"
        className="appearance-banner"
        onClick={() => onTabChange("cover")}
        aria-label={hasCover ? "커버 변경" : "커버 추가"}
      >
        <span
          className="appearance-art"
          style={coverStyle(settings.cover, true, settings.coverPosition)}
        />
        <span className="appearance-edit">
          {hasCover ? (
            <ImageIcon size={14} aria-hidden />
          ) : (
            <ImagePlus size={14} aria-hidden />
          )}
          {hasCover ? "커버 변경" : "커버 추가"}
        </span>
      </button>
      <div className="appearance-title">
        <button
          className="appearance-symbol"
          type="button"
          aria-label="아이콘 변경"
          data-nodi-tooltip="아이콘 변경"
          onClick={() => onTabChange("icon")}
        >
          <PageGlyph icon={settings.icon} size={32} />
        </button>
        <strong data-nodi-tooltip="" data-tooltip-overflow>
          <span data-tooltip-label>{title.trim() || "제목 없음"}</span>
        </strong>
      </div>
    </div>
  );
}

type SwitchProps = {
  label: string;
  icon?: React.ReactNode;
  checked: boolean;
  onChange: (value: boolean) => void;
};
export function SettingsSwitch({
  label,
  icon,
  checked,
  onChange,
}: SwitchProps) {
  return (
    <label className="setting-toggle">
      {icon}
      {label}
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.currentTarget.checked)}
      />
      <span className="toggle-track" aria-hidden />
    </label>
  );
}

type CoverPickerProps = {
  cover: CoverTheme;
  position?: number;
  onPositionChange: (position: number) => void;
  onChange: (key: CoverTheme) => void;
  showCovers: boolean;
  coverMotion: boolean;
  onCoverMotionChange: (enabled: boolean) => void;
  onShowCoversChange: (visible: boolean) => void;
};

const sections = [
  ["사진", photos, "photos"],
  ["일러스트", illustrations, "illustrations"],
  ["단색", colors, "colors"],
] as const;
type CoverGroup = (typeof sections)[number][2] | "all";

function PhotoPosition({
  position = 50,
  onPositionChange,
  onDone,
}: Pick<CoverPickerProps, "position" | "onPositionChange"> & {
  onDone: () => void;
}) {
  return (
    <div
      className="cover-position"
      onKeyDown={(event) => {
        if (
          event.key === "Escape" ||
          (event.key === "Enter" && event.target instanceof HTMLInputElement)
        ) {
          event.preventDefault();
          onDone();
        }
      }}
    >
      <label>
        위
        <input
          type="range"
          aria-label="커버 세로 위치"
          min={0}
          max={100}
          step={1}
          value={position}
          autoFocus
          onChange={(event) =>
            onPositionChange(event.currentTarget.valueAsNumber)
          }
        />
        아래
      </label>
      <button
        type="button"
        disabled={position === 50}
        onClick={() => onPositionChange(50)}
      >
        가운데
      </button>
      <button type="button" onClick={onDone}>
        완료
      </button>
    </div>
  );
}

export function CoverPicker({
  cover,
  position,
  onPositionChange,
  onChange,
  showCovers,
  coverMotion,
  onCoverMotionChange,
  onShowCoversChange,
}: CoverPickerProps) {
  const [hovered, setHovered] = useState<CoverTheme | null>(null);
  // Ignore brief passes across tiles and the gaps between them.
  const preview = useDebouncedCallback(
    (id: CoverTheme | null) => setHovered(id),
    55,
  );
  const showNow = (id: CoverTheme | null) => {
    preview.cancel();
    setHovered(id);
  };
  const [group, setGroup] = useState<CoverGroup>("all");
  const [adjusting, setAdjusting] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const current = hovered ?? (cover === "none" ? "calm-sail" : cover);
  const canAdjust = isPhotoCover(cover);
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const showMotion = isAnimatedCover(cover) && !reducedMotion;

  useEffect(() => {
    setAdjusting(false);
  }, [cover]);

  // Selecting an illustration adds a footer control. Keep the selection ring
  // visible without moving the document or scrolling the preview off screen.
  useLayoutEffect(() => {
    const catalog = list.current;
    const active = catalog?.querySelector(
      ".cover-section:not([hidden]) button[aria-pressed=true]",
    );
    if (!catalog || !active || catalog.scrollHeight <= catalog.clientHeight)
      return;
    const bounds = catalog.getBoundingClientRect();
    const item = active.getBoundingClientRect();
    const inset = 8;
    if (item.bottom > bounds.bottom - inset) {
      catalog.scrollTop += item.bottom - bounds.bottom + inset;
    } else if (item.top < bounds.top + inset) {
      catalog.scrollTop += item.top - bounds.top - inset;
    }
  }, [cover, group, showMotion]);

  const filter = (next: CoverGroup) => {
    setGroup(next);
    showNow(null);
    if (list.current) list.current.scrollTop = 0;
  };

  return (
    <div className="cover-picker">
      <div className="cover-picker-top">
        <div className="cover-current">
          <CoverSurface
            variant="appearance-art"
            cover={current}
            position={current === cover ? position : undefined}
          />
        </div>
        <div className="cover-caption">
          {adjusting && canAdjust ? (
            <PhotoPosition
              position={position}
              onPositionChange={onPositionChange}
              onDone={() => {
                setAdjusting(false);
                requestAnimationFrame(() =>
                  editButton.current?.focus({ preventScroll: true }),
                );
              }}
            />
          ) : (
            <>
              <span>
                {coverLabel(current)}
                {current !== cover && " 미리보기"}
              </span>
              {canAdjust && (
                <button
                  type="button"
                  ref={editButton}
                  onClick={() => {
                    showNow(null);
                    setAdjusting(true);
                  }}
                >
                  위치 조정
                </button>
              )}
              {cover !== "none" && (
                <button type="button" onClick={() => onChange("none")}>
                  커버 제거
                </button>
              )}
            </>
          )}
        </div>
        <div
          className="setting-segment cover-groups"
          role="group"
          aria-label="커버 종류"
        >
          <button
            type="button"
            aria-pressed={group === "all"}
            onClick={() => filter("all")}
          >
            전체
          </button>
          {sections.map(([label, , kind]) => (
            <button
              type="button"
              key={kind}
              aria-pressed={group === kind}
              onClick={() => filter(kind)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="cover-catalog" ref={list}>
        {sections.map(([label, options, kind]) => (
          <section
            className="cover-section"
            key={kind}
            aria-label={label}
            hidden={group !== "all" && group !== kind}
          >
            {group === "all" && <h3>{label}</h3>}
            <div
              className={`cover-choices is-${kind}`}
              onKeyDown={moveChoiceFocus}
            >
              {(Object.keys(options) as CoverTheme[]).map((id, i) => (
                <button
                  type="button"
                  key={id}
                  tabIndex={
                    id === cover || (i === 0 && !Object.hasOwn(options, cover))
                      ? 0
                      : -1
                  }
                  aria-pressed={id === cover}
                  onPointerEnter={(e) => {
                    if (e.pointerType === "mouse" && !adjusting) preview(id);
                  }}
                  onPointerLeave={() => preview(null)}
                  onFocus={(e) => {
                    if (e.currentTarget.matches(":focus-visible")) {
                      setAdjusting(false);
                      showNow(id);
                    }
                  }}
                  onBlur={() => preview(null)}
                  onClick={() => {
                    showNow(null);
                    setAdjusting(false);
                    if (!showCovers) onShowCoversChange(true);
                    if (id !== cover) onChange(id);
                  }}
                >
                  <span className="sr-only">{coverLabel(id)}</span>
                  <span
                    className="appearance-art"
                    style={coverStyle(id, true)}
                  />
                  {cover === id && <Check size={16} aria-hidden />}
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
      {showMotion && (
        <SettingsSwitch
          label="일러스트 움직임"
          checked={coverMotion}
          onChange={onCoverMotionChange}
        />
      )}
      <div className="cover-preferences">
        <SettingsSwitch
          label="이 브라우저에서 문서 커버 보기"
          checked={showCovers}
          onChange={onShowCoversChange}
        />
      </div>
    </div>
  );
}
