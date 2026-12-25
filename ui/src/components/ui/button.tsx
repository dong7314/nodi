import type { ComponentPropsWithRef, ReactNode } from "react";

type ButtonProps = ComponentPropsWithRef<"button"> & {
  variant?: "default" | "primary" | "ghost" | "danger";
  size?: "default" | "small";
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
};

export function Button({
  variant = "default",
  size = "default",
  className = "",
  type = "button",
  leadingIcon,
  trailingIcon,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`ui-button ui-button--${variant} ui-button--${size} ${className}`}
      {...props}
    >
      {leadingIcon && (
        <span className="ui-button-icon" aria-hidden="true">
          {leadingIcon}
        </span>
      )}
      {leadingIcon || trailingIcon ? (
        <span className="ui-button-label">{children}</span>
      ) : (
        children
      )}
      {trailingIcon && (
        <span className="ui-button-icon" aria-hidden="true">
          {trailingIcon}
        </span>
      )}
    </button>
  );
}

export function IconButton({
  label,
  className = "",
  ...props
}: ButtonProps & { label: string }) {
  return (
    <Button
      variant="ghost"
      className={`ui-icon-button ${className}`}
      aria-label={label}
      title={label}
      {...props}
    />
  );
}
