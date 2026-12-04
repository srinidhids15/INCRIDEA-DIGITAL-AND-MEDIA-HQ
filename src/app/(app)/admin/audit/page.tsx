import Link from "next/link";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCommittees } from "@/lib/people/queries";
import { analyticsScope } from "@/lib/analytics/filters";
import { activityLabel } from "@/lib/projects/projects";
import { formatDateTime } from "@/lib/tasks/dates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CommitteeTag } from "@/components/people/badges";
import { UrlFilters } from "@/components/events/url-filters";

export const metadata: Metadata = { title: "Activity" };
export const instant = false;

const KINDS = [
  { value: "task", label: "Tasks" },
  { value: "event", label: "Events & duties" },
  { value: "project", label: "Projects" },
  { value: "asset", label: "Assets" },
  { value: "request", label: "Requests" },
];
const PAGE = 50;
const label = (a: string) => (a.startsWith("status:") ? `moved it to ${a.slice(7).replace(/_/g, " ")}` : activityLabel(a));

/** One read-only feed over the existing activity logs. Nothing here can be edited (no write policies exist). */
export default async function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  const session = await getSession();
  const raw = await searchParams;
  const params = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as Record<string, string | undefined>;
  const s = analyticsScope(session, params);
  if (!s.authorised || !s.edition) return <p className="text-sm text-muted-foreground">The activity feed is for coordinators, heads and the Super Admin.</p>;
  const supabase = await createClient();
  const kind = KINDS.some((k) => k.value === params.kind) ? params.kind : undefined;
  const before = params.before && !Number.isNaN(Date.parse(params.before)) ? params.before : undefined;
  const [{ data, error }, committees] = await Promise.all([
    supabase.rpc("activity_feed", { p_edition: s.edition, p_before: before, p_limit: PAGE * 2, p_committee: s.committee, p_kind: kind }),
    getCommittees(s.edition),
  ]);
  if (error) throw error;
  // Coordinators/heads: their committees' records (requests: either side). Super Admin: everything.
  const rows = data.filter((r) => s.isSuper || (r.committee_id && s.allowed(r.committee_id))).slice(0, PAGE);
  const actorIds = [...new Set(rows.map((r) => r.actor_id).filter((x): x is string => !!x))];
  const { data: actors } = actorIds.length ? await supabase.from("profiles").select("id, full_name, email").in("id", actorIds) : { data: [] };
  const actor = new Map((actors ?? []).map((p) => [p.id, p.full_name ?? p.email]));
  const cById = new Map(committees.map((c) => [c.id, c]));
  const href = (r: (typeof rows)[number]) =>
    r.task_id ? `/tasks/${r.task_id}` : r.request_id ? `/requests/${r.request_id}` : r.asset_id ? `/assets/${r.asset_id}` : r.project_id ? `/projects/${r.project_id}` : r.event_id ? `/events/${r.event_id}` : "#";
  const next = data.length > PAGE && rows.length ? new URLSearchParams({ ...Object.fromEntries(Object.entries(params).filter(([, v]) => v)) as Record<string, string>, before: rows.at(-1)!.at }) : null;

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Activity</h1>
        <p className="text-sm text-muted-foreground">Assignments, completions, event and duty changes, project updates, uploads, approvals and requests. Read-only.</p>
      </div>
      <UrlFilters
        basePath="/admin/audit"
        params={params}
        selects={[
          { key: "kind", placeholder: "Everything", options: KINDS },
          { key: "committee", placeholder: "All my committees", options: committees.filter((c) => s.allowed(c.id)).map((c) => ({ value: c.id, label: c.name })) },
        ]}
      />
      {rows.length === 0 ? (
        <p className="rounded-xl border p-8 text-center text-sm text-muted-foreground">No activity for these filters.</p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {rows.map((r, i) => {
            const c = r.committee_id ? cById.get(r.committee_id) : undefined;
            return (
              <li key={i} className="flex flex-col gap-1 px-3 py-2 text-sm sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <span className="font-medium">{r.actor_id ? (actor.get(r.actor_id) ?? "Someone") : "System"}</span> {label(r.action)} ·{" "}
                  <Link href={href(r)} className="hover:underline">{r.label}</Link>
                  {r.kind === "task" && r.event_id && <span className="text-muted-foreground"> · <Link href={`/events/${r.event_id}`} className="hover:underline">event</Link></span>}
                  {r.kind === "request" && r.project_id && <span className="text-muted-foreground"> · <Link href={`/projects/${r.project_id}`} className="hover:underline">project</Link></span>}
                </div>
                <div className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                  <Badge variant="outline" className="font-normal">{KINDS.find((k) => k.value === r.kind)?.label ?? r.kind}</Badge>
                  {c && <CommitteeTag name={c.short_name || c.name} color={c.color} />}
                  <time dateTime={r.at}>{formatDateTime(r.at)}</time>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {next && (
        <Button variant="outline" size="sm" nativeButton={false} render={<Link href={`/admin/audit?${next}`} />}>Older</Button>
      )}
    </div>
  );
}
