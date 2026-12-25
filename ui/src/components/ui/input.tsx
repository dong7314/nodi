import { Search, X } from "lucide-react";
import {
  useRef,
  type ComponentPropsWithRef,
  type ComponentPropsWithoutRef,
  type RefObject,
} from "react";
import { IconButton } from "./button";

export function Input({
  className = "",
  appearance = "field",
  ...props
}: ComponentPropsWithRef<"input"> & { appearance?: "field" | "inline" }) {
  return (
    <input
      className={`${appearance === "inline" ? "ui-inline-input" : "ui-input"} ${className}`}
      {...props}
    />
  );
}

/** Inline controls inherit document typography; field controls use form geometry. */
export function Textarea({
  className = "",
  appearance = "field",
  ...props
}: ComponentPropsWithRef<"textarea"> & { appearance?: "field" | "inline" }) {
  return (
    <textarea
      className={`${appearance === "inline" ? "ui-inline-textarea" : "ui-textarea"} ${className}`}
      {...props}
    />
  );
}

type SearchInputProps = Omit<
  ComponentPropsWithoutRef<"input">,
  "value" | "onChange" | "type"
> & {
  inputRef?: RefObject<HTMLInputElement | null>;
  value: string;
  onValueChange: (value: string) => void;
  label: string;
  clearLabel?: string;
};

export function SearchInput({
  inputRef,
  value,
  onValueChange,
  label,
  clearLabel = `${label}어 지우기`,
  placeholder = "검색",
  className = "",
  ...inputProps
}: SearchInputProps) {
  const localRef = useRef<HTMLInputElement>(null);
  const ref = inputRef ?? localRef;
  return (
    <div className={`ui-search-input ${className}`}>
      <Search size={16} aria-hidden="true" />
      <Input
        appearance="inline"
        ref={ref}
        type="text"
        autoComplete="off"
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        aria-label={label}
        placeholder={placeholder}
        {...inputProps}
      />
      {value && (
        <IconButton
          label={clearLabel}
          size="small"
          onClick={() => {
            onValueChange("");
            ref.current?.focus({ preventScroll: true });
          }}
        >
          <X size={14} />
        </IconButton>
      )}
    </div>
  );
}
