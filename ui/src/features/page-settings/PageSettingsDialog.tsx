import { type PageSettings, type SettingsTab } from "./page-settings";
import { useMediaQuery } from "@mantine/hooks";
import { useRef, type ReactNode, type RefObject } from "react";
import { Settings2, LockKeyhole, LockKeyholeOpen } from "lucide-react";
import { SidePanelHeader } from "../../components/ui/side-panel-header";
import { DialogFocus } from "../../components/ui/dialog-focus";
import { PageProperties } from "./PageProperties";
import { DEFAULT_TAG_OPTIONS, type TagOption } from "../../types";
import {
  AppearanceSummary,
  CoverPicker,
  SettingsSwitch,
} from "./PageAppearance";
import { PageIconPicker } from "./PageIconPicker";
import { PageDisplayOptions } from "./PageDisplayOptions";

import { usePageSettingsPanel } from "./usePageSettingsPanel";

const tabs = [
  ["general", "일반"],
  ["icon", "아이콘"],
  ["cover", "커버"],
] as const;

type PageSettingsPanelProps = {
  closeRef: RefObject<(() => void) | null>;
  focused: boolean;
  notice: ReactNode;
  title: string;
  canLock: boolean;
  onTabChange: (tab: SettingsTab) => void;
  compact: boolean;
  tab: SettingsTab;
  showCovers: boolean;
  coverMotion: boolean;
  onCoverMotionChange: (enabled: boolean) => void;
  onShowCoversChange: (visible: boolean) => void;
  settings: PageSettings;
  tagOptions?: TagOption[];
  onChange: (settings: PageSettings) => void;
  onClose: () => void;
};

export function PageSettingsPanel({
  closeRef,
  focused,
  notice,
  title,
  canLock,
  onTabChange,
  compact,
  tab,
  showCovers,
  coverMotion,
  onCoverMotionChange,
  onShowCoversChange,
  settings,
  tagOptions = DEFAULT_TAG_OPTIONS,
  onChange,
  onClose,
}: PageSettingsPanelProps) {
  const wide = useMediaQuery("(min-width: 1220px)", undefined, {
    getInitialValueInEffect: false,
  });
  const modal = focused || !wide;
  const { panelRef, close, closing, openPropertyMenu, changePropertyMenu } =
    usePageSettingsPanel(closeRef, onClose);
  const tabList = useRef<HTMLDivElement>(null);
  const switchTab = (next: SettingsTab) => {
    if (next !== tab) onTabChange(next);
    tabList.current
      ?.querySelector<HTMLButtonElement>(`#settings-tab-${next}`)
      ?.focus({ preventScroll: true });
  };
  const update = <Key extends keyof PageSettings>(
    key: Key,
    value: PageSettings[Key],
  ) => onChange({ ...settings, [key]: value });
  return (
    <>
      {modal && (
        <div className="page-settings-backdrop" aria-hidden onClick={close} />
      )}
      <DialogFocus closing={closing} modal={modal} initialFocusRef={panelRef}>
        <aside
          id="page-settings"
          ref={panelRef}
          tabIndex={-1}
          className="side-panel page-settings-panel"
          role="dialog"
          aria-modal={modal}
          aria-label="페이지 설정"
        >
          <SidePanelHeader
            icon={<Settings2 size={16} aria-hidden />}
            title="페이지 설정"
            closeLabel="페이지 설정 닫기"
            onClose={close}
          />
          <div
            className="settings-tabs"
            role="tablist"
            aria-label="페이지 설정 항목"
            ref={tabList}
          >
            {tabs.map(([key, label], index) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                id={`settings-tab-${key}`}
                aria-controls="settings-content"
                tabIndex={tab === key ? 0 : -1}
                onClick={() => switchTab(key)}
                onKeyDown={(event) => {
                  const step = {
                    ArrowRight: 1,
                    ArrowLeft: -1,
                    Home: -index,
                    End: tabs.length - 1 - index,
                  }[event.key];
                  if (step === undefined) return;
                  event.preventDefault();
                  switchTab(
                    tabs[(index + step + tabs.length) % tabs.length][0],
                  );
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div
            key={tab}
            id="settings-content"
            className="page-settings-scroll"
            role="tabpanel"
            aria-labelledby={`settings-tab-${tab}`}
            data-tab={tab}
          >
            {tab === "general" ? (
              <>
                <AppearanceSummary
                  title={title}
                  settings={settings}
                  onTabChange={switchTab}
                />
                <PageDisplayOptions settings={settings} onChange={onChange} />
                <PageProperties
                  settings={settings}
                  tagOptions={tagOptions}
                  compact={compact}
                  menu={openPropertyMenu}
                  onOpenChange={changePropertyMenu}
                  onChange={onChange}
                />
                {canLock && (
                  <section className="page-lock-setting">
                    <SettingsSwitch
                      label="페이지 잠금"
                      icon={
                        settings.lockPage ? (
                          <LockKeyhole size={16} />
                        ) : (
                          <LockKeyholeOpen size={16} />
                        )
                      }
                      checked={settings.lockPage}
                      onChange={(checked) => update("lockPage", checked)}
                    />
                  </section>
                )}
              </>
            ) : tab === "icon" ? (
              <PageIconPicker
                icon={settings.icon}
                onChange={(icon) => update("icon", icon)}
              />
            ) : (
              <CoverPicker
                cover={settings.cover}
                position={settings.coverPosition}
                onPositionChange={(position) =>
                  update("coverPosition", position)
                }
                onChange={(cover) =>
                  onChange({ ...settings, cover, coverPosition: undefined })
                }
                showCovers={showCovers}
                coverMotion={coverMotion}
                onCoverMotionChange={onCoverMotionChange}
                onShowCoversChange={onShowCoversChange}
              />
            )}
          </div>
          {notice}
        </aside>
      </DialogFocus>
    </>
  );
}
