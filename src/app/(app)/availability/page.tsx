import Link from "next/link";
import type { Metadata } from "next";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getCommittees, getDirectory, getTeams } from "@/lib/people/queries";
import { membershipIndex } from "@/lib/tasks/queries";
import { eventAccess } from "@/lib/events/queries";
import { getAvailability } from "@/lib/availability/queries";
import { blockLabel, blocksDuring, canSeeAvailability, dayState, dayWindow, dutyStatusLabel, reasonLabel, upcoming } from "@/lib/availability/availability";
import { addDays, dayLabel, formatRange, istDay, validDay } from "@/lib/events/schedule";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CommitteeTag } from "@/components/people/badges";
import { UrlFilters } from "@/components/events/url-filters";
import {
  AddBlockDialog, AddToShift, DeleteBlockButton, DeleteShiftButton, DutyStatusControl, PreferButton, PublishShiftDialog, SignupControls,
} from "./availability-ui";

export const metadata: Metadata = { title: "Availability" };
export const instant = false;

const DAYS = 14;

export default async function AvailabilityPage({ searchParams }: PageProps<"/availability">) {
  const session = await getSession();
  if (!session.edition) return <p className="text-sm text-muted-foreground">There is no active edition yet.</p>;
  const raw = await searchParams;
  const params = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as Record<string, string | undefined>;
  const [people, committees, teams, av] = await Promise.all([
    getDirectory(session.edition.id),
    getCommittees(session.edition.id),
    getTeams(session.edition.id),
    getAvailability(session.edition.id),
  ]);

  const can = eventAccess(session, teams);
  const me = people.find((p) => p.id === session.profile.id);
  const viewer = { id: session.profile.id, isSuper: can.isSuper, memberships: me?.memberships ?? [] };
  const byMembership = membershipIndex(people);
  const committeeById = new Map(committees.map((c) => [c.id, c]));
  const nameOf = (p: { full_name: string | null; email: string }) => p.full_name ?? p.email;
  const personName = (membershipId: string) => {
    const e = byMembership.get(membershipId);
    return e ? nameOf(e.person) : "Member";
  };
  const today = istDay(new Date());
  const start = validDay(params.start, today);
  const days = Array.from({ length: DAYS }, (_, i) => addDays(start, i));
  const committee = params.committee && committeeById.has(params.committee) ? params.committee : undefined;

  // ── Me ──
  const myBlocks = upcoming(av.blocksOf.get(session.profile.id) ?? []);
  const myStatus = av.statusOf.get(session.profile.id);
  // People you may mark unavailable besides yourself (UI hint; RLS decides): coordinators+ for their
  // committee, team leaders for their team.
  const ledTeamIds = new Set(can.ledTeams.map((t) => t.id));
  const markable = people
    .filter((p) => p.id !== session.profile.id)
    .filter((p) => can.isSuper || p.memberships.some((m) => m.status === "active" && (can.managesCoverage(m.committee_id) || m.team_ids.some((t) => ledTeamIds.has(t)))))
    .sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  const whoOptions = markable.length ? [{ value: session.profile.id, label: "Me" }, ...markable.map((p) => ({ value: p.id, label: nameOf(p) }))] : undefined;

  // ── Shifts: your committees (Super Admin: all), or the filtered one ──
  const myCommitteeIds = new Set(session.memberships.map((m) => m.committee.id));
  const shiftCommittees = committees.filter((c) => (committee ? c.id === committee : can.isSuper || myCommitteeIds.has(c.id)));
  const managedCommittees = committees.filter((c) => can.managesCoverage(c.id));
  const myMembershipIn = (committeeId: string) => me?.memberships.find((m) => m.committee_id === committeeId && m.status === "active");
  const shiftsShown = av.shifts.filter((s) => shiftCommittees.some((c) => c.id === s.committee_id) && istDay(s.ends_at) >= today);

  // ── Grid: people you can see, in the chosen committee ──
  const gridPeople = people
    .filter((p) => p.memberships.some((m) => m.status === "active" && (!committee || m.committee_id === committee)))
    .filter((p) => canSeeAvailability(viewer, p))
    .sort((a, b) => Number(b.id === session.profile.id) - Number(a.id === session.profile.id) || nameOf(a).localeCompare(nameOf(b)));
  const confirmedShifts = (personId: string) => {
    const mids = new Set(people.find((p) => p.id === personId)?.memberships.map((m) => m.id));
    const ids = new Set(av.signups.filter((s) => s.status === "confirmed" && mids.has(s.membership_id)).map((s) => s.shift_id));
    return av.shifts.filter((s) => ids.has(s.id));
  };
  const link = (patch: Record<string, string | undefined>) => {
    const sp = new URLSearchParams(Object.entries({ ...params, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `/availability${sp.size ? `?${sp}` : ""}`;
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Availability</h1>
        <p className="text-sm text-muted-foreground">Everyone is available unless they mark time off · fest-day shifts · live duty status · India time</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card size="sm">
          <CardHeader className="flex flex-row items-start justify-between gap-2">
            <div className="space-y-1">
              <CardTitle>My time off</CardTitle>
              <CardDescription>Exams, classes, travel. Assigners see it when picking people.</CardDescription>
            </div>
            <AddBlockDialog people={whoOptions} today={today} />
          </CardHeader>
          <CardContent>
            {myBlocks.length ? (
              <ul className="divide-y">
                {myBlocks.map((b) => (
                  <li key={b.id} className="flex items-center justify-between gap-2 py-1.5">
                    <span className="min-w-0">
                      <span className="block text-sm">{blockLabel(b)}</span>
                      <span className="block truncate text-xs text-muted-foreground">{[reasonLabel(b.reason), b.note].filter(Boolean).join(" · ")}</span>
                    </span>
                    <DeleteBlockButton id={b.id} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No time off marked: you&rsquo;re shown as available.</p>
            )}
          </CardContent>
        </Card>

        <Card size="sm">
          <CardHeader>
            <CardTitle>Live duty status</CardTitle>
            <CardDescription>
              For fest days. {myStatus ? `Last set ${formatRange(myStatus.updated_at, null)}.` : "Not set yet."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DutyStatusControl status={myStatus?.status ?? null} venue={myStatus?.venue ?? null} />
          </CardContent>
        </Card>
      </div>

      <Card size="sm">
        <CardHeader className="flex flex-row items-start justify-between gap-2">
          <div className="space-y-1">
            <CardTitle>Fest-day shifts</CardTitle>
            <CardDescription>Pick the shifts you prefer; coordinators and heads confirm who works them.</CardDescription>
          </div>
          {managedCommittees.length > 0 && <PublishShiftDialog committees={managedCommittees.map((c) => ({ value: c.id, label: c.name }))} today={today} />}
        </CardHeader>
        <CardContent>
          {shiftsShown.length === 0 ? (
            <p className="text-sm text-muted-foreground">No upcoming shifts published.</p>
          ) : (
            <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
              {shiftsShown.map((s) => {
                const cm = committeeById.get(s.committee_id);
                const manages = can.managesCoverage(s.committee_id);
                const signups = av.signups.filter((x) => x.shift_id === s.id);
                const confirmed = signups.filter((x) => x.status === "confirmed").length;
                const mine = myMembershipIn(s.committee_id);
                const myStatusHere = mine ? (signups.find((x) => x.membership_id === mine.id)?.status ?? null) : null;
                const addable = people
                  .flatMap((p) => p.memberships.filter((m) => m.committee_id === s.committee_id && m.status === "active").map((m) => ({ value: m.id, label: nameOf(p) })))
                  .filter((o) => !signups.some((x) => x.membership_id === o.value))
                  .sort((a, b) => a.label.localeCompare(b.label));
                return (
                  <li key={s.id} className="space-y-2 rounded-lg border p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 text-sm font-medium">
                          {cm && <CommitteeTag name={cm.short_name} color={cm.color} />} <span className="truncate">{s.label}</span>
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatRange(s.starts_at, s.ends_at)}
                          {s.capacity ? (manages ? ` · ${confirmed}/${s.capacity} confirmed` : ` · ${s.capacity} places`) : manages ? ` · ${confirmed} confirmed` : ""}
                        </p>
                      </div>
                      {manages && <DeleteShiftButton id={s.id} label={s.label} />}
                    </div>
                    {signups.length > 0 && (
                      <ul className="space-y-0.5">
                        {signups
                          .map((x) => ({ ...x, name: personName(x.membership_id) }))
                          .sort((a, b) => a.status.localeCompare(b.status) || a.name.localeCompare(b.name))
                          .map((x) => (
                            <li key={x.membership_id} className="flex items-center justify-between gap-2 text-sm">
                              <span className="truncate">{x.name}</span>
                              <span className="flex items-center gap-1">
                                <Badge variant={x.status === "confirmed" ? "default" : "outline"} className="font-normal">{x.status === "confirmed" ? "Confirmed" : "Prefers"}</Badge>
                                {manages && <SignupControls shiftId={s.id} membershipId={x.membership_id} status={x.status} />}
                              </span>
                            </li>
                          ))}
                      </ul>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      {mine && <PreferButton shiftId={s.id} membershipId={mine.id} status={myStatusHere} />}
                      {manages && <AddToShift shiftId={s.id} people={addable} />}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <section className="space-y-2">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Team availability</h2>
            <p className="text-sm text-muted-foreground">
              {dayLabel(days[0]!)} – {dayLabel(days[DAYS - 1]!)} · {gridPeople.length} {gridPeople.length === 1 ? "person" : "people"} you can see
            </p>
          </div>
          <div className="flex items-center gap-1">
            <Button size="icon" variant="outline" aria-label="Earlier" nativeButton={false} render={<Link href={link({ start: addDays(start, -7) })} />}><ChevronLeftIcon /></Button>
            <Button variant="outline" nativeButton={false} render={<Link href={link({ start: undefined })} />} disabled={start === today}>Today</Button>
            <Button size="icon" variant="outline" aria-label="Later" nativeButton={false} render={<Link href={link({ start: addDays(start, 7) })} />}><ChevronRightIcon /></Button>
          </div>
        </div>
        <UrlFilters
          basePath="/availability"
          params={params}
          keep={["start"]}
          selects={[{ key: "committee", placeholder: "All committees", options: committees.map((c) => ({ value: c.id, label: c.name })) }]}
        />
        {/* contain: the 15-column grid scrolls inside its box instead of widening the page. */}
        <div className="relative overflow-x-auto rounded-xl border [contain:inline-size]">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b">
                <th scope="col" className="sticky left-0 z-10 min-w-36 bg-background p-2 text-left font-medium">Person</th>
                {days.map((d) => (
                  <th key={d} scope="col" className={`min-w-12 p-1 text-center font-medium ${d === today ? "text-primary" : "text-muted-foreground"}`}>
                    {dayLabel(d).replace(",", "").split(" ").slice(0, 2).join(" ")}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {gridPeople.map((p) => {
                const blocks = av.blocksOf.get(p.id) ?? [];
                const shifts = confirmedShifts(p.id);
                const st = av.statusOf.get(p.id);
                return (
                  <tr key={p.id} className="border-b last:border-0">
                    <th scope="row" className="sticky left-0 z-10 bg-background p-2 text-left font-normal">
                      <Link href={`/people/${p.id}`} className="block max-w-40 truncate text-sm hover:underline">{nameOf(p)}</Link>
                      {st && <span className="block truncate text-muted-foreground">{dutyStatusLabel(st.status)}{st.venue ? ` · ${st.venue}` : ""}</span>}
                    </th>
                    {days.map((d) => {
                      const state = dayState(blocks, d);
                      const onShift = blocksDuring(shifts, dayWindow(d));
                      const why = blocksDuring(blocks, dayWindow(d)).map((b) => `${reasonLabel(b.reason)}: ${blockLabel(b)}`);
                      const title = [...why, ...onShift.map((s) => `Shift: ${s.label}`)].join("\n") || "Available";
                      return (
                        <td key={d} title={title} className="p-0.5 text-center">
                          <span
                            className={`flex h-8 items-center justify-center rounded-md ${
                              state === "away" ? "bg-foreground/80 text-background" : state === "partly" ? "bg-foreground/15" : onShift.length ? "bg-muted" : ""
                            }`}
                          >
                            {state === "away" ? "Away" : state === "partly" ? "Part" : onShift.length ? "Shift" : ""}
                            <span className="sr-only">{title}</span>
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
              {gridPeople.length === 0 && (
                <tr><td colSpan={DAYS + 1} className="p-6 text-center text-muted-foreground">Nobody to show.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">
          <span className="font-medium text-foreground">Away</span> all day · <span className="font-medium text-foreground">Part</span> of the day · <span className="font-medium text-foreground">Shift</span> confirmed · blank = available. Hover or tap a cell for details. You see yourself and your team; team leaders their committee; coordinators and heads everyone.
        </p>
      </section>
    </div>
  );
}
