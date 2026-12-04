"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarDaysIcon, CalendarRangeIcon, LayoutGridIcon, LayoutListIcon, ListIcon, SearchIcon, SunIcon, UserIcon, XIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { SimpleSelect, type Option } from "@/components/people/simple-select";

type Params = Record<string, string | undefined>;
const ICONS = { list: ListIcon, month: CalendarDaysIcon, week: CalendarRangeIcon, day: SunIcon, member: UserIcon, event: LayoutListIcon, grid: LayoutGridIcon } as const;

/**
 * Filter bar that keeps everything in the URL (shareable views): optional search, a scope toggle,
 * any number of selects and an optional view switch. The first option of each toggle is the default.
 */
export function UrlFilters({
  basePath,
  params,
  search,
  scope,
  selects = [],
  views,
  keep = [],
  dates,
}: {
  basePath: string;
  params: Params;
  search?: string;
  scope?: { key: string; options: Option[] };
  selects?: { key: string; placeholder: string; options: Option[] }[];
  views?: { key: string; options: { value: string; label: string; icon: keyof typeof ICONS }[] };
  /** Params that survive a filter change (e.g. the date being viewed). */
  keep?: string[];
  /** Optional from/to date inputs (YYYY-MM-DD params). */
  dates?: { from: string; to: string };
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [q, setQ] = useState(params.q ?? "");

  const go = (patch: Params) => {
    const next: Params = {};
    for (const k of [...keep, "q", scope?.key, views?.key, dates?.from, dates?.to, ...selects.map((s) => s.key)]) if (k && params[k]) next[k] = params[k];
    Object.assign(next, patch);
    const sp = new URLSearchParams(Object.entries(next).filter(([, v]) => v) as [string, string][]);
    start(() => router.push(`${basePath}${sp.size ? `?${sp}` : ""}`, { scroll: false }));
  };

  useEffect(() => {
    if (!search || q === (params.q ?? "")) return;
    const t = setTimeout(() => go({ q }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- debounce only on typing
  }, [q]);

  const dateKeys = dates ? [dates.from, dates.to] : [];
  const active = [...selects.map((s) => s.key), ...dateKeys].some((k) => params[k]) || !!params.q;

  return (
    <div className="space-y-2" aria-busy={pending}>
      {(scope || search || views) && (
        <div className="flex flex-col gap-2 sm:flex-row">
          {scope && (
            <ToggleGroup
              value={[params[scope.key] ?? scope.options[0]!.value]}
              onValueChange={(v) => v[0] && go({ [scope.key]: v[0] === scope.options[0]!.value ? undefined : v[0] })}
              variant="outline"
              className="flex-wrap"
            >
              {scope.options.map((o) => (
                <ToggleGroupItem key={o.value} value={o.value}>{o.label}</ToggleGroupItem>
              ))}
            </ToggleGroup>
          )}
          {search && (
            <div className="relative flex-1">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && go({ q })} placeholder={search} className="pl-8" aria-label={search} />
            </div>
          )}
          {views && (
            <ToggleGroup
              value={[params[views.key] ?? views.options[0]!.value]}
              onValueChange={(v) => v[0] && go({ [views.key]: v[0] === views.options[0]!.value ? undefined : v[0] })}
              variant="outline"
              className={search || scope ? "" : "sm:ml-auto"}
            >
              {views.options.map((o) => {
                const Icon = ICONS[o.icon];
                return (
                  <ToggleGroupItem key={o.value} value={o.value} aria-label={o.label} title={o.label}>
                    <Icon /> <span className="hidden lg:inline">{o.label}</span>
                  </ToggleGroupItem>
                );
              })}
            </ToggleGroup>
          )}
        </div>
      )}
      {(selects.length > 0 || dates) && (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
          {selects.map((s) => (
            <SimpleSelect key={s.key} placeholder={s.placeholder} value={params[s.key] ?? ""} onValueChange={(v) => go({ [s.key]: v || undefined })} options={[{ value: "", label: s.placeholder }, ...s.options]} />
          ))}
          {dateKeys.map((k, i) => (
            <Input key={k} type="date" value={params[k] ?? ""} onChange={(e) => go({ [k]: e.target.value || undefined })} aria-label={i ? "To date" : "From date"} title={i ? "On or before" : "On or after"} />
          ))}
          {active && (
            <Button variant="ghost" onClick={() => { setQ(""); go(Object.fromEntries([["q", undefined], ...[...selects.map((s) => s.key), ...dateKeys].map((k) => [k, undefined])])); }}>
              <XIcon /> Clear
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
