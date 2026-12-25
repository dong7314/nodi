import * as Popover from "@radix-ui/react-popover";
import { MoreHorizontal, Copy, Maximize2, Trash2 } from "lucide-react";
import { useRef } from "react";
import { navigate } from "../../components/ui/button-navigation";
import { useToolbarPopover } from "./DatabasePopoverContext";

type Actions = {
  onOpen: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
};

export function RecordMenuItems({
  onOpen,
  onDuplicate,
  onDelete,
  context = false,
}: Actions & { context?: boolean }) {
  const role = context ? "menuitem" : undefined;
  return (
    <>
      <button type="button" role={role} onClick={onOpen}>
        <Maximize2 size={15} /> 항목 열기
      </button>
      <button type="button" role={role} onClick={onDuplicate}>
        <Copy size={15} /> 행 복제
      </button>
      <button
        type="button"
        role={role}
        className="record-context-danger"
        onClick={onDelete}
      >
        <Trash2 size={15} /> 휴지통으로 이동
      </button>
    </>
  );
}

export function RecordActions({
  recordId,
  label,
  onOpen,
  onDuplicate,
  onDelete,
}: Actions & { recordId: string; label: string }) {
  const { open, onOpenChange, focusProps } = useToolbarPopover(
    `record-actions:${recordId}`,
  );
  const trigger = useRef<HTMLButtonElement>(null);
  const run = (action: () => void) => {
    // Keep a mounted return target when a portalled menu opens a dialog.
    trigger.current?.focus({ preventScroll: true });
    onOpenChange(false);
    action();
  };
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger asChild>
        <button
          ref={trigger}
          className="record-actions-trigger"
          data-nodi-tooltip="더 보기"
          type="button"
          aria-label={`${label} 더 보기`}
        >
          <MoreHorizontal size={16} />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="record-actions-menu"
          aria-label={`${label} 더 보기`}
          side="bottom"
          align="end"
          sideOffset={5}
          collisionPadding={12}
          onKeyDown={(event) => navigate(event, true)}
          {...focusProps}
        >
          <RecordMenuItems
            onOpen={() => run(onOpen)}
            onDuplicate={() => run(onDuplicate)}
            onDelete={() => run(onDelete)}
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
