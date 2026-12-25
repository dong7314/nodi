import * as Popover from "@radix-ui/react-popover";
import { Check } from "lucide-react";
import { useRef, type ReactNode } from "react";
import { isComposingKey } from "../../ime";
import {
  BLOCK_COLOR_OPTIONS,
  BLOCK_TRANSFORM_OPTIONS,
  type BlockSelectionActionMenu,
} from "./selection-model";
import { navigate } from "./toolbar-navigation";
import type { BlockSelectionController } from "./useBlockSelection";

type MenuProps = {
  selection: BlockSelectionController;
  editorContext: HTMLElement | null;
  kind: BlockSelectionActionMenu;
  trigger: ReactNode;
  children?: ReactNode;
};

const menuNames = {
  transform: "블록 전환",
  color: "블록 색상",
  more: "블록 작업",
};

export function BlockSelectionMenu({
  selection,
  kind,
  editorContext,
  trigger,
  children,
}: MenuProps) {
  const { blockSelectionActionMenu, setBlockSelectionActionMenu } = selection;
  const applied = useRef(false);
  const menu = useRef<HTMLDivElement>(null);
  const triggerButton = useRef<HTMLButtonElement>(null);
  return (
    <Popover.Root
      open={blockSelectionActionMenu === kind}
      onOpenChange={(open) =>
        setBlockSelectionActionMenu((current) =>
          open ? kind : current === kind ? null : current,
        )
      }
    >
      <Popover.Trigger ref={triggerButton} asChild aria-haspopup="menu">
        {trigger}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          ref={menu}
          className={`writing-kind-menu block-menu is-${kind}`}
          role="menu"
          aria-label={menuNames[kind]}
          side="top"
          sideOffset={8}
          collisionPadding={8}
          onOpenAutoFocus={(event) => {
            const active = menu.current?.querySelector<HTMLButtonElement>(
              '[aria-checked="true"]',
            );
            if (active) {
              event.preventDefault();
              active.focus();
            }
          }}
          onClickCapture={(event) => {
            applied.current =
              event.target instanceof Element &&
              !!event.target.closest('button:not([aria-haspopup="dialog"])');
          }}
          onCloseAutoFocus={(event) => {
            if (!applied.current) return;
            applied.current = false;
            event.preventDefault();
            editorContext?.focus({ preventScroll: true });
          }}
          onEscapeKeyDown={(event) => {
            if (isComposingKey(event)) {
              event.preventDefault();
              return;
            }
            // Radix normally returns focus on a timer. A second Escape can
            // arrive before that and land on the document body.
            triggerButton.current?.focus({ preventScroll: true });
          }}
          onKeyDown={(event) => navigate(event, true, kind === "color" ? 5 : 1)}
        >
          {kind === "transform" ? (
            BLOCK_TRANSFORM_OPTIONS.map((option) => {
              const active = selection.selectedTransformKey === option.key;
              return (
                <button
                  key={option.key}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  onClick={() => selection.transformSelectedBlocks(option)}
                >
                  <option.icon size={16} aria-hidden />
                  {option.type === "paragraph" ? "본문" : option.label}
                  {active && <Check size={15} aria-hidden />}
                </button>
              );
            })
          ) : kind === "color" ? (
            <ColorOptions selection={selection} />
          ) : (
            children
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function ColorOptions({ selection }: Pick<MenuProps, "selection">) {
  return (["textColor", "backgroundColor"] as const).map((property) => {
    const text = property === "textColor";
    const label = text ? "글자 색" : "배경 색";
    const selected = text
      ? selection.selectedTextColor
      : selection.selectedBackgroundColor;
    return (
      <div
        key={property}
        role="group"
        aria-label={label}
        className="block-color-group"
      >
        <span>{label}</span>
        {BLOCK_COLOR_OPTIONS.map(({ value, label: name }) => (
          <button
            key={value}
            type="button"
            role="menuitemradio"
            aria-checked={selected === value}
            aria-label={`${label} ${name}`}
            data-nodi-tooltip={name}
            onClick={() =>
              selection.colorSelectedBlocks(property, value, label)
            }
          >
            <span
              aria-hidden
              className={`block-color-swatch ${text ? "is-text" : "is-background"}`}
              data-block-color={value}
            >
              A
            </span>
          </button>
        ))}
      </div>
    );
  });
}
