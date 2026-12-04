import Link from "next/link";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCommittees, getDirectory, getTaxonomy, getTeams } from "@/lib/people/queries";
import { analyticsScope } from "@/lib/analytics/filters";
import { STATUSES } from "@/lib/tasks/workflow";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CommitteeTag } from "@/components/people/badges";
import { UrlFilters } from "@/components/events/url-filters";

export const metadata: Metadata = { title: "Analytics" };
export const instant = false;

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");
const sum = <T,>(rows: T[], f: (r: T) => number) => rows.reduce((n, r) => n + f(r), 0);

/** A single-series horizontal bar list: label, thin bar, value. Hover shows the exact figure. */
function Bars({ rows, empty = "No data for these filters." }: { rows: { label: React.ReactNode; value: number; hint?: string; href?: string }[]; empty?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="space-y-1.5">
      {rows.map((r, i) => (
        <li key={i} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-2 text-sm" title={r.hint ?? String(r.value)}>
          <span className="truncate">{r.href ? <Link href={r.href} className="hover:underline">{r.label}</Link> : r.label}</span>
          <span className="h-2 rounded-r-sm bg-muted"><span className="block h-2 rounded-r-sm bg-foreground/70" style={{ width: `${(r.value / max) * 100}%` }} /></span>
          <span className="w-10 text-right tabular-nums">{r.value}</span>
        </li>
      ))}
    </ul>
  );
}
function Stats({ items }: { items: { label: string; value: string | number; hint?: string }[] }) {
  return (
    <dl className="grid grid-cols-2 divide-x divide-y rounded-xl border sm:grid-cols-4 sm:divide-y-0">
      {items.map((s) => (
        <div key={s.label} className="p-3" title={s.hint}>
          <dt className="text-xs text-muted-foreground">{s.label}</dt>
          <dd className="mt-0.5 text-xl font-semibold tabular-nums">{s.value}</dd>
        </div>
      ))}
    </dl>
  );
}
function Block({ title, children, note }: { title: string; children: React.ReactNode; note?: string }) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-sm font-medium">{title}</h2>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
      </div>
      {children}
    </section>
  );
}

