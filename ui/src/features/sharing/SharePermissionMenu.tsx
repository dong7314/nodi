import * as Popover from "@radix-ui/react-popover";
import { Check, ChevronDown } from "lucide-react";
import { useId, useRef } from "react";
import { navigate } from "../../components/ui/button-navigation";
import { isComposingKey } from "../../ime";
import type { SharePermission } from "../../sharing-store";
import { sharePermissionOptions } from "./share-controls";

type Props = {
  label: string;
  permission: SharePermission;
  disabled: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChange: (permission: SharePermission) => void;
};

export function SharePermissionMenu({
  label,
  permission,
  disabled,
  open,
  onOpenChange,
  onChange,
}: Props) {
  const selected = useRef<HTMLButtonElement>(null);
  const valueId = useId();
  const current = sharePermissionOptions.find(
    (item) => item.value === permission,
  );
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger
        type="button"
        className="share-permission-label"
        aria-label={label}
        aria-describedby={valueId}
        aria-haspopup="menu"
        disabled={disabled}
        onKeyDown={(event) => {
          if (isComposingKey(event.nativeEvent)) return;
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            onOpenChange(true);
          }
        }}
      >
        <span id={valueId}>{current?.label}</span>
        {!disabled && (
          <ChevronDown className="ui-select-icon" size={14} aria-hidden />
        )}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          role="menu"
          aria-label={label}
          className="share-permission-menu"
          align="end"
          sideOffset={4}
          collisionPadding={8}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            selected.current?.focus({ preventScroll: true });
          }}
          onKeyDown={(event) => navigate(event, true)}
          onEscapeKeyDown={(event) => {
            if (isComposingKey(event)) event.preventDefault();
          }}
        >
          {sharePermissionOptions.map(({ value, label }) => {
            const active = value === permission;
            return (
              <button
                key={value}
                ref={active ? selected : undefined}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onClick={() => {
                  onOpenChange(false);
                  if (!active) onChange(value);
                }}
              >
                {label}
                {active && <Check size={15} aria-hidden />}
              </button>
            );
          })}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
