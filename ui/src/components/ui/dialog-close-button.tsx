import { X } from "lucide-react";
import type { ComponentProps } from "react";
import { IconButton } from "./button";

export function DialogCloseButton({
  className = "",
  ...props
}: Omit<ComponentProps<typeof IconButton>, "children">) {
  return (
    <IconButton className={`dialog-close ${className}`} {...props}>
      <X size={17} aria-hidden />
    </IconButton>
  );
}
