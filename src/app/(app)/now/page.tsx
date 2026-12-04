import Link from "next/link";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { getCommittees, getDirectory, getTeams } from "@/lib/people/queries";
import { getDeliverables, getDuties, getEventConfig, getEvents, getRequirements, type Duty } from "@/lib/events/queries";
import { getTasks, membershipIndex } from "@/lib/tasks/queries";
import { getAvailability } from "@/lib/availability/queries";
import { blocksDuring, canSeeAvailability, dutyStatusLabel } from "@/lib/availability/availability";
import { coverage, dutyWindow, formatTime } from "@/lib/events/schedule";
import { endsWithin, parseWindow, phase, slotsOf, WINDOWS } from "@/lib/events/now";
import { Badge } from "@/components/ui/badge";
import { CommitteeTag } from "@/components/people/badges";
import { UrlFilters } from "@/components/events/url-filters";
import { AutoRefresh } from "@/components/events/auto-refresh";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Now & Next" };
export const instant = false;

const LIVE_TONE: Record<string, string> = {
  on_duty: "border-emerald-600/30 text-emerald-700 dark:text-emerald-400",
  break: "border-amber-600/30 text-amber-700 dark:text-amber-400",
  off_duty: "text-muted-foreground",
};

function Section({ title, count, children, tone }: { title: string; count?: number; children: React.ReactNode; tone?: string }) {
  return (
    <section className="rounded-xl border">
      <h3 className={cn("flex items-center justify-between border-b px-3 py-2 text-sm font-medium", tone)}>
        {title}
        {count !== undefined && <span className="tabular-nums text-xs text-muted-foreground">{count}</span>}
      </h3>
      <div className="px-3 py-2">{children}</div>
    </section>
  );
}
const Empty = ({ children }: { children: React.ReactNode }) => <p className="py-1 text-sm text-muted-foreground">{children}</p>;

