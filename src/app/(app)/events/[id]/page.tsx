import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AlertTriangleIcon, ExternalLinkIcon, LinkIcon, MapPinIcon, UserIcon } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getCommittees, getDirectory, getTeams } from "@/lib/people/queries";
import { awayFor, getAvailability } from "@/lib/availability/queries";
import { getWorkload, getWorkloadSettings, membershipIndex } from "@/lib/tasks/queries";
import { ACTIVE } from "@/lib/tasks/workflow";
import { dueBucket, formatDue, toIstInput } from "@/lib/tasks/dates";
import {
  coverUrl, eventAccess, getDuties, getEventConfig, getEventDetail, getEvents, getGearReservations, getMemberEquipment, type Duty,
} from "@/lib/events/queries";
import { clashingDuties, coverage, equipmentWarnings, formatDay, formatRange, formatTime, istDay } from "@/lib/events/schedule";
import { CONTENT_PHASES, CONTENT_STATUSES, EQUIPMENT_SOURCES, EQUIPMENT_STATUSES, PLANNER_SECTIONS, REQUEST_KINDS, isDeliverableDone, eventStatusLabel } from "@/lib/events/constants";
import { EQUIPMENT_CATEGORIES } from "@/lib/people/constants";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CommitteeTag } from "@/components/people/badges";
import { TaskStatusBadge } from "@/components/tasks/task-badges";
import { CoverageMeter, DeliverableBadge, DutyStatusBadge, EventStatusBadge } from "@/components/events/event-badges";
import { cn } from "@/lib/utils";
import { EventActions, JoinCommittee, Responsibilities, WithdrawCommittee } from "./event-ui";
import {
  ContentDialog, CreateTaskButton, DeliverableDialog, DutyActions, DutyDialog, EquipmentDialog, RemoveButton, RequirementDialog, ResolveRequest,
  type DutyContext,
} from "./planner-ui";

export const metadata: Metadata = { title: "Event" };
export const instant = false;

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" });
const label = <T extends readonly { value: string; label: string }[]>(list: T, v: string) => list.find((x) => x.value === v)?.label ?? v;

