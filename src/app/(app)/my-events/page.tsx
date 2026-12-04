import Link from "next/link";
import type { Metadata } from "next";
import { ClockIcon, MapPinIcon, PackageIcon, UserIcon } from "lucide-react";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCommittees, getDirectory, getTeams } from "@/lib/people/queries";
import { membershipIndex } from "@/lib/tasks/queries";
import { getDuties, getEvents } from "@/lib/events/queries";
import { REQUEST_KINDS } from "@/lib/events/constants";
import { formatDay, formatTime } from "@/lib/events/schedule";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CommitteeTag } from "@/components/people/badges";
import { DutyStatusBadge } from "@/components/events/event-badges";
import { DueLabel, TaskStatusBadge } from "@/components/tasks/task-badges";
import { MyDutyActions } from "./duty-actions";

export const metadata: Metadata = { title: "My event assignments" };
export const instant = false;

export default async function MyEventsPage() {
  const session = await getSession();
  if (!session.edition) return <p className="text-sm text-muted-foreground">There is no active edition yet.</p>;
  const mine = session.memberships.map((m) => m.id);
  const supabase = await createClient();
  const [duties, events, people, committees, teams, requests, tasks] = await Promise.all([
    getDuties(session.edition.id),
    getEvents(session.edition.id),
    getDirectory(session.edition.id),
    getCommittees(session.edition.id),
    getTeams(session.edition.id),
    supabase.from("event_assignment_requests").select("id, assignment_id, kind, message, status, resolution_note, created_at").eq("requested_by", session.profile.id).order("created_at", { ascending: false }),
    mine.length
      ? supabase
          .from("tasks")
          .select("id, title, status, due_at, completed_at, approved_at, event_id, task_assignments!inner(membership_id)")
          .not("event_id", "is", null)
          .in("task_assignments.membership_id", mine)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (requests.error) throw requests.error;
  if (tasks.error) throw tasks.error;

  const now = new Date();
  const byMembership = membershipIndex(people);
  const eventById = new Map(events.map((e) => [e.id, e]));
  const committeeById = new Map(committees.map((c) => [c.id, c]));
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const name = (mid: string | null | undefined) => {
    const p = mid ? byMembership.get(mid)?.person : null;
    return p ? (p.full_name ?? p.email) : null;
  };
  const kindLabel = (k: string) => REQUEST_KINDS.find((r) => r.value === k)?.label ?? k;

  const my = duties.filter((d) => mine.includes(d.membership_id));
  const upcoming = my.filter((d) => d.status !== "cancelled" && d.status !== "completed" && Date.parse(d.ends_at) > now.getTime());
  const history = my.filter((d) => !upcoming.includes(d)).sort((a, b) => b.starts_at.localeCompare(a.starts_at));
  const openRequest = (dutyId: string) => requests.data!.find((r) => r.assignment_id === dutyId && r.status === "open");
  const lastRequest = (dutyId: string) => requests.data!.find((r) => r.assignment_id === dutyId);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">My event assignments</h1>
        <p className="text-sm text-muted-foreground">Confirm your duties or ask for a change. Only heads and coordinators change the schedule. Times in India (IST).</p>
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Upcoming <span className="font-normal text-muted-foreground">{upcoming.length}</span></h2>
        {upcoming.length === 0 && <Card className="py-10 text-center text-sm text-muted-foreground">No upcoming duties.</Card>}
        {upcoming.map((d) => {
          const e = eventById.get(d.event_id);
          const cm = committeeById.get(d.committee_id);
          const lead = d.team_id ? teamById.get(d.team_id)?.lead_membership_id : null;
          const open = openRequest(d.id);
          const last = lastRequest(d.id);
          return (
            <Card key={d.id}>
              <CardHeader className="gap-1">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <CardTitle className="text-base">{d.responsibility}</CardTitle>
                    <Link href={`/events/${d.event_id}`} className="text-sm text-muted-foreground hover:underline">{e?.name ?? "Event"}</Link>
                  </div>
                  <div className="flex items-center gap-2">
                    {cm && <CommitteeTag name={cm.short_name} color={cm.color} />}
                    <DutyStatusBadge status={d.status} />
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <dl className="grid gap-2 sm:grid-cols-2">
                  <div className="flex gap-2"><ClockIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" /><div>
                    <dt className="sr-only">When</dt>
                    <dd className="font-medium">{formatDay(d.starts_at)}</dd>
                    <dd className="text-muted-foreground">
                      {d.reporting_at && <>Report {formatTime(d.reporting_at)} · </>}Shift {formatTime(d.starts_at)}–{formatTime(d.ends_at)}
                    </dd>
                  </div></div>
                  <div className="flex gap-2"><MapPinIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" /><div>
                    <dt className="sr-only">Where</dt>
                    <dd>{d.location ?? e?.venue ?? "Venue to be confirmed"}</dd>
                  </div></div>
                  {lead && lead !== d.membership_id && (
                    <div className="flex gap-2"><UserIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" /><div>
                      <dt className="sr-only">Team leader</dt>
                      <dd>Team leader: {name(lead) ?? "—"}</dd>
                    </div></div>
                  )}
                  {d.equipment_notes && (
                    <div className="flex gap-2"><PackageIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" /><div>
                      <dt className="sr-only">Equipment</dt>
                      <dd className="whitespace-pre-wrap">{d.equipment_notes}</dd>
                    </div></div>
                  )}
                </dl>
                {d.instructions && <p className="rounded-lg bg-muted/50 p-2 whitespace-pre-wrap">{d.instructions}</p>}
                {open ? (
                  <p className="text-amber-700 dark:text-amber-400">Change requested ({kindLabel(open.kind).toLowerCase()}): waiting for a decision.</p>
                ) : (
                  last && last.status !== "open" && (
                    <p className="text-muted-foreground">
                      Your last request was {last.status}{last.resolution_note ? `: ${last.resolution_note}` : "."}
                    </p>
                  )
                )}
                <MyDutyActions dutyId={d.id} canConfirm={d.status === "assigned"} canRequest={!open} />
              </CardContent>
            </Card>
          );
        })}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Event tasks assigned to me <span className="font-normal text-muted-foreground">{tasks.data!.length}</span></h2>
        {tasks.data!.length === 0 ? (
          <p className="text-sm text-muted-foreground">None.</p>
        ) : (
          <ul className="divide-y rounded-xl border">
            {tasks.data!.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                <div className="min-w-0">
                  <Link href={`/tasks/${t.id}`} className="font-medium hover:underline">{t.title}</Link>
                  <p className="text-xs text-muted-foreground">{eventById.get(t.event_id!)?.name}</p>
                </div>
                <div className="flex items-center gap-2"><DueLabel task={t} now={now} /><TaskStatusBadge status={t.status} /></div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {history.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">Past and cancelled <span className="font-normal text-muted-foreground">{history.length}</span></h2>
          <ul className="divide-y rounded-xl border">
            {history.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">{d.responsibility}</p>
                  <p className="text-xs text-muted-foreground">
                    {eventById.get(d.event_id)?.name} · {formatDay(d.starts_at)}
                    {d.cancelled_reason && ` · ${d.cancelled_reason}`}
                  </p>
                </div>
                {d.status === "cancelled" ? <Badge variant="outline" className="text-muted-foreground">Cancelled</Badge> : <DutyStatusBadge status={d.status} />}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
