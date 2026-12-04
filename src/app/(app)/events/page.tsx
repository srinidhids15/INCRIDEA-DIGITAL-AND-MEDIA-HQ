import Link from "next/link";
import type { Metadata } from "next";
import { CalendarDaysIcon, MapPinIcon, PlusIcon } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getCommittees, getTeams } from "@/lib/people/queries";
import { eventAccess, getDuties, getEventConfig, getEvents, getRequirements } from "@/lib/events/queries";
import { coverage, eventTiming, formatRange } from "@/lib/events/schedule";
import { EVENT_STATUSES } from "@/lib/events/constants";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CommitteeTag } from "@/components/people/badges";
import { CoverageMeter, EventStatusBadge } from "@/components/events/event-badges";
import { UrlFilters } from "@/components/events/url-filters";

export const metadata: Metadata = { title: "Events" };
export const instant = false;

const TABS = [
  { value: "all", label: "All" },
  { value: "upcoming", label: "Upcoming" },
  { value: "ongoing", label: "Ongoing" },
  { value: "completed", label: "Completed" },
  { value: "mine", label: "My events" },
];

export default async function EventsPage({ searchParams }: PageProps<"/events">) {
  const session = await getSession();
  if (!session.edition) return <p className="text-sm text-muted-foreground">There is no active edition yet.</p>;
  const raw = await searchParams;
  const params = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as Record<string, string | undefined>;
  const [events, duties, reqs, committees, teams, config] = await Promise.all([
    getEvents(session.edition.id),
    getDuties(session.edition.id),
    getRequirements(session.edition.id),
    getCommittees(session.edition.id),
    getTeams(session.edition.id),
    getEventConfig(),
  ]);
  const can = eventAccess(session, teams);
  const now = new Date();
  const committeeById = new Map(committees.map((c) => [c.id, c]));
  const categoryById = new Map(config.categories.map((c) => [c.id, c.name]));
  const myEvents = new Set(duties.filter((d) => can.myMembershipIds.has(d.membership_id) && d.status !== "cancelled").map((d) => d.event_id));
  for (const e of events) if (e.coordinator_profile_id === session.profile.id) myEvents.add(e.id);

  const tab = TABS.some((t) => t.value === params.tab) ? params.tab! : "all";
  const q = params.q?.toLowerCase().trim();
  const venues = [...new Set(events.map((e) => e.venue).filter(Boolean))].sort() as string[];
  let list = events.filter((e) => {
    const timing = eventTiming(e, now);
    if (tab === "upcoming" && !(timing === "upcoming" || timing === "unscheduled")) return false;
    if (tab === "ongoing" && timing !== "ongoing") return false;
    if (tab === "completed" && timing !== "past") return false;
    if (tab === "mine" && !myEvents.has(e.id)) return false;
    if (params.committee && !e.committees.some((c) => c.committee_id === params.committee)) return false;
    if (params.category && e.category_id !== params.category) return false;
    if (params.status && e.status !== params.status) return false;
    if (params.venue && e.venue !== params.venue) return false;
    if (q && !`${e.name} ${e.code} ${e.venue ?? ""} ${e.coordinator_name ?? ""}`.toLowerCase().includes(q)) return false;
    return true;
  });
  list =
    params.sort === "name"
      ? list.sort((a, b) => a.name.localeCompare(b.name))
      : tab === "completed"
        ? list.sort((a, b) => (b.starts_at ?? "").localeCompare(a.starts_at ?? ""))
        : list.sort((a, b) => (a.starts_at ?? "9").localeCompare(b.starts_at ?? "9"));

  const cov = (eventId: string) =>
    coverage(
      reqs.filter((r) => r.event_id === eventId),
      duties.filter((d) => d.event_id === eventId),
    ).total;

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Events</h1>
          <p className="text-sm text-muted-foreground">
            {list.length} {list.length === 1 ? "event" : "events"} · times in India (IST)
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" nativeButton={false} render={<Link href="/events/calendar" />}>
            <CalendarDaysIcon /> Calendar
          </Button>
          {can.canCreate && (
            <Button nativeButton={false} render={<Link href="/events/new" />}>
              <PlusIcon /> New event
            </Button>
          )}
        </div>
      </div>

      <UrlFilters
        basePath="/events"
        params={params}
        search="Search events, codes or venues"
        scope={{ key: "tab", options: TABS }}
        selects={[
          { key: "committee", placeholder: "All committees", options: committees.map((c) => ({ value: c.id, label: c.name })) },
          { key: "category", placeholder: "All categories", options: config.categories.filter((c) => c.is_active).map((c) => ({ value: c.id, label: c.name })) },
          { key: "status", placeholder: "Any status", options: [...EVENT_STATUSES] },
          { key: "venue", placeholder: "Any venue", options: venues.map((v) => ({ value: v, label: v })) },
          { key: "sort", placeholder: "Sort: Date", options: [{ value: "name", label: "Sort: Name" }] },
        ]}
      />

      {list.length === 0 ? (
        <Card className="py-12 text-center text-sm text-muted-foreground">
          {tab === "mine" ? "You have no event duties yet." : "No events match these filters."}
        </Card>
      ) : (
        <>
          {/* Phones: compact cards. */}
          <ul className="space-y-2 md:hidden">
            {list.map((e) => {
              const c = cov(e.id);
              return (
                <li key={e.id}>
                  <Link href={`/events/${e.id}`} className="block rounded-xl border p-3 hover:bg-muted/40">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{e.name}</p>
                        <p className="text-xs text-muted-foreground">{formatRange(e.starts_at, e.ends_at)}</p>
                      </div>
                      <EventStatusBadge status={e.status} />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1"><MapPinIcon className="size-3" />{e.venue ?? "Venue TBD"}</span>
                      <CoverageMeter assigned={c.assigned} required={c.required} gaps={c.mandatoryGaps} />
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="hidden rounded-xl border md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Event</TableHead>
                  <TableHead>When</TableHead>
                  <TableHead className="hidden lg:table-cell">Venue</TableHead>
                  <TableHead>Committees</TableHead>
                  <TableHead>Coverage</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.map((e) => {
                  const c = cov(e.id);
                  return (
                    <TableRow key={e.id} className="relative">
                      <TableCell className="max-w-72">
                        <Link href={`/events/${e.id}`} className="block truncate font-medium after:absolute after:inset-0">{e.name}</Link>
                        <span className="block truncate text-xs text-muted-foreground">
                          {e.code}
                          {e.category_id && ` · ${categoryById.get(e.category_id) ?? ""}`}
                          {e.sessions.length > 1 && ` · ${e.sessions.length} sessions`}
                        </span>
                      </TableCell>
                      <TableCell className="text-sm whitespace-normal">{formatRange(e.starts_at, e.ends_at)}</TableCell>
                      <TableCell className="hidden max-w-48 truncate text-sm text-muted-foreground lg:table-cell">{e.venue ?? "—"}</TableCell>
                      <TableCell>
                        <span className="flex flex-wrap gap-1">
                          {e.committees.map((c) => {
                            const cm = committeeById.get(c.committee_id);
                            return cm ? <CommitteeTag key={c.committee_id} name={cm.short_name} color={cm.color} /> : null;
                          })}
                        </span>
                      </TableCell>
                      <TableCell><CoverageMeter assigned={c.assigned} required={c.required} gaps={e.status === "cancelled" || e.status === "completed" ? 0 : c.mandatoryGaps} /></TableCell>
                      <TableCell><EventStatusBadge status={e.status} /></TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </div>
  );
}