export default async function NowPage({ searchParams }: PageProps<"/now">) {
  const session = await getSession();
  if (!session.edition) return <p className="text-sm text-muted-foreground">There is no active edition yet.</p>;
  const raw = await searchParams;
  const params = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as Record<string, string | undefined>;
  const editionId = session.edition.id;
  const [events, duties, reqs, deliverables, people, committees, teams, config, avail, tasks] = await Promise.all([
    getEvents(editionId), getDuties(editionId), getRequirements(editionId), getDeliverables(editionId), getDirectory(editionId),
    getCommittees(editionId), getTeams(editionId), getEventConfig(), getAvailability(editionId), getTasks(editionId),
  ]);

  const renderedAt = new Date();
  const now = renderedAt.getTime();
  const hours = parseWindow(params.h);
  const byMembership = membershipIndex(people);
  const committeeById = new Map(committees.map((c) => [c.id, c]));
  const roleById = new Map(config.roles.map((r) => [r.id, r]));
  const taskStatus = new Map(tasks.map((t) => [t.id, t.status]));
  const me = people.find((p) => p.id === session.profile.id);
  const viewer = { id: session.profile.id, isSuper: session.profile.is_super_admin, memberships: me?.memberships ?? [] };
  const nameOf = (mid: string) => {
    const p = byMembership.get(mid)?.person;
    return p ? (p.full_name ?? p.email) : "Former member";
  };

  // ── what's live / next, before filters (filters only narrow) ──
  const slots = events
    .filter((e) => e.status !== "cancelled" && e.status !== "draft")
    .flatMap((e) => slotsOf(e).map((s) => ({ ...s, event: e, phase: phase(s, now, hours) })))
    .filter((s) => s.phase);
  const live = (d: Duty) => d.status !== "cancelled" && d.status !== "completed";
  const dutyPhase = (d: Duty) => {
    const w = dutyWindow(d);
    return phase({ starts_at: w.from, ends_at: w.to }, now, hours);
  };
  const venueOf = (d: Duty) => d.location ?? slots.find((s) => s.event.id === d.event_id)?.venue ?? null;
  const windowDuties = duties.filter((d) => live(d) && dutyPhase(d));

  const f = { venue: params.venue, event: params.event, committee: params.committee, member: params.member, team: params.team };
  const dutyMatch = (d: Duty) =>
    (!f.event || d.event_id === f.event) &&
    (!f.committee || d.committee_id === f.committee) &&
    (!f.team || d.team_id === f.team || byMembership.get(d.membership_id)?.membership.team_ids.includes(f.team)) &&
    (!f.member || byMembership.get(d.membership_id)?.person.id === f.member) &&
    (!f.venue || venueOf(d) === f.venue);
  const slotMatch = (s: (typeof slots)[number]) =>
    (!f.event || s.event.id === f.event) &&
    (!f.venue || s.venue === f.venue) &&
    (!f.committee || s.event.committees.some((c) => c.committee_id === f.committee)) &&
    (!f.member || windowDuties.some((d) => d.event_id === s.event.id && byMembership.get(d.membership_id)?.person.id === f.member));

  const nowSlots = slots.filter((s) => s.phase === "now" && slotMatch(s)).sort((a, b) => a.ends_at.localeCompare(b.ends_at));
  const nextSlots = slots.filter((s) => s.phase === "next" && slotMatch(s)).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const nowDuties = windowDuties.filter((d) => dutyPhase(d) === "now" && dutyMatch(d));
  const nextDuties = windowDuties.filter((d) => dutyPhase(d) === "next" && dutyMatch(d)).sort((a, b) => dutyWindow(a).from.localeCompare(dutyWindow(b).from));

  // Coverage gaps for events in each phase (whole-event requirements plus those of the sessions in that phase).
  const gapsFor = (list: typeof slots) => {
    const out: { event: string; eventId: string; role: string; committee: string; missing: number; mandatory: boolean }[] = [];
    for (const eventId of new Set(list.map((s) => s.event.id))) {
      const sessionIds = new Set(list.filter((s) => s.event.id === eventId).map((s) => s.id));
      const er = reqs.filter((r) => r.event_id === eventId && (!r.session_id || sessionIds.has(r.session_id)) && (!f.committee || r.committee_id === f.committee));
      const c = coverage(er, duties.filter((d) => d.event_id === eventId));
      for (const r of er) {
        const n = c.byRequirement.get(r.id)!;
        if (n.unfilled > 0)
          out.push({ event: list.find((s) => s.event.id === eventId)!.event.name, eventId, role: roleById.get(r.role_id)?.name ?? "Position", committee: r.committee_id, missing: n.unfilled, mandatory: r.mandatory });
      }
    }
    return out.sort((a, b) => Number(b.mandatory) - Number(a.mandatory));
  };
  const nowGaps = gapsFor(nowSlots);
  const nextGaps = gapsFor(nextSlots);

  // Deliverables of events on the board (or due before the window closes) that aren't done yet.
  const boardEvents = new Set([...nowSlots, ...nextSlots].map((s) => s.event.id));
  const pendingDeliverables = deliverables
    .filter((v) => {
      const st = v.task_id ? taskStatus.get(v.task_id) : undefined;
      const done = st === "approved" || st === "completed" || (!v.task_id && !!v.output_url);
      const due = v.due_at ? Date.parse(v.due_at) <= now + hours * 3_600_000 : false;
      return !done && (boardEvents.has(v.event_id) || due) && (!f.committee || v.committee_id === f.committee) && (!f.event || v.event_id === f.event);
    })
    .sort((a, b) => (a.due_at ?? "9").localeCompare(b.due_at ?? "9"));

  // Available: active members not on a duty now, not on time off now, not marked off duty, and whose
  // availability the viewer may see (so hidden time off is never shown as "available").
  const busyNow = new Set(windowDuties.filter((d) => dutyPhase(d) === "now").map((d) => byMembership.get(d.membership_id)?.person.id));
  const nowWindow = { from: renderedAt.toISOString(), to: new Date(now + 60_000).toISOString() };
  const available = people.filter((p) => {
    const ms = p.memberships.filter((m) => m.status === "active" && (!f.committee || m.committee_id === f.committee) && (!f.team || m.team_ids.includes(f.team)));
    if (!ms.length || busyNow.has(p.id) || (f.member && p.id !== f.member)) return false;
    if (!canSeeAvailability(viewer, p)) return false;
    if (blocksDuring(avail.blocksOf.get(p.id) ?? [], nowWindow).length) return false;
    return avail.statusOf.get(p.id)?.status !== "off_duty";
  });

  // NOW duties grouped by committee, then by coverage area (Photography, Videography, Social, Design…).
  const groups = new Map<string, Duty[]>();
  for (const d of nowDuties) {
    const key = `${d.committee_id}|${(d.role_id && roleById.get(d.role_id)?.area) || "Other duties"}`;
    groups.set(key, [...(groups.get(key) ?? []), d]);
  }
  const byVenue = new Map<string, Duty[]>();
  for (const d of nextDuties) {
    const v = venueOf(d) ?? "Venue not set";
    byVenue.set(v, [...(byVenue.get(v) ?? []), d]);
  }

  const dutyLine = (d: Duty, show: "until" | "from") => {
    const pid = byMembership.get(d.membership_id)?.person.id;
    const st = pid ? avail.statusOf.get(pid) : undefined;
    const w = dutyWindow(d);
    const ending = show === "until" && endsWithin({ starts_at: w.from, ends_at: w.to }, now, hours);
    return (
      <li key={d.id} className="flex items-start justify-between gap-2 py-1.5 text-sm">
        <div className="min-w-0">
          <Link href={pid ? `/people/${pid}` : "#"} className="font-medium hover:underline">{nameOf(d.membership_id)}</Link>
          <p className="truncate text-xs text-muted-foreground">
            {d.responsibility} · {events.find((e) => e.id === d.event_id)?.name}
            {venueOf(d) ? ` · ${venueOf(d)}` : ""}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          {st && <Badge variant="outline" className={LIVE_TONE[st.status]} title={st.venue ?? undefined}>{dutyStatusLabel(st.status)}</Badge>}
          <span className={cn("text-xs tabular-nums", ending ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground")}>
            {show === "until" ? `until ${formatTime(w.to)}` : formatTime(w.from)}
          </span>
        </div>
      </li>
    );
  };
  const slotLine = (s: (typeof slots)[number], show: "until" | "from") => (
    <li key={s.id} className="flex items-start justify-between gap-2 py-1.5 text-sm">
      <div className="min-w-0">
        <Link href={`/events/${s.event.id}`} className="font-medium hover:underline">{s.event.name}</Link>
        <p className="truncate text-xs text-muted-foreground">{[s.title, s.venue].filter(Boolean).join(" · ") || "Venue not set"}</p>
      </div>
      <span className={cn("shrink-0 text-xs tabular-nums", show === "until" && endsWithin(s, now, Math.min(hours, 1)) ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground")}>
        {show === "until" ? `ends ${formatTime(s.ends_at)}` : `${formatTime(s.starts_at)}–${formatTime(s.ends_at)}`}
      </span>
    </li>
  );
  const gapList = (gaps: typeof nowGaps) =>
    gaps.length ? (
      <ul className="divide-y">
        {gaps.map((g, i) => (
          <li key={i} className="flex items-center justify-between gap-2 py-1.5 text-sm">
            <div className="min-w-0">
              <Link href={`/events/${g.eventId}`} className="font-medium hover:underline">{g.role}</Link>
              <p className="truncate text-xs text-muted-foreground">{g.event} · {committeeById.get(g.committee)?.name}</p>
            </div>
            <span className={cn("shrink-0 text-xs", g.mandatory ? "text-destructive" : "text-muted-foreground")}>
              {g.missing} unfilled{g.mandatory ? "" : " (optional)"}
            </span>
          </li>
        ))}
      </ul>
    ) : (
      <Empty>Every position is filled.</Empty>
    );

  const venues = [...new Set([...slots.map((s) => s.venue), ...windowDuties.map(venueOf)].filter((v): v is string => !!v))].sort();
  const dutyPeople = [...new Map(windowDuties.map((d) => [byMembership.get(d.membership_id)?.person.id, nameOf(d.membership_id)])).entries()]
    .filter((e): e is [string, string] => !!e[0]);

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Now &amp; Next</h1>
          <p className="text-sm text-muted-foreground">Who is covering what, right now and in the next {hours} hours.</p>
        </div>
        <AutoRefresh renderedAt={renderedAt.toISOString()} />
      </div>

      <UrlFilters
        basePath="/now"
        params={params}
        scope={{ key: "h", options: WINDOWS.map((w) => ({ value: String(w), label: `Next ${w} h` })) }}
        selects={[
          { key: "venue", placeholder: "All venues", options: venues.map((v) => ({ value: v, label: v })) },
          { key: "event", placeholder: "All events", options: [...new Map(slots.map((s) => [s.event.id, s.event.name])).entries()].map(([value, label]) => ({ value, label })) },
          { key: "committee", placeholder: "All committees", options: committees.map((c) => ({ value: c.id, label: c.name })) },
          { key: "team", placeholder: "All teams", options: teams.filter((t) => t.is_active && (!f.committee || t.committee_id === f.committee)).map((t) => ({ value: t.id, label: t.name })) },
          { key: "member", placeholder: "Anyone on duty", options: dutyPeople.map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label)) },
        ]}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide">
            <span className="size-2 rounded-full bg-emerald-500" aria-hidden /> Now
          </h2>
          <Section title="Happening now" count={nowSlots.length}>
            {nowSlots.length ? <ul className="divide-y">{nowSlots.map((s) => slotLine(s, "until"))}</ul> : <Empty>Nothing is running right now.</Empty>}
          </Section>
          <Section title="Coverage gaps now" count={nowGaps.reduce((n, g) => n + g.missing, 0)} tone={nowGaps.some((g) => g.mandatory) ? "text-destructive" : undefined}>
            {gapList(nowGaps)}
          </Section>
          <Section title="On duty" count={nowDuties.length}>
            {groups.size ? (
              <div className="space-y-3">
                {[...groups.entries()].map(([key, list]) => {
                  const [cid, area] = key.split("|");
                  const c = committeeById.get(cid!);
                  return (
                    <div key={key}>
                      <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                        {c && <CommitteeTag name={c.short_name || c.name} color={c.color} />} · {area}
                      </p>
                      <ul className="divide-y">{list.map((d) => dutyLine(d, "until"))}</ul>
                    </div>
                  );
                })}
              </div>
            ) : (
              <Empty>Nobody is on a duty right now.</Empty>
            )}
          </Section>
          <Section title="Available now" count={available.length}>
            {available.length ? (
              <ul className="flex flex-wrap gap-1.5">
                {available.slice(0, 40).map((p) => (
                  <li key={p.id}>
                    <Link href={`/people/${p.id}`}>
                      <Badge variant="outline" className="font-normal hover:bg-muted">
                        {p.full_name ?? p.email}
                        {avail.statusOf.get(p.id)?.status === "break" ? " · on break" : ""}
                      </Badge>
                    </Link>
                  </li>
                ))}
                {available.length > 40 && <li className="text-xs text-muted-foreground">+{available.length - 40} more</li>}
              </ul>
            ) : (
              <Empty>No one you can see is free right now.</Empty>
            )}
          </Section>
        </div>

        <div className="min-w-0 space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide">
            <span className="size-2 rounded-full bg-sky-500" aria-hidden /> Next {hours} h
          </h2>
          <Section title="Starting soon" count={nextSlots.length}>
            {nextSlots.length ? <ul className="divide-y">{nextSlots.map((s) => slotLine(s, "from"))}</ul> : <Empty>Nothing starts in this window.</Empty>}
          </Section>
          <Section title="Unfilled positions" count={nextGaps.reduce((n, g) => n + g.missing, 0)} tone={nextGaps.some((g) => g.mandatory) ? "text-destructive" : undefined}>
            {gapList(nextGaps)}
          </Section>
          <Section title="Duty changes by venue" count={nextDuties.length}>
            {byVenue.size ? (
              <div className="space-y-3">
                {[...byVenue.entries()].map(([venue, list]) => (
                  <div key={venue}>
                    <p className="text-xs font-medium text-muted-foreground">{venue} · {list.length} needed</p>
                    <ul className="divide-y">{list.map((d) => dutyLine(d, "from"))}</ul>
                  </div>
                ))}
              </div>
            ) : (
              <Empty>No duties start in this window.</Empty>
            )}
          </Section>
          <Section title="Pending deliverables" count={pendingDeliverables.length}>
            {pendingDeliverables.length ? (
              <ul className="divide-y">
                {pendingDeliverables.slice(0, 12).map((v) => (
                  <li key={v.id} className="flex items-center justify-between gap-2 py-1.5 text-sm">
                    <div className="min-w-0">
                      <Link href={v.task_id ? `/tasks/${v.task_id}` : `/events/${v.event_id}`} className="font-medium hover:underline">{v.name}</Link>
                      <p className="truncate text-xs text-muted-foreground">
                        {events.find((e) => e.id === v.event_id)?.name} · {committeeById.get(v.committee_id)?.name}
                        {v.membership_id ? ` · ${nameOf(v.membership_id)}` : ""}
                      </p>
                    </div>
                    <span className={cn("shrink-0 text-xs tabular-nums", v.due_at && Date.parse(v.due_at) < now ? "text-destructive" : "text-muted-foreground")}>
                      {v.due_at ? (Date.parse(v.due_at) < now ? "overdue" : `due ${formatTime(v.due_at)}`) : "no deadline"}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Nothing pending for these events.</Empty>
            )}
          </Section>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Live status is what members set on <Link href="/availability" className="underline">Availability</Link>. Duty times include reporting time. Refreshes every minute while this tab is open.
      </p>
    </div>
  );
}
