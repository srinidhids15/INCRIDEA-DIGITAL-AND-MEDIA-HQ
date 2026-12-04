"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarDaysIcon, KanbanIcon, ListIcon, SearchIcon, XIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { SimpleSelect, type Option } from "@/components/people/simple-select";
import { PRIORITIES, STATUSES } from "@/lib/tasks/workflow";
import { BUCKET_LABEL, type DueBucket } from "@/lib/tasks/dates";

type Params = Record<string, string | undefined>;
const DUE: DueBucket[] = ["overdue", "today", "tomorrow", "week", "later", "none", "on_time", "late"];

export function TaskFilters({
  basePath,
  params,
  showScope,
  committees,
  teams,
}: {
  basePath: string;
  params: Params;
  showScope: boolean;
  committees: Option[];
  teams: (Option & { committee_id: string })[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [q, setQ] = useState(params.q ?? "");

  const go = (patch: Params) => {
    const next: Params = { ...params, ...patch };
    if (!("page" in patch)) delete next.page;
    if (!showScope) delete next.scope;
    const sp = new URLSearchParams(Object.entries(next).filter(([, v]) => v) as [string, string][]);
    start(() => router.push(`${basePath}${sp.size ? `?${sp}` : ""}`, { scroll: false }));
  };

  useEffect(() => {
    if (q === (params.q ?? "")) return;
    const t = setTimeout(() => go({ q }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- debounce only on typing
  }, [q]);

  const view = params.view ?? "table";
  const visibleTeams = teams.filter((t) => !params.committee || t.committee_id === params.committee);
  const active = ["q", "committee", "team", "status", "priority", "due"].some((k) => params[k]);

  return (
    <div className="space-y-2" aria-busy={pending}>
      <div className="flex flex-col gap-2 sm:flex-row">
        {showScope && (
          <ToggleGroup value={[params.scope ?? "all"]} onValueChange={(v) => v[0] && go({ scope: v[0] === "all" ? undefined : v[0] })} variant="outline">
            <ToggleGroupItem value="all">All</ToggleGroupItem>
            <ToggleGroupItem value="mine">Mine</ToggleGroupItem>
            <ToggleGroupItem value="review">To review</ToggleGroupItem>
          </ToggleGroup>
        )}
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && go({ q })}
            placeholder="Search tasks or assignees"
            className="pl-8"
            aria-label="Search tasks"
          />
        </div>
        <div className="flex gap-2">
          {view === "table" && (
            <SimpleSelect
              className="sm:w-40"
              value={params.sort ?? "due"}
              onValueChange={(v) => go({ sort: v === "due" ? undefined : v })}
              options={[
                { value: "due", label: "Sort: Deadline" },
                { value: "priority", label: "Sort: Priority" },
                { value: "updated", label: "Sort: Last updated" },
                { value: "title", label: "Sort: Title" },
              ]}
            />
          )}
          <ToggleGroup value={[view]} onValueChange={(v) => v[0] && go({ view: v[0] === "table" ? undefined : v[0], month: undefined })} variant="outline">
            <ToggleGroupItem value="table" aria-label="Table view"><ListIcon /></ToggleGroupItem>
            <ToggleGroupItem value="board" aria-label="Board view"><KanbanIcon /></ToggleGroupItem>
            <ToggleGroupItem value="calendar" aria-label="Calendar view"><CalendarDaysIcon /></ToggleGroupItem>
          </ToggleGroup>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
        <SimpleSelect placeholder="All committees" value={params.committee ?? ""} onValueChange={(v) => go({ committee: v || undefined, team: undefined })} options={[{ value: "", label: "All committees" }, ...committees]} />
        <SimpleSelect placeholder="All teams" value={params.team ?? ""} onValueChange={(v) => go({ team: v || undefined })} options={[{ value: "", label: "All teams" }, ...visibleTeams]} />
        <SimpleSelect placeholder="Open & done"
          value={params.status ?? ""}
          onValueChange={(v) => go({ status: v || undefined })}
          options={[{ value: "", label: "Open & done" }, { value: "all", label: "Including cancelled" }, ...STATUSES]}
        />
        <SimpleSelect placeholder="Any priority" value={params.priority ?? ""} onValueChange={(v) => go({ priority: v || undefined })} options={[{ value: "", label: "Any priority" }, ...PRIORITIES]} />
        <SimpleSelect placeholder="Any deadline" value={params.due ?? ""} onValueChange={(v) => go({ due: v || undefined })} options={[{ value: "", label: "Any deadline" }, ...DUE.map((d) => ({ value: d, label: BUCKET_LABEL[d] }))]} />
        {active && (
          <Button variant="ghost" onClick={() => { setQ(""); go({ q: undefined, committee: undefined, team: undefined, status: undefined, priority: undefined, due: undefined }); }}>
            <XIcon /> Clear
          </Button>
        )}
      </div>
    </div>
  );
}
