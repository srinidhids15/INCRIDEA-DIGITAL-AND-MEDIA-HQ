"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LayoutGridIcon, ListIcon, SearchIcon, XIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { SimpleSelect, type Option } from "@/components/people/simple-select";
import { MultiSelect, type GroupedOption } from "@/components/people/multi-select";
import { LEVELS, ACADEMIC_YEARS, yearLabel } from "@/lib/people/constants";

type Params = Record<string, string | undefined>;

export function DirectoryFilters({
  params,
  committees,
  teams,
  skillOptions,
  softwareOptions,
}: {
  params: Params;
  committees: Option[];
  teams: (Option & { committee_id: string })[];
  skillOptions: GroupedOption[];
  softwareOptions: GroupedOption[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [q, setQ] = useState(params.q ?? "");

  const go = (patch: Params) => {
    const next = { ...params, ...patch };
    if (!("page" in patch)) delete next.page;
    const sp = new URLSearchParams(Object.entries(next).filter(([, v]) => v) as [string, string][]);
    start(() => router.push(`/people${sp.size ? `?${sp}` : ""}`, { scroll: false }));
  };

  useEffect(() => {
    if (q === (params.q ?? "")) return;
    const t = setTimeout(() => go({ q }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- debounce only on typing
  }, [q]);

  const picked = (params.skills ?? "").split(",").filter(Boolean);
  const skillIds = new Set(skillOptions.map((o) => o.value));
  const pickedSkills = picked.filter((id) => skillIds.has(id));
  const pickedSoftware = picked.filter((id) => !skillIds.has(id));
  const visibleTeams = teams.filter((t) => !params.committee || t.committee_id === params.committee);
  const active = ["q", "committee", "team", "year", "skills", "level"].some((k) => params[k]) || (params.status ?? "active") !== "active";

  return (
    <div className="space-y-2" aria-busy={pending}>
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && go({ q })}
            placeholder='Search name, email, or try "advanced premiere pro editor"'
            className="pl-8"
            aria-label="Search people"
          />
        </div>
        <div className="flex gap-2">
          <SimpleSelect
            className="sm:w-40"
            value={params.sort ?? ""}
            onValueChange={(v) => go({ sort: v })}
            placeholder="Sort"
            options={[
              { value: "name", label: "Sort: Name" },
              { value: "year", label: "Sort: Year" },
              { value: "joined", label: "Sort: Joined" },
              { value: "match", label: "Sort: Best match" },
            ]}
          />
          <ToggleGroup
            value={[params.view === "cards" ? "cards" : "table"]}
            onValueChange={(v) => v[0] && go({ view: v[0] === "cards" ? "cards" : undefined, page: params.page })}
            variant="outline"
          >
            <ToggleGroupItem value="table" aria-label="Table view">
              <ListIcon />
            </ToggleGroupItem>
            <ToggleGroupItem value="cards" aria-label="Card view">
              <LayoutGridIcon />
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-8">
        <SimpleSelect
          value={params.committee ?? ""}
          onValueChange={(v) => go({ committee: v || undefined, team: undefined })}
          options={[{ value: "", label: "All committees" }, ...committees]}
          placeholder="Committee"
        />
        <SimpleSelect
          value={params.team ?? ""}
          onValueChange={(v) => go({ team: v || undefined })}
          options={[{ value: "", label: "All teams" }, ...visibleTeams]}
          placeholder="Team"
        />
        <SimpleSelect
          value={params.year ?? ""}
          onValueChange={(v) => go({ year: v || undefined })}
          options={[{ value: "", label: "Any year" }, ...ACADEMIC_YEARS.map((y) => ({ value: String(y), label: yearLabel(y) }))]}
          placeholder="Year"
        />
        <MultiSelect
          options={skillOptions}
          value={pickedSkills}
          onChange={(v) => go({ skills: [...v, ...pickedSoftware].join(",") || undefined })}
          placeholder="Skills"
        />
        <MultiSelect
          options={softwareOptions}
          value={pickedSoftware}
          onChange={(v) => go({ skills: [...pickedSkills, ...v].join(",") || undefined })}
          placeholder="Software"
        />
        <SimpleSelect
          value={params.level ?? ""}
          onValueChange={(v) => go({ level: v || undefined })}
          options={[{ value: "", label: "Any level" }, ...LEVELS.map((l) => ({ value: String(l.value), label: `${l.label}+` }))]}
          placeholder="Level"
        />
        <SimpleSelect
          value={params.status ?? "active"}
          onValueChange={(v) => go({ status: v === "active" ? undefined : v })}
          options={[
            { value: "active", label: "Active" },
            { value: "inactive", label: "Inactive" },
            { value: "all", label: "Active & inactive" },
          ]}
        />
        {active && (
          <Button variant="ghost" onClick={() => { setQ(""); start(() => router.push(params.view ? `/people?view=${params.view}` : "/people")); }}>
            <XIcon /> Clear
          </Button>
        )}
      </div>
    </div>
  );
}
