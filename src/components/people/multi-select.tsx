"use client";

import { useState } from "react";
import { ChevronsUpDownIcon, CheckIcon } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type GroupedOption = { value: string; label: string; group?: string; hint?: string };

/** Searchable multi-select (popover + filter + checklist). `name` adds hidden inputs for forms. */
export function MultiSelect({
  options,
  value,
  onChange,
  placeholder = "Select…",
  name,
  className,
  single,
}: {
  options: GroupedOption[];
  value: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
  name?: string;
  className?: string;
  single?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const shown = options.filter((o) => !needle || `${o.label} ${o.hint ?? ""} ${o.group ?? ""}`.toLowerCase().includes(needle));
  const groups = [...new Set(shown.map((o) => o.group ?? ""))];
  const toggle = (v: string) => {
    if (single) {
      onChange(value.includes(v) ? [] : [v]);
      setOpen(false);
    } else onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  };
  const selected = options.filter((o) => value.includes(o.value));
  const summary =
    selected.length === 0 ? placeholder : selected.length <= 2 ? selected.map((o) => o.label).join(", ") : `${selected.length} selected`;

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQ(""); }}>
      {name && value.map((v) => <input key={v} type="hidden" name={name} value={v} />)}
      <PopoverTrigger
        render={
          <Button variant="outline" className={cn("w-full justify-between font-normal", !selected.length && "text-muted-foreground", className)} />
        }
      >
        <span className="truncate">{summary}</span>
        <ChevronsUpDownIcon className="size-4 shrink-0 opacity-50" />
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0" align="start">
        <div className="border-b p-2">
          <Input autoFocus placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} className="h-8" />
        </div>
        <div className="max-h-72 overflow-y-auto p-1" role="listbox" aria-multiselectable={!single}>
          {shown.length === 0 && <p className="p-3 text-center text-sm text-muted-foreground">No matches</p>}
          {groups.map((g) => (
            <div key={g}>
              {g && <p className="px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground">{g}</p>}
              {shown
                .filter((o) => (o.group ?? "") === g)
                .map((o) => {
                  const on = value.includes(o.value);
                  return (
                    <button
                      type="button"
                      key={o.value}
                      role="option"
                      aria-selected={on}
                      onClick={() => toggle(o.value)}
                      className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                    >
                      <span className={cn("flex size-4 items-center justify-center rounded border", on && "border-primary bg-primary text-primary-foreground")}>
                        {on && <CheckIcon className="size-3" />}
                      </span>
                      <span className="flex-1 truncate">{o.label}</span>
                    </button>
                  );
                })}
            </div>
          ))}
        </div>
        {value.length > 0 && !single && (
          <div className="border-t p-1">
            <Button variant="ghost" size="sm" className="w-full" onClick={() => onChange([])}>
              Clear selection
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
