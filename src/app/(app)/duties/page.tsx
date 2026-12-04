import Link from "next/link";
import type { Metadata } from "next";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getCommittees, getDirectory, getTeams } from "@/lib/people/queries";
import { membershipIndex } from "@/lib/tasks/queries";
import { getDuties, getEvents } from "@/lib/events/queries";
import { addDays, clashingDuties, dayLabel, dutyWindow, inDays, istDay, validDay, weekStart } from "@/lib/events/schedule";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { UrlFilters } from "@/components/events/url-filters";
import { DutyCard, type DutyCardData } from "@/components/events/duty-card";

export const metadata: Metadata = { title: "Duty schedule" };
export const instant = false;

const VIEWS = [
  { value: "day", label: "Day", icon: "day" as const },
  { value: "week", label: "Week", icon: "week" as const },
  { value: "member", label: "By member", icon: "member" as const },
  { value: "event", label: "By event", icon: "event" as const },
];

export default async function DutiesPage({ searchParams }: PageProps<"/duties">) {
  const session = await getSession();
  if (!session.edition) return <p className="text-sm text-muted-foreground">There is no active edition yet.</p>;
  const raw = await searchParams;
  const params = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as Record<string, string | undefined>;
  const [duties, events, people, committees, teams] = await Promise.all([
    getDuties(session.edition.id),
    getEvents(session.edition.id),
    getDirectory(session.edition.id),
    getCommittees(session.edition.id),
    getTeams(session.edition.id),
  ]);

  const view = VIEWS.some((v) => v.value === params.view) ? params.view! : "day";
  const today = istDay(new Date());
  const date = validDay(params.date, today);
  const first = view === "day" ? date : weekStart(date);
  const last = view === "day" ? date : addDays(first, 6);
  const step = view === "day" ? 1 : 7;

  const byMembership = membershipIndex(people);
  const eventById = new Map(events.map((e) => [e.id, e]));
  const committeeById = new Map(committees.map((c) => [c.id, c]));
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const name = (mid: string | null | undefined) => {
    const p = mid ? byMembership.get(mid)?.person : null;
    return p ? (p.full_name ?? p.email) : "Former member";
  };
  const personOf = (mid: string) => byMembership.get(mid)?.person.id ?? mid;
  const clashes = clashingDuties(duties.map((d) => ({ ...d, person: personOf(d.membership_id) })));

  const showCancelled = params.status === "all";
  const list = duties
    .filter((d) => {
      const w = dutyWindow(d);
      if (!inDays(w.from, w.to, first, last)) return false;
      if (!showCancelled && d.status === "cancelled") return false;
      if (params.committee && d.committee_id !== params.committee) return false;
      if (params.member && personOf(d.membership_id) !== params.member) return false;
      if (params.event && d.event_id !== params.event) return false;
      return true;
    })
    .sort((a, b) => dutyWindow(a).from.localeCompare(dutyWindow(b).from));

  const card = (d: (typeof list)[number], showDay = view !== "day"): DutyCardData => {
    const cm = committeeById.get(d.committee_id);
    const lead = d.team_id ? teamById.get(d.team_id)?.lead_membership_id : null;
    return {
      ...d,
      person: name(d.membership_id),
      eventId: d.event_id,
      eventName: eventById.get(d.event_id)?.name ?? "Event",
      committee: cm ? { short_name: cm.short_name, color: cm.color } : undefined,
      lead: lead && lead !== d.membership_id ? name(lead) : null,
      clash: clashes.has(d.id),
      showDay,
    };
  };

  const groups: { key: string; title: string; href?: string; items: typeof list }[] = [];
  const push = (key: string, title: string, d: (typeof list)[number], href?: string) => {
    let g = groups.find((x) => x.key === key);
    if (!g) groups.push((g = { key, title, href, items: [] }));
    g.items.push(d);
  };
  if (view === "member") {
    for (const d of list) push(personOf(d.membership_id), name(d.membership_id), d, `/people/${personOf(d.membership_id)}`);
    groups.sort((a, b) => a.title.localeCompare(b.title));
  } else if (view === "event") {
    for (const d of list) push(d.event_id, eventById.get(d.event_id)?.name ?? "Event", d, `/events/${d.event_id}?tab=duties`);
  }
  const days = Array.from({ length: view === "day" ? 1 : 7 }, (_, i) => addDays(first, i));
  const onDay = (day: string) => list.filter((d) => inDays(dutyWindow(d).from, dutyWindow(d).to, day, day));

  const link = (patch: Record<string, string | undefined>) => {
    const sp = new URLSearchParams(Object.entries({ ...params, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `/duties${sp.size ? `?${sp}` : ""}`;
  };
  const range = first === last ? dayLabel(first) : `${dayLabel(first)} – ${dayLabel(last)}`;

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Duty schedule</h1>
          <p className="text-sm text-muted-foreground">
            {list.length} {list.length === 1 ? "duty" : "duties"} · {range} · India time
          </p>
        </div>
        <div className="flex items-center gap-1">
          <Button size="icon" variant="outline" aria-label="Earlier" nativeButton={false} render={<Link href={link({ date: addDays(date, -step) })} />}><ChevronLeftIcon /></Button>
          <Button variant="outline" nativeButton={false} render={<Link href={link({ date: undefined })} />} disabled={date === today}>Today</Button>
          <Button size="icon" variant="outline" aria-label="Later" nativeButton={false} render={<Link href={link({ date: addDays(date, step) })} />}><ChevronRightIcon /></Button>
        </div>
      </div>

      <UrlFilters
        basePath="/duties"
        params={params}
        keep={["date"]}
        views={{ key: "view", options: VIEWS }}
        selects={[
          { key: "committee", placeholder: "All committees", options: committees.map((c) => ({ value: c.id, label: c.name })) },
          { key: "member", placeholder: "Everyone", options: people.map((p) => ({ value: p.id, label: p.full_name ?? p.email })).sort((a, b) => a.label.localeCompare(b.label)) },
          { key: "event", placeholder: "All events", options: events.filter((e) => e.status !== "draft").map((e) => ({ value: e.id, label: e.name })) },
          { key: "status", placeholder: "Hide cancelled", options: [{ value: "all", label: "Include cancelled" }] },
        ]}
      />

      {list.length === 0 ? (
        <Card className="py-12 text-center text-sm text-muted-foreground">No duties in this period.</Card>
      ) : view === "member" || view === "event" ? (
        <div className="space-y-4">
          {groups.map((g) => (
            <section key={g.key} className="space-y-2">
              <h2 className="text-sm font-semibold">
                {g.href ? <Link href={g.href} className="hover:underline">{g.title}</Link> : g.title}
                <span className="ml-2 font-normal text-muted-foreground">{g.items.length}</span>
              </h2>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {g.items.map((d) => <DutyCard key={d.id} d={card(d)} />)}
              </div>
            </section>
          ))}
        </div>
      ) : view === "week" ? (
        // Phones: one day after another. Wide screens: seven columns.
        <div className="grid gap-3 lg:grid-cols-7">
          {days.map((day) => {
            const items = onDay(day);
            return (
              <section key={day} className="min-w-0 space-y-2">
                <h2 className={`text-sm font-semibold ${day === today ? "text-primary" : ""}`}>
                  <Link href={link({ view: undefined, date: day })} className="hover:underline">{dayLabel(day)}</Link>
                </h2>
                {items.length ? items.map((d) => <DutyCard key={d.id} d={card(d, false)} compact />) : <p className="text-xs text-muted-foreground lg:py-2">—</p>}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((d) => <DutyCard key={d.id} d={card(d)} />)}
        </div>
      )}
    </div>
  );
}