function Section({ title, children, action, description }: { title: string; children: React.ReactNode; action?: React.ReactNode; description?: string }) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-sm font-medium">{title}</h2>
          {description && <p className="text-xs text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
function Stat({ label, value, tone }: { label: string; value: React.ReactNode; tone?: "warn" | "bad" }) {
  return (
    <div className="rounded-xl border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("text-lg font-semibold tabular-nums", tone === "warn" && "text-amber-700 dark:text-amber-400", tone === "bad" && "text-destructive")}>{value}</p>
    </div>
  );
}
const Empty = ({ children }: { children: React.ReactNode }) => <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">{children}</p>;

export default async function EventPage({ params, searchParams }: PageProps<"/events/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const session = await getSession();
  if (!session.edition) notFound();
  const editionId = session.edition.id;
  const [detail, people, committees, teams, config, workload, settingsFor, allDuties, allEvents, memberGear, reservations, av] = await Promise.all([
    getEventDetail(id),
    getDirectory(editionId),
    getCommittees(editionId),
    getTeams(editionId),
    getEventConfig(),
    getWorkload(),
    getWorkloadSettings(),
    getDuties(editionId),
    getEvents(editionId),
    getMemberEquipment(),
    getGearReservations(editionId),
    getAvailability(editionId),
  ]);
  if (!detail) notFound();
  const { event, duties, requirements, deliverables, content, equipment, tasks, requests, activity } = detail;
  const can = eventAccess(session, teams);
  const manages = can.managesEvent(event);
  const now = new Date();

  const byMembership = membershipIndex(people);
  const personById = new Map(people.map((p) => [p.id, p]));
  const memberName = (mid: string | null) => {
    if (!mid) return "Unassigned";
    const p = byMembership.get(mid)?.person;
    return p ? (p.full_name ?? p.email) : "Former member";
  };
  const profileName = (pid: string | null) => {
    if (!pid) return "System";
    if (pid === session.profile.id) return "You";
    const p = personById.get(pid);
    return p ? (p.full_name ?? p.email) : "Someone";
  };
  const committeeById = new Map(committees.map((c) => [c.id, c]));
  const roleById = new Map(config.roles.map((r) => [r.id, r]));
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const typeById = new Map(config.deliverableTypes.map((t) => [t.id, t.name]));
  const taskById = new Map(tasks.map((t) => [t.id, t]));
  const eventById = new Map(allEvents.map((e) => [e.id, e]));
  const sessionLabel = (sid: string | null) => {
    const s = event.sessions.find((x) => x.id === sid);
    return s ? (s.title ?? formatDay(s.starts_at)) : null;
  };
  const participating = event.committees
    .map((c) => ({ ...committeeById.get(c.committee_id)!, responsibilities: detail.committees.find((x) => x.committee_id === c.committee_id)?.responsibilities ?? null }))
    .filter((c) => c.id)
    .sort((a, b) => a.name.localeCompare(b.name));
  const cov = coverage(requirements, duties);
  const personOf = (d: Duty) => byMembership.get(d.membership_id)?.person.id ?? d.membership_id;
  const clashes = clashingDuties(allDuties.map((d) => ({ ...d, person: personOf(d) })));

  const tabs = [{ key: "overview", label: "Overview" }, ...participating.map((c) => ({ key: c.id, label: c.short_name })), { key: "duties", label: "Duty schedule" }, { key: "activity", label: "Activity" }];
  const tab = tabs.some((t) => t.key === sp.tab) ? String(sp.tab) : "overview";
  const cover = await coverUrl(event.cover_path);
  const closed = event.status === "cancelled" || event.status === "completed";

  const activeTasks = tasks.filter((t) => ACTIVE.includes(t.status));
  const doneTasks = tasks.filter((t) => t.status === "completed" || t.status === "approved");
  const overdueTasks = tasks.filter((t) => dueBucket(t, now) === "overdue");
  const pendingDeliverables = deliverables.filter((d) => !isDeliverableDone(d.task_id ? taskById.get(d.task_id) : null, d.output_url));
  const joinable = committees.filter((c) => !event.committees.some((x) => x.committee_id === c.id) && (manages || can.managesCoverage(c.id)));

  // Everything a duty dialog needs for one committee.
  const dutyContext = (committeeId: string): DutyContext => {
    const full = can.managesCoverage(committeeId);
    const led = new Set(can.ledTeamsIn(committeeId).map((t) => t.id));
    const candidates = people
      .map((p) => ({ p, m: p.memberships.find((m) => m.committee_id === committeeId && m.status === "active") }))
      .filter(({ m }) => m && (full || m.team_ids.some((t) => led.has(t))))
      .map(({ p, m }) => ({ id: p.id, full_name: p.full_name, email: p.email, memberships: [m!], skills: p.skills, teamIds: m!.team_ids, away: awayFor(av.blocksOf, p.id) }));
    const busy: DutyContext["busy"] = {};
    for (const d of allDuties) {
      if (d.status === "cancelled" || d.status === "completed") continue;
      const pid = personOf(d);
      (busy[pid] ??= []).push({ id: d.id, from: d.reporting_at ?? d.starts_at, to: d.ends_at, label: `${eventById.get(d.event_id)?.code ?? "event"} ${formatTime(d.reporting_at ?? d.starts_at)}–${formatTime(d.ends_at)}` });
    }
    return {
      scope: { eventId: event.id, committeeId, editionId },
      roles: config.roles
        .filter((r) => r.committee_id === committeeId && r.is_active)
        .map((r) => {
          const req = requirements.find((q) => q.role_id === r.id);
          const c = req ? cov.byRequirement.get(req.id) : null;
          return { id: r.id, name: r.name, area: r.area, skill_id: r.skill_id, requirement: c ? `${c.assigned}/${c.required} filled` : undefined };
        }),
      sessions: event.sessions.map((s) => ({ id: s.id, label: s.title ?? formatDay(s.starts_at), date: istDay(s.starts_at), from: hhmm(s.starts_at), to: hhmm(s.ends_at), venue: s.venue ?? "" })),
      defaultVenue: event.venue ?? "",
      candidates,
      teams: teams.filter((t) => t.committee_id === committeeId && t.is_active && (full || led.has(t.id))).map((t) => ({ value: t.id, label: t.name })),
      activeCount: Object.fromEntries(workload.active),
      settings: settingsFor(committeeId),
      busy,
      canOverride: full,
    };
  };
  const dutyValue = (d: Duty) => ({
    ...d,
    date: istDay(d.starts_at),
    report: d.reporting_at ? hhmm(d.reporting_at) : "",
    from: hhmm(d.starts_at),
    to: hhmm(d.ends_at),
  });
  const membersOf = (committeeId: string) =>
    people
      .filter((p) => p.memberships.some((m) => m.committee_id === committeeId && m.status === "active"))
      .map((p) => ({ value: p.memberships.find((m) => m.committee_id === committeeId)!.id, label: p.full_name ?? p.email }))
      .sort((a, b) => a.label.localeCompare(b.label));
  const teamLead = (teamId: string | null) => {
    const t = teamId ? teamById.get(teamId) : null;
    return t?.lead_membership_id ? memberName(t.lead_membership_id) : null;
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      {/* ── Header ── */}
      <div className="flex flex-col gap-4 md:flex-row">
        {cover && (
          // eslint-disable-next-line @next/next/no-img-element -- user-uploaded poster from storage
          <img src={cover} alt={`${event.name} poster`} className="aspect-[4/5] w-28 shrink-0 rounded-lg border object-cover md:w-32" />
        )}
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-xs text-muted-foreground">
            <Link href="/events" className="hover:underline">Events</Link> / {event.code}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight">{event.name}</h1>
            <EventStatusBadge status={event.status} />
            {event.category_id && <Badge variant="secondary">{config.categories.find((c) => c.id === event.category_id)?.name}</Badge>}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span>{formatRange(event.starts_at, event.ends_at)}</span>
            <span className="flex items-center gap-1"><MapPinIcon className="size-3.5" />{event.venue ?? "Venue to be decided"}</span>
            {(event.coordinator_name || event.coordinator_profile_id) && (
              <span className="flex items-center gap-1">
                <UserIcon className="size-3.5" />
                {[event.coordinator_name, event.coordinator_profile_id && profileName(event.coordinator_profile_id)].filter(Boolean).join(" · ")}
              </span>
            )}
          </div>
          {event.status === "cancelled" && event.cancelled_reason && (
            <p className="text-sm text-muted-foreground">Cancelled: {event.cancelled_reason}</p>
          )}
          {manages && <EventActions eventId={event.id} status={event.status} canDelete={event.status === "draft"} hasCover={!!cover} />}
        </div>
      </div>

      <nav className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0" aria-label="Event sections">
        <ul className="flex min-w-max gap-1 border-b">
          {tabs.map((t) => (
            <li key={t.key}>
              <Link
                href={t.key === "overview" ? `/events/${event.id}` : `/events/${event.id}?tab=${t.key}`}
                scroll={false}
                className={cn("-mb-px block border-b-2 px-3 py-2 text-sm", tab === t.key ? "border-foreground font-medium" : "border-transparent text-muted-foreground hover:text-foreground")}
                aria-current={tab === t.key ? "page" : undefined}
              >
                {t.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {/* ── Overview ── */}
      {tab === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
            <Stat label="People on duty" value={cov.people} />
            <Stat label="Roles required" value={cov.total.required} />
            <Stat label="Roles filled" value={cov.total.assigned} />
            <Stat label="Unfilled" value={cov.total.unfilled} tone={cov.total.mandatoryGaps && !closed ? "warn" : undefined} />
            <Stat label="Active tasks" value={activeTasks.length} />
            <Stat label="Completed tasks" value={doneTasks.length} />
            <Stat label="Overdue tasks" value={overdueTasks.length} tone={overdueTasks.length ? "bad" : undefined} />
            <Stat label="Pending deliverables" value={pendingDeliverables.length} tone={pendingDeliverables.length && event.status === "completed" ? "warn" : undefined} />
          </div>
          <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium">
                {closed ? `Event ${eventStatusLabel(event.status).toLowerCase()}` : cov.total.required === 0 ? "No coverage requirements yet" : cov.total.mandatoryGaps > 0 ? `${cov.total.mandatoryGaps} mandatory role${cov.total.mandatoryGaps > 1 ? "s" : ""} still open` : "Coverage complete"}
              </p>
              <p className="text-xs text-muted-foreground">
                {cov.total.confirmed} of {cov.total.assigned} filled roles confirmed · {deliverables.length - pendingDeliverables.length} of {deliverables.length} deliverables done
              </p>
            </div>
            <div className="flex gap-6">
              <CoverageMeter assigned={cov.total.assigned} required={cov.total.required} gaps={closed ? 0 : cov.total.mandatoryGaps} />
              <span className="inline-flex min-w-28 flex-col gap-1">
                <span className="text-xs text-muted-foreground tabular-nums">{deliverables.length - pendingDeliverables.length} / {deliverables.length} delivered</span>
                <span className="h-1 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-emerald-600" style={{ width: `${deliverables.length ? ((deliverables.length - pendingDeliverables.length) / deliverables.length) * 100 : 0}%` }} /></span>
              </span>
            </div>
          </Card>

          <Section title="Committee coverage" action={!closed && <JoinCommittee eventId={event.id} editionId={editionId} options={joinable.map((c) => ({ value: c.id, label: c.name }))} />}>
            <div className="grid gap-3 lg:grid-cols-3">
              {participating.map((c) => {
                const cc = cov.byCommittee.get(c.id) ?? { required: 0, assigned: 0, confirmed: 0, unfilled: 0, mandatoryGaps: 0 };
                const cDuties = duties.filter((d) => d.committee_id === c.id && d.status !== "cancelled");
                const leads = [...new Set(cDuties.map((d) => teamLead(d.team_id)).filter(Boolean))];
                const members = [...new Set(cDuties.map((d) => memberName(d.membership_id)))];
                const cTasks = tasks.filter((t) => t.committee_id === c.id);
                const cDeliv = deliverables.filter((d) => d.committee_id === c.id);
                const cPending = cDeliv.filter((d) => !isDeliverableDone(d.task_id ? taskById.get(d.task_id) : null, d.output_url));
                const cReqs = requirements.filter((r) => r.committee_id === c.id);
                return (
                  <Card key={c.id} className="space-y-3 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <CommitteeTag name={c.name} color={c.color} />
                      <Link href={`/events/${event.id}?tab=${c.id}`} className="text-xs text-muted-foreground hover:underline">Open planner</Link>
                    </div>
                    <p className="line-clamp-3 text-sm text-muted-foreground">{c.responsibilities || "No responsibilities written yet."}</p>
                    <CoverageMeter assigned={cc.assigned} required={cc.required} gaps={closed ? 0 : cc.mandatoryGaps} className="w-full" />
                    {cReqs.length > 0 && (
                      <ul className="space-y-0.5 text-xs">
                        {cReqs.map((r) => {
                          const rc = cov.byRequirement.get(r.id)!;
                          return (
                            <li key={r.id} className="flex justify-between gap-2">
                              <span className="truncate">{roleById.get(r.role_id)?.name}</span>
                              <span className={cn("tabular-nums", rc.unfilled && r.mandatory && !closed ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground")}>{rc.assigned}/{rc.required}</span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                      <dt className="text-muted-foreground">Team leaders</dt><dd className="truncate">{leads.join(", ") || "—"}</dd>
                      <dt className="text-muted-foreground">On duty</dt><dd className="line-clamp-2">{members.join(", ") || "—"}</dd>
                      <dt className="text-muted-foreground">Tasks</dt><dd>{cTasks.filter((t) => ACTIVE.includes(t.status)).length} active · {cTasks.filter((t) => t.status === "completed" || t.status === "approved").length} done</dd>
                      <dt className="text-muted-foreground">Deliverables</dt><dd className={cn(cPending.length && event.status === "completed" && "text-amber-700 dark:text-amber-400")}>{cDeliv.length - cPending.length}/{cDeliv.length} done</dd>
                    </dl>
                  </Card>
                );
              })}
              {participating.length === 0 && <Empty>No committees are part of this event yet.</Empty>}
            </div>
          </Section>

          <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
            <div className="space-y-5">
              {[["About", event.description], ["Event requirements", event.requirements], ["Instructions", event.instructions], ["Venue details", event.venue_details]].map(([t, v]) =>
                v ? (
                  <Section key={t} title={t!}>
                    <p className="text-sm whitespace-pre-wrap">{v}</p>
                  </Section>
                ) : null,
              )}
              {event.reference_links.length > 0 && (
                <Section title="Reference documents">
                  <ul className="space-y-1">
                    {event.reference_links.map((l) => (
                      <li key={l.url}>
                        <a href={l.url} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-sm hover:underline"><LinkIcon className="size-3.5" />{l.title ?? l.url}</a>
                      </li>
                    ))}
                  </ul>
                </Section>
              )}
            </div>
            <div className="space-y-5">
              <Section title={event.sessions.length > 1 ? `Sessions (${event.sessions.length})` : "When"}>
                <ul className="space-y-2 text-sm">
                  {event.sessions.map((s) => (
                    <li key={s.id} className="rounded-lg border p-2">
                      {s.title && <p className="font-medium">{s.title}</p>}
                      <p className="text-muted-foreground">{formatRange(s.starts_at, s.ends_at)}</p>
                      {s.venue && <p className="text-muted-foreground">{s.venue}</p>}
                    </li>
                  ))}
                </ul>
              </Section>
              <Section title={`Tasks (${tasks.length})`}>
                {tasks.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No tasks linked yet. Create them from deliverables or content items.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {tasks.map((t) => (
                      <li key={t.id} className="flex items-center justify-between gap-2 text-sm">
                        <Link href={`/tasks/${t.id}`} className="truncate hover:underline">{t.title}</Link>
                        <TaskStatusBadge status={t.status} />
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
            </div>
          </div>
        </div>
      )}

      {/* ── One committee's planner ── */}
      {participating.map((c) => {
        if (tab !== c.id) return null;
        const full = can.managesCoverage(c.id);
        const assign = can.canAssign(c.id) && !closed;
        const ctx = assign ? dutyContext(c.id) : null;
        const scope = { eventId: event.id, committeeId: c.id, editionId };
        const roleOptions = config.roles.filter((r) => r.committee_id === c.id && r.is_active).map((r) => ({ value: r.id, label: `${r.area} · ${r.name}` }));
        const sessionOptions = event.sessions.map((s) => ({ value: s.id, label: s.title ?? formatDay(s.starts_at) }));
        const cReqs = requirements.filter((r) => r.committee_id === c.id);
        const cDuties = duties.filter((d) => d.committee_id === c.id);
        const areas = [...new Set(cDuties.map((d) => (d.role_id ? roleById.get(d.role_id)?.area : null) ?? "Other duties"))];
        const sections = PLANNER_SECTIONS[c.slug] ?? {};
        const members = membersOf(c.id);
        const cContent = content.filter((x) => x.committee_id === c.id);
        const cDeliv = deliverables.filter((x) => x.committee_id === c.id);
        const cGear = equipment.filter((x) => x.committee_id === c.id);
        const gearById = new Map(memberGear.map((g) => [g.id, g]));
        return (
          <div key={c.id} className="space-y-8">
            <Section title={`${c.name}: responsibilities`} action={full && !closed && <WithdrawCommittee eventId={event.id} committeeId={c.id} name={c.short_name} />}>
              <Responsibilities eventId={event.id} committeeId={c.id} value={c.responsibilities} canEdit={full} />
            </Section>

            <Section
              title="Coverage requirements"
              description="How many people each role needs. Recommendations use the role's skill; you make the final call."
              action={full && !closed && <RequirementDialog scope={scope} roles={roleOptions} sessions={sessionOptions} />}
            >
              {cReqs.length === 0 ? (
                <Empty>No requirements yet{full ? ": add the roles this event needs." : "."}</Empty>
              ) : (
                <div className="rounded-xl border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Role</TableHead>
                        <TableHead className="hidden sm:table-cell">Session</TableHead>
                        <TableHead>Filled</TableHead>
                        <TableHead className="hidden md:table-cell">Confirmed</TableHead>
                        <TableHead className="w-0" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {cReqs.map((r) => {
                        const rc = cov.byRequirement.get(r.id)!;
                        const role = roleById.get(r.role_id);
                        return (
                          <TableRow key={r.id}>
                            <TableCell className="whitespace-normal">
                              <span className="font-medium">{role?.name}</span>
                              <span className="block text-xs text-muted-foreground">{role?.area}{r.mandatory ? " · mandatory" : " · optional"}{r.notes ? ` · ${r.notes}` : ""}</span>
                            </TableCell>
                            <TableCell className="hidden text-sm text-muted-foreground sm:table-cell">{sessionLabel(r.session_id) ?? "Whole event"}</TableCell>
                            <TableCell><CoverageMeter assigned={rc.assigned} required={rc.required} gaps={r.mandatory && !closed ? rc.unfilled : 0} /></TableCell>
                            <TableCell className="hidden text-sm tabular-nums md:table-cell">{rc.confirmed}/{rc.required}</TableCell>
                            <TableCell>
                              <span className="flex justify-end">
                                {ctx && rc.unfilled > 0 && <DutyDialog ctx={ctx} preset={{ roleId: r.role_id, sessionId: r.session_id ?? undefined }} />}
                                {full && !closed && (
                                  <>
                                    <RequirementDialog scope={scope} roles={roleOptions} sessions={sessionOptions} value={r} />
                                    <RemoveButton kind="requirement" id={r.id} what="this requirement" />
                                  </>
                                )}
                              </span>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </Section>

            <Section
              title="Coverage sheet"
              description={`Everyone ${c.short_name} has on this event, by area. Times in IST.`}
              action={ctx && <DutyDialog ctx={ctx} triggerLabel="Assign duty" />}
            >
              {cDuties.length === 0 ? (
                <Empty>Nobody assigned yet.</Empty>
              ) : (
                areas.map((area) => {
                  const list = cDuties
                    .filter((d) => ((d.role_id ? roleById.get(d.role_id)?.area : null) ?? "Other duties") === area)
                    .sort((a, b) => Number(a.status === "cancelled") - Number(b.status === "cancelled") || a.starts_at.localeCompare(b.starts_at));
                  return (
                    <div key={area} className="space-y-1.5">
                      <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{area}</h3>
                      <div className="rounded-xl border">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Member</TableHead>
                              <TableHead>Responsibility</TableHead>
                              <TableHead>Report · time</TableHead>
                              <TableHead className="hidden lg:table-cell">Location</TableHead>
                              <TableHead className="hidden md:table-cell">Team</TableHead>
                              <TableHead>Status</TableHead>
                              <TableHead className="w-0" />
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {list.map((d) => {
                              const canManage = !closed && (full || (!!d.team_id && can.ledTeams.some((t) => t.id === d.team_id)));
                              return (
                                <TableRow key={d.id} className={cn(d.status === "cancelled" && "text-muted-foreground")}>
                                  <TableCell className="font-medium">{memberName(d.membership_id)}</TableCell>
                                  <TableCell className="max-w-56 whitespace-normal">
                                    {d.responsibility}
                                    {(d.override_reason || clashes.has(d.id)) && d.status !== "cancelled" && (
                                      <span className="flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400" title={d.override_reason ?? undefined}>
                                        <AlertTriangleIcon className="size-3" /> Overlaps another duty{d.override_reason ? ` (override: ${d.override_reason})` : ""}
                                      </span>
                                    )}
                                    {d.equipment_notes && <span className="block text-xs text-muted-foreground">Gear: {d.equipment_notes}</span>}
                                  </TableCell>
                                  <TableCell className="text-sm whitespace-normal">
                                    {d.reporting_at && <span className="block text-xs text-muted-foreground">Report {formatTime(d.reporting_at)}</span>}
                                    {istDay(d.starts_at) !== istDay(event.starts_at ?? d.starts_at) || event.sessions.length > 1 ? `${formatDay(d.starts_at)}, ` : ""}
                                    {formatTime(d.starts_at)}–{formatTime(d.ends_at)}
                                  </TableCell>
                                  <TableCell className="hidden text-sm lg:table-cell">{d.location ?? "—"}</TableCell>
                                  <TableCell className="hidden text-sm text-muted-foreground md:table-cell">{d.team_id ? teamById.get(d.team_id)?.name : "—"}</TableCell>
                                  <TableCell><DutyStatusBadge status={d.status} /></TableCell>
                                  <TableCell>
                                    <span className="flex justify-end">
                                      {canManage && ctx && d.status !== "cancelled" && d.status !== "completed" && <DutyDialog ctx={ctx} value={dutyValue(d)} />}
                                      <DutyActions id={d.id} status={d.status} canManage={canManage} />
                                    </span>
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    </div>
                  );
                })
              )}
            </Section>

            {sections.content && (
              <Section title="Content schedule" description="What goes out when. Approval runs on each item's task." action={full && !closed && <ContentDialog scope={scope} members={members} />}>
                {cContent.length === 0 ? (
                  <Empty>No content planned yet.</Empty>
                ) : (
                  <div className="rounded-xl border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Phase</TableHead>
                          <TableHead>Content</TableHead>
                          <TableHead className="hidden md:table-cell">Responsible</TableHead>
                          <TableHead>Publish</TableHead>
                          <TableHead className="hidden sm:table-cell">Status</TableHead>
                          <TableHead>Approval</TableHead>
                          <TableHead className="w-0" />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {[...cContent]
                          .sort((a, b) => CONTENT_PHASES.findIndex((p) => p.value === a.phase) - CONTENT_PHASES.findIndex((p) => p.value === b.phase) || (a.planned_at ?? "").localeCompare(b.planned_at ?? ""))
                          .map((x) => {
                            const task = x.task_id ? taskById.get(x.task_id) : null;
                            return (
                              <TableRow key={x.id}>
                                <TableCell className="text-xs text-muted-foreground">{label(CONTENT_PHASES, x.phase)}</TableCell>
                                <TableCell className="max-w-64 whitespace-normal">
                                  {x.title}
                                  {x.reference_url && <a href={x.reference_url} target="_blank" rel="noreferrer" className="ml-1 inline-flex align-middle text-muted-foreground hover:text-foreground" aria-label="Reference"><ExternalLinkIcon className="size-3" /></a>}
                                </TableCell>
                                <TableCell className="hidden text-sm md:table-cell">{memberName(x.membership_id)}</TableCell>
                                <TableCell className="text-sm">{x.planned_at ? formatDue(x.planned_at, now) : "—"}</TableCell>
                                <TableCell className="hidden sm:table-cell"><Badge variant="outline">{label(CONTENT_STATUSES, x.status)}</Badge></TableCell>
                                <TableCell>
                                  {task ? <Link href={`/tasks/${task.id}`}><DeliverableBadge task={task} /></Link> : full && !closed ? <CreateTaskButton kind="content" id={x.id} /> : <DeliverableBadge task={null} />}
                                </TableCell>
                                <TableCell>
                                  {full && (
                                    <span className="flex justify-end">
                                      <ContentDialog scope={scope} members={members} value={{ ...x, planned_at: toIstInput(x.planned_at) }} />
                                      <RemoveButton kind="content" id={x.id} what="this content item" />
                                    </span>
                                  )}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </Section>
            )}

            <Section
              title={sections.creativeColumns ? "Creative requirements & deliverables" : "Deliverables"}
              description="Status comes from each item's task (submissions, revisions, approval)."
              action={full && <DeliverableDialog scope={scope} members={members} types={config.deliverableTypes.filter((t) => t.committee_id === c.id && t.is_active).map((t) => ({ value: t.id, label: t.name }))} creative={!!sections.creativeColumns} />}
            >
              {cDeliv.length === 0 ? (
                <Empty>No deliverables listed yet.</Empty>
              ) : (
                <div className="rounded-xl border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Deliverable</TableHead>
                        <TableHead className="hidden md:table-cell">{sections.creativeColumns ? "Designer" : "Responsible"}</TableHead>
                        {sections.creativeColumns && <TableHead className="hidden lg:table-cell">Format · size</TableHead>}
                        <TableHead>Deadline</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="w-0" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {cDeliv.map((d) => {
                        const task = d.task_id ? taskById.get(d.task_id) : null;
                        return (
                          <TableRow key={d.id}>
                            <TableCell className="max-w-64 whitespace-normal">
                              <span className="font-medium">{d.name}</span>
                              <span className="block text-xs text-muted-foreground">
                                {d.type_id ? typeById.get(d.type_id) : "Other"}
                                {d.output_url && <> · <a href={d.output_url} target="_blank" rel="noreferrer" className="hover:underline">delivered link</a></>}
                              </span>
                            </TableCell>
                            <TableCell className="hidden text-sm md:table-cell">{memberName(d.membership_id)}</TableCell>
                            {sections.creativeColumns && <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">{[d.format, d.dimensions].filter(Boolean).join(" · ") || "—"}</TableCell>}
                            <TableCell className={cn("text-sm", d.due_at && !isDeliverableDone(task, d.output_url) && Date.parse(d.due_at) < now.getTime() && "text-destructive")}>{d.due_at ? formatDue(d.due_at, now) : "—"}</TableCell>
                            <TableCell>
                              {task ? (
                                <Link href={`/tasks/${task.id}`} title={task.title}><DeliverableBadge task={task} /></Link>
                              ) : (
                                <DeliverableBadge task={null} outputUrl={d.output_url} />
                              )}
                            </TableCell>
                            <TableCell>
                              <span className="flex justify-end">
                                {full && !task && !d.output_url && <CreateTaskButton kind="deliverable" id={d.id} />}
                                {full && (
                                  <>
                                    <DeliverableDialog
                                      scope={scope}
                                      members={members}
                                      types={config.deliverableTypes.filter((t) => t.committee_id === c.id).map((t) => ({ value: t.id, label: t.name }))}
                                      creative={!!sections.creativeColumns}
                                      value={{ ...d, due_at: toIstInput(d.due_at) }}
                                    />
                                    <RemoveButton kind="deliverable" id={d.id} what="this deliverable" />
                                  </>
                                )}
                              </span>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </Section>

            {sections.equipment && (
              <Section
                title="Equipment plan"
                description="Members' listed gear is never assumed available: confirm each item with its owner."
                action={full && !closed && (
                  <EquipmentDialog
                    scope={scope}
                    members={members}
                    memberGear={memberGear.map((g) => ({ value: g.id, label: `${g.name} · ${profileName(g.profile_id)}`, category: g.category, availability: g.availability }))}
                    duties={cDuties.filter((d) => d.status !== "cancelled").map((d) => ({ value: d.id, label: `${memberName(d.membership_id)} · ${d.responsibility}` }))}
                  />
                )}
              >
                {cGear.length === 0 ? (
                  <Empty>No equipment planned yet.</Empty>
                ) : (
                  <div className="rounded-xl border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Item</TableHead>
                          <TableHead className="hidden md:table-cell">Owner / provider</TableHead>
                          <TableHead className="hidden md:table-cell">Responsible</TableHead>
                          <TableHead className="hidden lg:table-cell">Reserved</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="w-0" />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {cGear.map((g) => {
                          const owned = g.member_equipment_id ? gearById.get(g.member_equipment_id) : null;
                          const warnings = g.status === "returned" ? [] : equipmentWarnings(g, owned, reservations);
                          const duty = g.assignment_id ? duties.find((d) => d.id === g.assignment_id) : null;
                          return (
                            <TableRow key={g.id}>
                              <TableCell className="max-w-64 whitespace-normal">
                                <span className="font-medium">{g.quantity > 1 ? `${g.quantity} × ` : ""}{g.item}</span>
                                <span className="block text-xs text-muted-foreground">
                                  {label(EQUIPMENT_CATEGORIES, g.category)}
                                  {duty && ` · for ${memberName(duty.membership_id)}`}
                                  {g.notes && ` · ${g.notes}`}
                                </span>
                                {warnings.map((w) => (
                                  <span key={w} className="flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400"><AlertTriangleIcon className="size-3" />{w}</span>
                                ))}
                              </TableCell>
                              <TableCell className="hidden text-sm md:table-cell">{owned ? profileName(owned.profile_id) : (g.provider ?? label(EQUIPMENT_SOURCES, g.source))}</TableCell>
                              <TableCell className="hidden text-sm md:table-cell">{g.responsible_membership_id ? memberName(g.responsible_membership_id) : "—"}</TableCell>
                              <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
                                {g.reserved_from ? `${formatTime(g.reserved_from)} ${formatDay(g.reserved_from)}` : "—"}
                                {g.return_by && <span className="block">return {formatTime(g.return_by)} {formatDay(g.return_by)}</span>}
                              </TableCell>
                              <TableCell><Badge variant="outline" className={cn(g.status === "confirmed" && "text-emerald-700 dark:text-emerald-400", g.status === "unavailable" && "text-destructive")}>{label(EQUIPMENT_STATUSES, g.status)}</Badge></TableCell>
                              <TableCell>
                                {full && (
                                  <span className="flex justify-end">
                                    <EquipmentDialog
                                      scope={scope}
                                      members={members}
                                      memberGear={memberGear.map((x) => ({ value: x.id, label: `${x.name} · ${profileName(x.profile_id)}`, category: x.category, availability: x.availability }))}
                                      duties={cDuties.filter((d) => d.status !== "cancelled").map((d) => ({ value: d.id, label: `${memberName(d.membership_id)} · ${d.responsibility}` }))}
                                      value={{ ...g, reserved_from: toIstInput(g.reserved_from), return_by: toIstInput(g.return_by) }}
                                    />
                                    <RemoveButton kind="equipment" id={g.id} what="this equipment line" />
                                  </span>
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </Section>
            )}
          </div>
        );
      })}

      {/* ── Event-wise duty schedule ── */}
      {tab === "duties" && (
        <div className="space-y-6">
          {requests.filter((r) => r.status === "open").length > 0 && (
            <Section title="Open change requests">
              <ul className="space-y-2">
                {requests
                  .filter((r) => r.status === "open")
                  .map((r) => {
                    const d = duties.find((x) => x.id === r.assignment_id);
                    const canResolve = !!d && can.managesCoverage(d.committee_id);
                    return (
                      <li key={r.id}>
                        <Card className="space-y-2 border-amber-600/30 p-3">
                          <p className="text-sm">
                            <span className="font-medium">{profileName(r.requested_by)}</span> · {d?.responsibility} ·{" "}
                            <span className="text-muted-foreground">{label(REQUEST_KINDS, r.kind)}</span>
                          </p>
                          <p className="text-sm text-muted-foreground">&ldquo;{r.message}&rdquo;</p>
                          {canResolve ? <ResolveRequest id={r.id} /> : <p className="text-xs text-muted-foreground">Waiting for a coordinator or head.</p>}
                        </Card>
                      </li>
                    );
                  })}
              </ul>
            </Section>
          )}
          <Section title="Who reports where and when" description="All committees, sorted by reporting time (IST).">
            {duties.filter((d) => d.status !== "cancelled").length === 0 ? (
              <Empty>No duties yet.</Empty>
            ) : (
              [...new Set(duties.filter((d) => d.status !== "cancelled").map((d) => istDay(d.reporting_at ?? d.starts_at)))].sort().map((day) => (
                <div key={day} className="space-y-2">
                  <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{formatDay(`${day}T06:30:00Z`)}</h3>
                  <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                    {duties
                      .filter((d) => d.status !== "cancelled" && istDay(d.reporting_at ?? d.starts_at) === day)
                      .sort((a, b) => (a.reporting_at ?? a.starts_at).localeCompare(b.reporting_at ?? b.starts_at))
                      .map((d) => {
                        const cm = committeeById.get(d.committee_id);
                        return (
                          <li key={d.id} className="rounded-xl border p-3">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-base font-semibold tabular-nums">{formatTime(d.reporting_at ?? d.starts_at)}</p>
                                <p className="truncate font-medium">{memberName(d.membership_id)}</p>
                              </div>
                              <DutyStatusBadge status={d.status} />
                            </div>
                            <p className="mt-1 text-sm">{d.responsibility}</p>
                            <p className="text-xs text-muted-foreground">
                              {formatTime(d.starts_at)}–{formatTime(d.ends_at)} · {d.location ?? event.venue ?? "Venue TBD"}
                            </p>
                            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                              {cm && <CommitteeTag name={cm.short_name} color={cm.color} />}
                              {teamLead(d.team_id) && <span>Lead: {teamLead(d.team_id)}</span>}
                              {clashes.has(d.id) && <span className="flex items-center gap-1 text-amber-700 dark:text-amber-400"><AlertTriangleIcon className="size-3" /> overlaps</span>}
                            </div>
                          </li>
                        );
                      })}
                  </ul>
                </div>
              ))
            )}
          </Section>
        </div>
      )}

      {/* ── Activity ── */}
      {tab === "activity" && (
        <Section title="Activity" description="Every change to this event and its duties.">
          {activity.length === 0 ? (
            <Empty>Nothing yet.</Empty>
          ) : (
            <ol className="space-y-2">
              {activity.map((a) => {
                const d = a.details as Record<string, unknown>;
                const duty = a.assignment_id ? duties.find((x) => x.id === a.assignment_id) : null;
                const what = duty ? `${duty.responsibility} (${memberName(duty.membership_id)})` : "";
                const cm = a.committee_id ? committeeById.get(a.committee_id)?.short_name : null;
                const msg = (() => {
                  switch (a.action) {
                    case "created": return "created the event";
                    case "status": return `changed the status to ${eventStatusLabel(String(d.to))}${d.to === "cancelled" && d.reason ? `: ${d.reason}` : ""}`;
                    case "time": return `moved the event to ${formatRange(String(d.to), String(d.ends))}`;
                    case "venue": return `changed the venue to ${d.to ?? "to be decided"}`;
                    case "edited": return `edited ${(d.fields as string[]).join(", ")}`;
                    case "committee_added": return `added ${cm}`;
                    case "committee_removed": return `withdrew ${cm}`;
                    case "responsibilities": return `updated ${cm}'s responsibilities`;
                    case "requirement_insert": return `${cm} now needs ${d.count} × ${d.role}`;
                    case "requirement_update": return `${cm} changed ${d.role} to ${d.count}`;
                    case "requirement_delete": return `${cm} removed the ${d.role} requirement`;
                    case "duty_assigned": return `assigned ${what}${d.override ? ` — clash overridden: ${d.override}` : ""}`;
                    case "duty_reassigned": return `reassigned ${duty?.responsibility} from ${profileName(String(d.from))} to ${profileName(String(d.to))}`;
                    case "duty_rescheduled": return `rescheduled ${what}`;
                    case "duty_cancelled": return `cancelled ${what}${d.reason ? `: ${d.reason}` : ""}`;
                    case "duty_restored": return `restored ${what}`;
                    case "duty_confirmed": return `confirmed ${what}`;
                    case "duty_completed": return `marked ${what} done`;
                    case "duty_edited": return `edited ${what}`;
                    case "change_requested": return `asked to change ${what}: “${d.message}”`;
                    case "change_approved": return `approved the change request for ${what}${d.note ? `: ${d.note}` : ""}`;
                    case "change_declined": return `declined the change request for ${what}${d.note ? `: ${d.note}` : ""}`;
                    default: return a.action.replaceAll("_", " ");
                  }
                })();
                return (
                  <li key={a.id} className="flex gap-3 text-sm">
                    <span className="w-28 shrink-0 text-xs text-muted-foreground tabular-nums">{formatDue(a.created_at, now)}</span>
                    <span><span className="font-medium">{profileName(a.actor_id)}</span> {msg}</span>
                  </li>
                );
              })}
            </ol>
          )}
        </Section>
      )}
    </div>
  );
}
