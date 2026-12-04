"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type Option = { value: string; label: string };

/** Single select that also works inside a <form> (Base UI renders a hidden input from `name`). */
export function SimpleSelect({
  options,
  name,
  value,
  defaultValue,
  onValueChange,
  placeholder = "Select…",
  className,
  size,
  disabled,
  id,
}: {
  options: readonly Option[];
  name?: string;
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (v: string) => void;
  placeholder?: string;
  className?: string;
  size?: "sm" | "default";
  disabled?: boolean;
  id?: string;
}) {
  return (
    <Select
      items={options}
      name={name}
      value={value}
      defaultValue={defaultValue}
      onValueChange={(v) => onValueChange?.(String(v ?? ""))}
      disabled={disabled}
    >
      <SelectTrigger id={id} size={size} className={cn("w-full min-w-0", className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
