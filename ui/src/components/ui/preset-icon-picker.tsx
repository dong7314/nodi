import * as Popover from "@radix-ui/react-popover";
import { useState } from "react";
import { isComposingKey } from "../../ime";
import { PAGE_ICONS } from "../../page-icons";
import { Button } from "./button";
import { navigate } from "./button-navigation";
import { PageGlyph } from "./page-glyph";
import "./preset-icon-picker.css";

// Both values render as the default document in PageGlyph.
const icons = PAGE_ICONS.filter((icon) => icon !== "✦");

export function IconPicker({
  icon,
  size = 22,
  onChange,
}: {
  icon: string;
  size?: number;
  onChange: (icon: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = icon === "✦" ? "📄" : icon;
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button
          aria-label="프리셋 아이콘"
          className="preset-icon"
          data-nodi-tooltip={open ? undefined : "아이콘 변경"}
        >
          <PageGlyph icon={icon} size={size} />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          aria-label="프리셋 아이콘 선택"
          className="preset-icon-picker"
          align="start"
          sideOffset={6}
          collisionPadding={10}
          onEscapeKeyDown={(event) => {
            if (isComposingKey(event)) event.preventDefault();
            event.stopPropagation();
          }}
          onKeyDown={(event) => navigate(event, true, 6)}
        >
          {icons.map((value) => (
            <button
              key={value}
              type="button"
              aria-label={`${value} 아이콘`}
              aria-pressed={value === selected}
              onClick={() => {
                onChange(value);
                setOpen(false);
              }}
            >
              <PageGlyph icon={value} size={20} />
            </button>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
