import Link from "next/link";
import type { Metadata } from "next";
import { ChevronLeftIcon, ChevronRightIcon, FlagIcon, ListIcon } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getCommittees, getDirectory } from "@/lib/people/queries";
import { membershipIndex } from "@/lib/tasks/queries";
import { getDeliverables, getDuties, getEventConfig, getEvents, getRequirements } from "@/lib/events/queries";
import { EVENT_STATUSES } from "@/lib/events/constants";
import { addDays, coverage, dayLabel, formatTime, inDays, istDay, monthStart, validDay, weekStart } from "@/lib/events/schedule";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CoverageMeter, EventStatusBadge } from "@/components/events/event-badges";
import { UrlFilters } from "@/components/events/url-filters";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Event calendar" };
export const instant = false;

const VIEWS = [
  { value: "month", label: "Month", icon: "month" as const },
  { value: "week", label: "Week", icon: "week" as const },
  { value: "day", label: "Day", icon: "day" as const },
  { value: "list", label: "List", icon: "list" as const },
];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const monthFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", month: "long", year: "numeric" });

type Item = { key: string; kind: "session" | "deadline"; eventId: string; title: string; sub: string; from: string; to: string; status: string };

export default async function EventCalendarPage({ searchParams }: PageProps<"/events/calendar">) {
  const session = await getSession();
  if (!session.edition) return <p className="text-sm text-muted-foreground">There is no active edition yet.</p>;
  const raw = await searchParams;
  const params = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as Record<string, string | undefined>;
  const [events, duties, reqs, deliverables, committees, config, people] = await Promise.all([
    getEvents(session.edition.id),
    getDuties(session.edition.id),
    getRequirements(session.edition.id),
    getDeliverables(session.edition.id),
    getCommittees(session.edition.id),
    getEventConfig(),
    getDirectory(session.edition.id),
  ]);

  const view = VIEWS.some((v) => v.value === params.view) ? params.view! : "month";
  const today = istDay(new Date());
  const date = validDay(params.date, today);
  const ms = monthStart(date);
  const nextMonth = monthStart(addDays(ms, 32));
  const [first, last] =
    view === "day" ? [date, date] : view === "week" ? [weekStart(date), addDays(weekStart(date), 6)] : view === "month" ? [weekStart(ms), addDays(weekStart(addDays(nextMonth, -1)), 6)] : [ms, addDays(nextMonth, -1)];
  const prev = view === "day" ? addDays(date, -1) : view === "week" ? addDays(date, -7) : monthStart(addDays(ms, -1));
  const next = view === "day" ? addDays(date, 1) : view === "week" ? addDays(date, 7) : nextMonth;

  const byMembership = membershipIndex(people);
  const memberEvents = params.member
    ? new Set(duties.filter((d) => d.status !== "cancelled" && byMembership.get(d.membership_id)?.person.id === params.member).map((d) => d.event_id))
    : null;
  const shown = events.filter(
    (e) =>
      (!params.committee || e.committees.some((c) => c.committee_id === params.committee)) &&
      (!params.category || e.category_id === params.category) &&
      (!params.status || e.status === params.status) &&
      (!params.venue || e.venue === params.venue || e.sessions.some((s) => s.venue === params.venue)) &&
      (!memberEvents || memberEvents.has(e.id)),
  );
  const shownIds = new Set(shown.map((e) => e.id));

  const items: Item[] = [];
  for (const e of shown)
    for (const s of e.sessions)
      items.push({ key: s.id, kind: "session", eventId: e.id, title: e.name, sub: [s.title, s.venue ?? e.venue].filter(Boolean).join(" · "), from: s.starts_at, to: s.ends_at, status: e.status });
  for (const d of deliverables)
    if (d.due_at && shownIds.has(d.event_id) && (!params.committee || d.committee_id === params.committee))
      items.push({ key: d.id, kind: "deadline", eventId: d.event_id, title: d.name, sub: "Deliverable due", from: d.due_at, to: d.due_at, status: "" });
  items.sort((a, b) => a.from.localeCompare(b.from));
  const onDay = (day: string) => items.filter((i) => (i.kind === "deadline" ? istDay(i.from) === day : inDays(i.from, i.to, day, day)));
  const inRange = items.filter((i) => (i.kind === "deadline" ? istDay(i.from) >= first && istDay(i.from) <= last : inDays(i.from, i.to, first, last)));

  const cov = (eventId: string) => coverage(reqs.filter((r) => r.event_id === eventId), duties.filter((d) => d.event_id === eventId)).total;
  const eventById = new Map(shown.map((e) => [e.id, e]));
  const venues = [...new Set(events.flatMap((e) => [e.venue, ...e.sessions.map((s) => s.venue)]).filter(Boolean))].sort() as string[];
  const link = (patch: Record<string, string | undefined>) => {
    const sp = new URLSearchParams(Object.entries({ ...params, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `/events/calendar${sp.size ? `?${sp}` : ""}`;
  };
  const title = view === "day" ? dayLabel(date) : view === "week" ? `${dayLabel(first)} – ${dayLabel(last)}` : monthFmt.format(new Date(`${ms}T00:00:00Z`));

  const chip = (i: Item) => (
    <Link
      href={`/events/${i.eventId}`}
      className={cn(
        "block truncate rounded px-1.5 py-0.5 text-xs hover:opacity-80",
        i.kind === "deadline" ? "border border-dashed text-muted-foreground" : "bg-primary/10 text-foreground",
        i.status === "cancelled" && "line-through opacity-60",
      )}
      title={`${i.title}${i.sub ? ` · ${i.sub}` : ""}`}
    >
      {i.kind === "deadline" ? <FlagIcon className="mr-1 inline size-3" /> : <span className="mr-1 tabular-nums">{formatTime(i.from)}</span>}
      {i.title}
    </Link>
  );

  // Day and list views show full rows with coverage.
  const row = (i: Item) => {
    const e = eventById.get(i.eventId);
    const c = i.kind === "session" ? cov(i.eventId) : null;
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 p-3">
        <div className="min-w-0">
          <Link href={`/events/${i.eventId}`} className={cn("font-medium hover:underline", i.status === "cancelled" && "line-through")}>{i.title}</Link>
          <p className="text-xs text-muted-foreground">
            {view === "list" && `${dayLabel(istDay(i.from))} · `}
            {i.kind === "deadline" ? `Due ${formatTime(i.from)} · ${e?.name ?? ""}` : `${formatTime(i.from)}–${formatTime(i.to)}${i.sub ? ` · ${i.sub}` : ""}`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {c && c.required > 0 && <CoverageMeter assigned={c.assigned} required={c.required} gaps={i.status === "cancelled" || i.status === "completed" ? 0 : c.mandatoryGaps} />}
          {i.kind === "session" && e && <EventStatusBadge status={e.status} />}
          {i.kind === "deadline" && <FlagIcon className="size-4 text-muted-foreground" />}
        </div>
      </div>
    );
  };

  const days = Array.from({ length: Math.round((Date.parse(last) - Date.parse(first)) / 86_400_000) + 1 }, (_, n) => addDays(first, n));

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Event calendar</h1>
          <p className="text-sm text-muted-foreground">{title} · India time</p>
        </div>
        <div className="flex items-center gap-1">
          <Button size="icon" variant="outline" aria-label="Previous" nativeButton={false} render={<Link href={link({ date: prev })} />}><ChevronLeftIcon /></Button>
          <Button variant="outline" nativeButton={false} render={<Link href={link({ date: undefined })} />}>Today</Button>
          <Button size="icon" variant="outline" aria-label="Next" nativeButton={false} render={<Link href={link({ date: next })} />}><ChevronRightIcon /></Button>
          <Button variant="ghost" nativeButton={false} render={<Link href="/events" />}><ListIcon /> All events</Button>
        </div>
      </div>

      <UrlFilters
        basePath="/events/calendar"
        params={params}
        keep={["date"]}
        views={{ key: "view", options: VIEWS }}
        selects={[
          { key: "committee", placeholder: "All committees", options: committees.map((c) => ({ value: c.id, label: c.name })) },
          { key: "category", placeholder: "All categories", options: config.categories.filter((c) => c.is_active).map((c) => ({ value: c.id, label: c.name })) },
          { key: "venue", placeholder: "Any venue", options: venues.map((v) => ({ value: v, label: v })) },
          { key: "status", placeholder: "Any status", options: [...EVENT_STATUSES] },
          { key: "member", placeholder: "Any member", options: people.map((p) => ({ value: p.id, label: p.full_name ?? p.email })).sort((a, b) => a.label.localeCompare(b.label)) },
        ]}
      />

      {view === "month" || view === "week" ? (
        <>
          {/* Wide screens: a grid. Phones: only days that have something. */}
          <div className="hidden overflow-hidden rounded-xl border md:block">
            <div className="grid grid-cols-7 border-b bg-muted/40 text-xs font-medium text-muted-foreground">
              {WEEKDAYS.map((w) => <div key={w} className="px-2 py-1.5">{w}</div>)}
            </div>
            <div className="grid grid-cols-7">
              {days.map((day) => {
                const list = onDay(day);
                const outside = view === "month" && day.slice(0, 7) !== ms.slice(0, 7);
                return (
                  <div key={day} className={cn("min-h-24 space-y-1 border-r border-b p-1 [&:nth-child(7n)]:border-r-0", outside && "bg-muted/20 text-muted-foreground", view === "week" && "min-h-48")}>
                    <Link href={link({ view: "day", date: day })} className={cn("inline-block rounded px-1 text-xs hover:bg-muted", day === today && "bg-primary text-primary-foreground hover:bg-primary")}>
                      {Number(day.slice(8))}
                    </Link>
                    {list.slice(0, view === "week" ? 12 : 3).map((i) => <div key={i.key}>{chip(i)}</div>)}
                    {view === "month" && list.length > 3 && (
                      <Link href={link({ view: "day", date: day })} className="block px-1.5 text-xs text-muted-foreground hover:underline">+{list.length - 3} more</Link>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          <div className="space-y-3 md:hidden">
            {days.filter((d) => onDay(d).length && (view === "week" || d.slice(0, 7) === ms.slice(0, 7))).map((day) => (
              <section key={day}>
                <h2 className={cn("mb-1 text-sm font-semibold", day === today && "text-primary")}>{dayLabel(day)}</h2>
                <ul className="divide-y rounded-xl border">{onDay(day).map((i) => <li key={i.key}>{row(i)}</li>)}</ul>
              </section>
            ))}
            {inRange.length === 0 && <Card className="py-10 text-center text-sm text-muted-foreground">Nothing scheduled.</Card>}
          </div>
        </>
      ) : inRange.length === 0 ? (
        <Card className="py-12 text-center text-sm text-muted-foreground">Nothing scheduled {view === "day" ? "this day" : "this month"}.</Card>
      ) : (
        <ul className="divide-y rounded-xl border">{inRange.map((i) => <li key={i.key}>{row(i)}</li>)}</ul>
      )}
    </div>
  );
}