export default async function AnalyticsPage({ searchParams }: PageProps<"/analytics">) {
  const session = await getSession();
  const raw = await searchParams;
  const params = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as Record<string, string | undefined>;
  const s = analyticsScope(session, params);
  if (!s.authorised || !s.edition) return <p className="text-sm text-muted-foreground">Analytics are for coordinators, heads and the Super Admin.</p>;
  const supabase = await createClient();
  const range = { p_from: s.fromIso, p_to: s.toIso };
  const [tasksR, membersR, skillsR, eventsR, collabR, eventList, projects, editions, requests, committees, teams, people, taxonomy] = await Promise.all([
    supabase.rpc("analytics_tasks", { p_edition: s.edition, ...range, p_committee: s.committee, p_team: s.team, p_event: s.event, p_project: s.project }),
    supabase.rpc("analytics_members", { p_edition: s.edition, ...range, p_committee: s.committee, p_team: s.team }),
    supabase.rpc("analytics_skills", { p_edition: s.edition, p_committee: s.committee }),
    supabase.rpc("analytics_events", { p_edition: s.edition, ...range, p_committee: s.committee, p_event: s.event }),
    supabase.rpc("analytics_collab", { p_edition: s.edition, ...range, p_committee: s.committee }),
    supabase.from("events").select("id, name, status").eq("edition_id", s.edition).order("starts_at", { nullsFirst: false }),
    supabase.from("projects").select("id, name").eq("edition_id", s.edition).order("name"),
    supabase.from("editions").select("id, name").order("year", { ascending: false }),
    supabase.from("support_requests").select("status, from_committee_id, to_committee_id").eq("edition_id", s.edition).neq("status", "draft"),
    getCommittees(s.edition),
    getTeams(s.edition),
    getDirectory(s.edition),
    getTaxonomy(),
  ]);
  for (const r of [tasksR, membersR, skillsR, eventsR, collabR, eventList, projects, editions, requests]) if (r.error) throw r.error;
  const mine = <T extends { committee_id: string }>(rows: T[]) => rows.filter((r) => s.allowed(r.committee_id));
  const tasks = mine(tasksR.data!);
  const members = mine(membersR.data!);
  const ev = mine(eventsR.data!);
  const collab = mine(collabR.data!);
  const reqs = requests.data!.filter((r) => s.allowed(r.from_committee_id) || s.allowed(r.to_committee_id));
  const shown = committees.filter((c) => s.allowed(c.id) && (!s.committee || c.id === s.committee));
  const personName = new Map(people.map((p) => [p.id, p.full_name ?? p.email]));
  const skillName = new Map(taxonomy.skills.map((k) => [k.id, k.name]));
  const eventById = new Map(eventList.data!.map((e) => [e.id, e]));

  const total = sum(tasks.filter((t) => t.status !== "cancelled"), (t) => t.total);
  const done = sum(tasks.filter((t) => t.status === "completed" || t.status === "approved"), (t) => t.total);
  const overdue = sum(tasks, (t) => t.overdue);
  const onTime = sum(tasks, (t) => t.on_time), late = sum(tasks, (t) => t.late);
  const revisions = sum(tasks, (t) => t.revisions);
  const eventIds = new Set(ev.map((r) => r.event_id));
  const required = sum(ev, (r) => r.required), filled = sum(ev, (r) => r.filled);
  const mReq = sum(ev, (r) => r.mandatory_required), mFilled = sum(ev, (r) => r.mandatory_filled);
  const deliv = sum(ev, (r) => r.deliverables), delivDone = sum(ev, (r) => r.deliverables_done);
  const projects_ = collab.filter((c) => c.kind === "project"), assets = collab.filter((c) => c.kind === "asset");
  const projCount = (st: string[]) => sum(projects_.filter((p) => st.includes(p.status)), (p) => p.n);
  const assetCount = (st?: string[]) => sum(assets.filter((a) => !st || st.includes(a.status)), (a) => a.n);
  const byCategory = new Map<string, number>();
  for (const a of assets) byCategory.set(a.category!, (byCategory.get(a.category!) ?? 0) + a.n);
  const tag = (cid: string) => {
    const c = committees.find((x) => x.id === cid);
    return c ? <CommitteeTag name={c.short_name || c.name} color={c.color} /> : "—";
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Analytics</h1>
          <p className="text-sm text-muted-foreground">Counts from live data{s.isSuper ? "" : " for the committees you run"}. No scores or rankings: workload and contribution are context, not a league table.</p>
        </div>
        <Link href={`/reports?${new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][])}`} className="text-sm text-muted-foreground hover:text-foreground hover:underline">Reports &amp; exports</Link>
      </div>
      <UrlFilters
        basePath="/analytics"
        params={params}
        dates={{ from: "from", to: "to" }}
        selects={[
          { key: "edition", placeholder: "Active edition", options: editions.data!.map((e) => ({ value: e.id, label: e.name })) },
          { key: "committee", placeholder: "All my committees", options: committees.filter((c) => s.allowed(c.id)).map((c) => ({ value: c.id, label: c.name })) },
          { key: "team", placeholder: "All teams", options: teams.filter((t) => s.allowed(t.committee_id)).map((t) => ({ value: t.id, label: t.name })) },
          { key: "event", placeholder: "All events", options: eventList.data!.map((e) => ({ value: e.id, label: e.name })) },
          { key: "project", placeholder: "All projects", options: projects.data!.map((p) => ({ value: p.id, label: p.name })) },
        ]}
      />

      <Block title="Tasks" note="Dates filter on each task's deadline (or creation date when it has none). Team, event and project filters apply to tasks only.">
        <Stats items={[
          { label: "Total tasks", value: total },
          { label: "Completed", value: done, hint: "Approved or completed" },
          { label: "Overdue", value: overdue, hint: "Active and past the deadline" },
          { label: "Met deadline", value: pct(onTime, onTime + late), hint: `${onTime} on time, ${late} late (finished tasks with a deadline)` },
        ]} />
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">By status</p>
            <Bars rows={STATUSES.map((st) => ({ label: st.label, value: sum(tasks.filter((t) => t.status === st.value), (t) => t.total) })).filter((r) => r.value)} />
          </div>
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">Revision requests: {revisions} across {total} tasks</p>
            <Table>
              <TableHeader><TableRow><TableHead>Committee</TableHead><TableHead className="text-right">Done</TableHead><TableHead className="text-right">Overdue</TableHead><TableHead className="text-right">On time</TableHead><TableHead className="text-right">Revisions</TableHead></TableRow></TableHeader>
              <TableBody>
                {shown.map((c) => {
                  const ct = tasks.filter((t) => t.committee_id === c.id);
                  const n = sum(ct.filter((t) => t.status !== "cancelled"), (t) => t.total);
                  const d = sum(ct.filter((t) => t.status === "completed" || t.status === "approved"), (t) => t.total);
                  return (
                    <TableRow key={c.id}>
                      <TableCell>{tag(c.id)}</TableCell>
                      <TableCell className="text-right tabular-nums" title={`${d} of ${n}`}>{pct(d, n)}</TableCell>
                      <TableCell className="text-right tabular-nums">{sum(ct, (t) => t.overdue)}</TableCell>
                      <TableCell className="text-right tabular-nums">{pct(sum(ct, (t) => t.on_time), sum(ct, (t) => t.on_time + t.late))}</TableCell>
                      <TableCell className="text-right tabular-nums">{sum(ct, (t) => t.revisions)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </div>
      </Block>

      <Block title="Events & coverage" note="Positions are capped at what each requirement asks for, the same way the coverage planner counts them.">
        <Stats items={[
          { label: "Events", value: eventIds.size },
          { label: "Completed events", value: [...eventIds].filter((id) => eventById.get(id)?.status === "completed").length },
          { label: "Positions filled", value: pct(filled, required), hint: `${filled} of ${required}; mandatory ${mFilled} of ${mReq}` },
          { label: "Deliverables done", value: pct(delivDone, deliv), hint: `${delivDone} of ${deliv}` },
        ]} />
        <div className="overflow-x-auto rounded-xl border">
          <Table>
            <TableHeader><TableRow><TableHead>Event</TableHead><TableHead>Committee</TableHead><TableHead className="text-right">Filled</TableHead><TableHead className="text-right">Gaps</TableHead><TableHead className="text-right">Duties</TableHead><TableHead className="text-right">Deliverables</TableHead></TableRow></TableHeader>
            <TableBody>
              {ev.map((r) => (
                <TableRow key={`${r.event_id}-${r.committee_id}`}>
                  <TableCell className="max-w-56 truncate"><Link href={`/events/${r.event_id}`} className="hover:underline">{eventById.get(r.event_id)?.name}</Link></TableCell>
                  <TableCell>{tag(r.committee_id)}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.filled}/{r.required}</TableCell>
                  <TableCell className={`text-right tabular-nums ${r.mandatory_required - r.mandatory_filled > 0 ? "text-destructive" : ""}`}>{r.mandatory_required - r.mandatory_filled}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.duties}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.deliverables_done}/{r.deliverables}</TableCell>
                </TableRow>
              ))}
              {ev.length === 0 && <TableRow><TableCell colSpan={6} className="text-muted-foreground">No events for these filters.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </div>
      </Block>

      <Block title="Committees" note="Each committee's own progress, as percentages of its own work. Creative output isn't compared across committees.">
        <div className="grid gap-3 md:grid-cols-3">
          {shown.map((c) => {
            const ct = tasks.filter((t) => t.committee_id === c.id);
            const n = sum(ct.filter((t) => t.status !== "cancelled"), (t) => t.total);
            const d = sum(ct.filter((t) => t.status === "completed" || t.status === "approved"), (t) => t.total);
            const ce = ev.filter((r) => r.committee_id === c.id);
            const ca = assets.filter((a) => a.committee_id === c.id);
            return (
              <div key={c.id} className="space-y-2 rounded-xl border p-3 text-sm">
                <p className="font-medium">{tag(c.id)}</p>
                <dl className="grid grid-cols-[1fr_auto] gap-y-1">
                  <dt className="text-muted-foreground">Tasks completed</dt><dd className="tabular-nums">{pct(d, n)}</dd>
                  <dt className="text-muted-foreground">Overdue now</dt><dd className="tabular-nums">{sum(ct, (t) => t.overdue)}</dd>
                  <dt className="text-muted-foreground">Coverage filled</dt><dd className="tabular-nums">{pct(sum(ce, (r) => r.filled), sum(ce, (r) => r.required))}</dd>
                  <dt className="text-muted-foreground">Deliverables done</dt><dd className="tabular-nums">{pct(sum(ce, (r) => r.deliverables_done), sum(ce, (r) => r.deliverables))}</dd>
                  <dt className="text-muted-foreground">Active projects</dt><dd className="tabular-nums">{sum(projects_.filter((p) => p.committee_id === c.id && p.status === "active"), (p) => p.n)}</dd>
                  <dt className="text-muted-foreground">Assets approved</dt><dd className="tabular-nums">{pct(sum(ca.filter((a) => ["approved", "published"].includes(a.status)), (a) => a.n), sum(ca, (a) => a.n))}</dd>
                  <dt className="text-muted-foreground">Requests in / out</dt>
                  <dd className="tabular-nums">{reqs.filter((r) => r.to_committee_id === c.id).length} / {reqs.filter((r) => r.from_committee_id === c.id).length}</dd>
                </dl>
              </div>
            );
          })}
        </div>
      </Block>

      <Block title="Projects & assets">
        <Stats items={[
          { label: "Active projects", value: projCount(["active"]) },
          { label: "Pending projects", value: projCount(["planning", "on_hold"]), hint: "Planning or on hold" },
          { label: "Completed projects", value: projCount(["completed"]) },
          { label: "Assets uploaded", value: assetCount(), hint: `${assetCount(["approved"])} approved · ${assetCount(["published"])} published` },
        ]} />
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">Assets by review state</p>
            <Bars rows={["draft", "under_review", "approved", "published", "archived"].map((st) => ({ label: st.replace("_", " "), value: assetCount([st]) })).filter((r) => r.value)} />
          </div>
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">Assets by category</p>
            <Bars rows={[...byCategory.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([label, value]) => ({ label, value }))} />
          </div>
        </div>
      </Block>

      <Block title="Members" note="What each person is carrying and has delivered in this period. Listed by name, not ranked.">
        <div className="max-h-[28rem] overflow-auto rounded-xl border">
          <Table>
            <TableHeader><TableRow><TableHead>Member</TableHead><TableHead>Committee</TableHead><TableHead className="text-right">Assigned</TableHead><TableHead className="text-right">Active</TableHead><TableHead className="text-right">Completed</TableHead><TableHead className="text-right">Duties</TableHead><TableHead className="text-right">Deliverables</TableHead><TableHead className="text-right">Uploads</TableHead></TableRow></TableHeader>
            <TableBody>
              {[...members].sort((a, b) => (personName.get(a.profile_id) ?? "").localeCompare(personName.get(b.profile_id) ?? "")).map((m) => (
                <TableRow key={m.membership_id}>
                  <TableCell><Link href={`/people/${m.profile_id}`} className="hover:underline">{personName.get(m.profile_id) ?? "Member"}</Link></TableCell>
                  <TableCell>{tag(m.committee_id)}</TableCell>
                  <TableCell className="text-right tabular-nums">{m.assigned}</TableCell>
                  <TableCell className="text-right tabular-nums">{m.active}</TableCell>
                  <TableCell className="text-right tabular-nums">{m.completed}</TableCell>
                  <TableCell className="text-right tabular-nums" title={`${m.duties_done} completed`}>{m.duties}</TableCell>
                  <TableCell className="text-right tabular-nums">{m.deliverables}</TableCell>
                  <TableCell className="text-right tabular-nums">{m.uploads}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">Skill utilisation: tasks needing each skill (hover for members who list it and members used)</p>
          <Bars
            rows={skillsR.data!.filter((k) => k.tasks > 0).sort((a, b) => b.tasks - a.tasks).slice(0, 12).map((k) => ({
              label: skillName.get(k.skill_id) ?? "Skill", value: k.tasks, hint: `${k.tasks} tasks · ${k.members} members list it · ${k.members_used} assigned`,
            }))}
            empty="No tasks list required skills yet."
          />
        </div>
      </Block>
    </div>
  );
}
