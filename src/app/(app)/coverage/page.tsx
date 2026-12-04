import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AlertTriangleIcon } from "lucide-react";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCommittees, getTeams } from "@/lib/people/queries";
import { eventAccess, getDeliverables, getDuties, getEvents, getRequirements } from "@/lib/events/queries";
import { isDeliverableDone } from "@/lib/events/constants";
import { coverage, eventTiming, formatRange } from "@/lib/events/schedule";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CommitteeTag } from "@/components/people/badges";
import { CoverageMeter, EventStatusBadge } from "@/components/events/event-badges";
import { UrlFilters } from "@/components/events/url-filters";

export const metadata: Metadata = { title: "Coverage planner" };
export const instant = false;

/** Every upcoming/ongoing event × committee, with staffing and deliverable status. Coordinators and up. */
export default async function CoveragePage({ searchParams }: PageProps<"/coverage">) {
  const session = await getSession();
  if (!session.edition) return <p className="text-sm text-muted-foreground">There is no active edition yet.</p>;
  const raw = await searchParams;
  const params = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as Record<string, string | undefined>;
  const supabase = await createClient();
  const [events, duties, reqs, deliverables, committees, teams, tasks] = await Promise.all([
    getEvents(session.edition.id),
    getDuties(session.edition.id),
    getRequirements(session.edition.id),
    getDeliverables(session.edition.id),
    getCommittees(session.edition.id),
    getTeams(session.edition.id),
    supabase.from("tasks").select("id, status").eq("edition_id", session.edition.id).not("event_id", "is", null),
  ]);
  if (tasks.error) throw tasks.error;
  const can = eventAccess(session, teams);
  if (!can.canCreate) redirect("/events");

  const now = new Date();
  const taskById = new Map(tasks.data.map((t) => [t.id, t]));
  const committeeById = new Map(committees.map((c) => [c.id, c]));
  const live = events.filter((e) => ["upcoming", "ongoing", "unscheduled"].includes(eventTiming(e, now)) && e.status !== "draft");

  const rows = live.flatMap((e) =>
    e.committees
      .filter((c) => !params.committee || c.committee_id === params.committee)
      .map((c) => {
        const cov = coverage(
          reqs.filter((r) => r.event_id === e.id && r.committee_id === c.committee_id),
          duties.filter((d) => d.event_id === e.id && d.committee_id === c.committee_id),
        );
        const pending = deliverables.filter(
          (d) => d.event_id === e.id && d.committee_id === c.committee_id && !isDeliverableDone(d.task_id ? taskById.get(d.task_id) : null, d.output_url),
        ).length;
        return { event: e, committee: committeeById.get(c.committee_id), ...cov.total, people: cov.people, pending, mine: can.managesCoverage(c.committee_id) };
      })
      .filter((r) => r.committee && (params.gaps !== "1" || r.unfilled > 0)),
  );
  const gaps = rows.reduce((n, r) => n + r.mandatoryGaps, 0);

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Coverage planner</h1>
        <p className="text-sm text-muted-foreground">
          Upcoming and ongoing events by committee. Positions are filled by hand from each event&rsquo;s committee tab.
          {gaps > 0 && <span className="ml-1 text-amber-700 dark:text-amber-400">{gaps} mandatory {gaps === 1 ? "position is" : "positions are"} unfilled.</span>}
        </p>
      </div>
      <UrlFilters
        basePath="/coverage"
        params={params}
        selects={[
          { key: "committee", placeholder: "All committees", options: committees.map((c) => ({ value: c.id, label: c.name })) },
          { key: "gaps", placeholder: "All events", options: [{ value: "1", label: "Only with gaps" }] },
        ]}
      />
      {rows.length === 0 ? (
        <Card className="py-12 text-center text-sm text-muted-foreground">Nothing to plan right now.</Card>
      ) : (
        <div className="rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Event</TableHead>
                <TableHead>Committee</TableHead>
                <TableHead className="text-right">Required</TableHead>
                <TableHead className="text-right">Filled</TableHead>
                <TableHead className="text-right">Confirmed</TableHead>
                <TableHead className="text-right">Unfilled</TableHead>
                <TableHead className="hidden text-right md:table-cell">Deliverables due</TableHead>
                <TableHead>Coverage</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={`${r.event.id}-${r.committee!.id}`} className="relative">
                  <TableCell className="max-w-64">
                    <Link href={`/events/${r.event.id}?tab=${r.committee!.id}`} className="block truncate font-medium after:absolute after:inset-0">{r.event.name}</Link>
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="truncate">{formatRange(r.event.starts_at, r.event.ends_at)}</span>
                      <EventStatusBadge status={r.event.status} className="hidden lg:inline-flex" />
                    </span>
                  </TableCell>
                  <TableCell><CommitteeTag name={r.committee!.short_name} color={r.committee!.color} /></TableCell>
                  <TableCell className="text-right tabular-nums">{r.required}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.assigned}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.confirmed}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {r.unfilled > 0 ? (
                      <span className={r.mandatoryGaps ? "inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400" : ""}>
                        {r.mandatoryGaps > 0 && <AlertTriangleIcon className="size-3" />}{r.unfilled}
                      </span>
                    ) : "0"}
                  </TableCell>
                  <TableCell className="hidden text-right tabular-nums md:table-cell">{r.pending}</TableCell>
                  <TableCell>{r.required ? <CoverageMeter assigned={r.assigned} required={r.required} gaps={r.mandatoryGaps} /> : <span className="text-xs text-muted-foreground">No plan yet</span>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
