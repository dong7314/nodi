import type { ReactNode } from "react";
import { DialogCloseButton } from "./dialog-close-button";

export function SidePanelHeader({
  icon,
  title,
  count,
  actions,
  closeLabel,
  onClose,
}: {
  icon: ReactNode;
  title: string;
  count?: number;
  actions?: ReactNode;
  closeLabel: string;
  onClose: () => void;
}) {
  return (
    <header className="side-panel-header">
      <div
        className="side-panel-label"
        data-nodi-tooltip=""
        data-tooltip-overflow
      >
        {icon}
        <span data-tooltip-label>{title}</span>
        {!!count && <small>{count}</small>}
      </div>
      <div className="side-panel-actions">
        {actions}
        <DialogCloseButton label={closeLabel} onClick={onClose} />
      </div>
    </header>
  );
}
