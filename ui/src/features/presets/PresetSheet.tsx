import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { Input } from "../../components/ui/input";
import { isComposingKey } from "../../ime";
import type { StarterPreset } from "../../starter-presets";
import { SidebarScrollOverlay } from "../workspace/SidebarScrollOverlay";
import type { AppTheme } from "../workspace/workspace-preferences";
import { PresetDocument, type ValidateBlocks } from "./PresetDocument";
import { IconPicker } from "./PresetPickers";

type SheetProps = {
  draft: StarterPreset;
  loadedBlocks: StarterPreset["blocks"];
  titleInput: RefObject<HTMLInputElement | null>;
  validate: RefObject<ValidateBlocks | null>;
  theme: AppTheme;
  pending: boolean;
  onInvalid: (invalid: boolean) => void;
  onChange: (next: StarterPreset) => void;
};

export function PresetSheet({
  draft,
  loadedBlocks,
  titleInput,
  validate,
  theme,
  pending,
  onInvalid,
  onChange,
}: SheetProps) {
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const focusBody = useRef<() => void>(null);

  useLayoutEffect(() => {
    scroll.current?.scrollTo(0, 0);
  }, [loadedBlocks]);

  return (
    <div className="preset-sheet" inert={pending}>
      <div ref={setToolbar} className="preset-formatting" />
      <div className="sidebar-scroll-shell">
        <div
          className="preset-editor-scroll sidebar-native-scroll"
          ref={scroll}
        >
          <div className="preset-paper">
            <div className="preset-paper-heading">
              <IconPicker
                icon={draft.icon}
                size={30}
                onChange={(icon) => onChange({ ...draft, icon })}
              />
              <Input
                ref={titleInput}
                appearance="inline"
                value={draft.pageTitle}
                aria-label="페이지 제목"
                maxLength={80}
                placeholder="페이지 제목"
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    !isComposingKey(event.nativeEvent)
                  ) {
                    event.preventDefault();
                    focusBody.current?.();
                  }
                }}
                onChange={(event) =>
                  onChange({ ...draft, pageTitle: event.target.value })
                }
              />
            </div>
            <PresetDocument
              toolbar={toolbar}
              focusBody={focusBody}
              blocks={loadedBlocks}
              theme={theme}
              onInvalid={onInvalid}
              validate={validate}
              onChange={(blocks) => onChange({ ...draft, blocks })}
            />
          </div>
        </div>
        <SidebarScrollOverlay targetRef={scroll} compact edgeFades />
      </div>
    </div>
  );
}
