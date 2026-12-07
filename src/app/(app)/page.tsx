import Link from "next/link";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fetchAll, getCommittees, getDirectory, getMyProfile, getTaxonomy, getTeams, type DirectoryPerson } from "@/lib/people/queries";
import { access } from "@/lib/people/access";
import { completion } from "@/lib/people/completion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CommitteeTag, Level, RoleBadge } from "@/components/people/badges";
import { DueLabel, TaskStatusBadge, WorkloadBadge } from "@/components/tasks/task-badges";
import { getTasks, getWorkload, getWorkloadSettings, taskAccess, type TaskRow } from "@/lib/tasks/queries";
import { dueBucket } from "@/lib/tasks/dates";
import { ACTIVE, STATUSES, isActive } from "@/lib/tasks/workflow";
import { workloadLevel, WORKLOAD_LABEL, type WorkloadLevel } from "@/lib/tasks/workload";
import { getDuties, getEvents, getOpenRequests, getRequirements, type Duty, type EventRow, type RequirementRow } from "@/lib/events/queries";
import { coverage, eventTiming, formatDay, formatTime, istDay } from "@/lib/events/schedule";
import { DutyStatusBadge } from "@/components/events/event-badges";
import { getAvailability } from "@/lib/availability/queries";
import { blocksDuring, dayState, dutyStatusLabel } from "@/lib/availability/availability";
import { OPEN_REQUEST } from "@/lib/requests/requests";
import { activityLabel } from "@/lib/projects/projects";
import { formatDateTime } from "@/lib/tasks/dates";

export const instant = false;

/** A short list of tasks with status and deadline. */
function TaskList({ tasks, now, empty }: { tasks: TaskRow[]; now: Date; empty: string }) {
  if (!tasks.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="space-y-2">
      {tasks.map((t) => (
        <li key={t.id} className="flex items-center justify-between gap-2 text-sm">
          <Link href={`/tasks/${t.id}`} className="min-w-0 truncate hover:underline">{t.title}</Link>
          <span className="flex shrink-0 items-center gap-2 text-xs">
            <DueLabel task={t} now={now} />
            <TaskStatusBadge status={t.status} className="hidden sm:inline-flex" />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Recent activity lines (from activity_feed). A plain function, not a component, for the React Compiler. */
function feedList(rows: { at: string; action: string; label: string; kind: string; task_id: string | null; event_id: string | null; project_id: string | null; asset_id: string | null; request_id: string | null }[]) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">Nothing recent.</p>;
  const href = (r: (typeof rows)[number]) =>
    r.task_id ? `/tasks/${r.task_id}` : r.request_id ? `/requests/${r.request_id}` : r.asset_id ? `/assets/${r.asset_id}` : r.project_id ? `/projects/${r.project_id}` : r.event_id ? `/events/${r.event_id}` : "#";
  return (
    <ul className="divide-y text-sm">
      {rows.map((r, i) => (
        <li key={i} className="flex items-center justify-between gap-2 py-1.5">
          <span className="min-w-0 truncate">
            <Link href={href(r)} className="font-medium hover:underline">{r.label}</Link>{" "}
            <span className="text-muted-foreground">{r.action.startsWith("status:") ? `→ ${r.action.slice(7).replace(/_/g, " ")}` : activityLabel(r.action)}</span>
          </span>
          <span className="shrink-0 text-xs text-muted-foreground">{formatDateTime(r.at)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Fail loudly: a query error must never show up as a zero on the dashboard. */
const rows = <T,>(r: { data: T[] | null; error: unknown }) => {
  if (r.error) throw r.error;
  return r.data ?? [];
};

const byDue = (a: TaskRow, b: TaskRow) => (a.due_at ? Date.parse(a.due_at) : Infinity) - (b.due_at ? Date.parse(b.due_at) : Infinity);

/** A row of plain numbers: the dashboard's only "stat" element, kept deliberately small. */
function Stats({ items }: { items: { label: string; value: number | string; href?: string; tone?: string }[] }) {
  return (
    <dl className={`grid grid-cols-2 divide-x divide-y rounded-xl border sm:divide-y-0 ${items.length === 5 ? "sm:grid-cols-5" : "sm:grid-cols-4"}`}>
      {items.map((s) => (
        <div key={s.label} className="p-3">
          <dt className="text-xs text-muted-foreground">{s.label}</dt>
          <dd className={`mt-0.5 text-xl font-semibold tabular-nums ${s.tone ?? ""}`}>
            {s.href ? <Link href={s.href} className="hover:underline">{s.value}</Link> : s.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export default async function HomePage() {
  const session = await getSession();
  const { profile, edition, memberships } = session;
  const can = access(session);
  const firstName = (profile.full_name ?? profile.email).split(/[\s@]/)[0];
  const supabase = await createClient();

  const [me, taxonomy, committees, teams, people, tasks, workload, bandsFor, events, duties, reqs, openRequests] = await Promise.all([
    getMyProfile(profile.id),
    getTaxonomy(),
    getCommittees(edition?.id),
    getTeams(edition?.id),
    edition ? getDirectory(edition.id) : Promise.resolve([] as DirectoryPerson[]),
    edition ? getTasks(edition.id) : Promise.resolve([] as TaskRow[]),
    getWorkload(),
    getWorkloadSettings(),
    edition ? getEvents(edition.id) : Promise.resolve([] as EventRow[]),
    edition ? getDuties(edition.id) : Promise.resolve([] as Duty[]),
    edition ? getRequirements(edition.id) : Promise.resolve([] as RequirementRow[]),
    getOpenRequests(),
  ]);
  const now = new Date();
  const tc = taskAccess(session, teams);
  // Phase 6 operations data: all RLS-bound, counted from real rows.
  const myMembershipIds = memberships.map((m) => m.id);
  const [avail, opsProjects, projectInvites, myProjectRows, requests, inReview, notes, feed] = edition
    ? await Promise.all([
        getAvailability(edition.id),
        supabase.from("projects").select("id, name, status, committee_id").eq("edition_id", edition.id).then(rows),
        supabase.from("project_committees").select("committee_id").eq("edition_id", edition.id).eq("status", "invited").then(rows),
        myMembershipIds.length
          ? supabase.from("project_members").select("project_id").in("membership_id", myMembershipIds).then(rows)
          : Promise.resolve([]),
        supabase.from("support_requests").select("id, status, from_committee_id, to_committee_id").eq("edition_id", edition.id).then(rows),
        supabase.from("assets").select("committee_id").eq("edition_id", edition.id).eq("status", "under_review").then(rows),
        supabase.from("notifications").select("id, title, link, read_at, created_at").eq("profile_id", profile.id).order("created_at", { ascending: false }).limit(5).then(rows),
        can.anyAtLeast("coordinator")
          ? supabase.rpc("activity_feed", { p_edition: edition.id, p_limit: 60 }).then(rows)
          : Promise.resolve([]),
      ])
    : [null, [], [], [], [], [], [], []];
  const today = istDay(now);
  const awayToday = (pid: string) => dayState(avail?.blocksOf.get(pid) ?? [], today) === "away";
  const openReq = (r: { status: string }) => OPEN_REQUEST.includes(r.status as never);
  const liveEvents = events.filter((e) => eventTiming(e, now) === "ongoing");
  // project_members links to projects only through project_committees, so match ids against the loaded list.
  const myProjectIds = new Set((myProjectRows as { project_id: string }[]).map((r) => r.project_id));
  const myProjects = opsProjects.filter((p) => myProjectIds.has(p.id) && p.status !== "completed" && p.status !== "cancelled");

  const overdue = (t: TaskRow) => dueBucket(t, now) === "overdue";
  const waitingReview = (t: TaskRow) => t.status === "submitted" || t.status === "under_review";
  const mineTasks = tasks.filter((t) => tc.assigned(t));
  const myOpen = mineTasks.filter((t) => isActive(t.status)).sort(byDue);
  const loadOf = (personId: string, committeeId: string) => {
    const n = workload.active.get(personId) ?? 0;
    return { n, level: workloadLevel(n, bandsFor(committeeId)) };
  };
  const skillById = new Map(taxonomy.skills.map((s) => [s.id, s]));
  const kindCount = (skills: { skill_id: string; proficiency: number | null }[], kind: string) =>
    skills.filter((s) => skillById.get(s.skill_id)?.kind === kind).length;
  const mine = completion({
    ...me.details,
    skillCount: kindCount(me.skills, "skill"),
    softwareCount: kindCount(me.skills, "software"),
    portfolioCount: me.portfolio.length,
  });

  // Committees this user oversees (coordinator+); super admins see the whole edition instead.
  const overseen = committees.filter((c) => !can.isSuper && can.atLeast(c.id, "coordinator"));
  const showOrg = can.isSuper;
  const needsAdminData = edition && (showOrg || overseen.length > 0);

  let pendingInvites: { committee_id: string }[] = [];
  let incomplete = new Map<string, number>();
  if (needsAdminData) {
    const [inv, profiles, privs, portfolio] = await Promise.all([
      supabase
        .from("invites")
        .select("committee_id")
        .eq("edition_id", edition.id)
        .is("accepted_at", null)
        .is("revoked_at", null)
        .gt("expires_at", new Date().toISOString()),
      fetchAll((a, b) => supabase.from("profiles").select("id, avatar_url, department, year_of_study, section, bio").range(a, b)),
      fetchAll((a, b) => supabase.from("profile_private").select("profile_id, phone").range(a, b)),
      fetchAll((a, b) => supabase.from("portfolio_items").select("profile_id").range(a, b)),
    ]);
    pendingInvites = inv.data ?? [];
    const phone = new Map(privs.map((p) => [p.profile_id, p.phone]));
    const folio = new Map<string, number>();
    for (const p of portfolio) folio.set(p.profile_id, (folio.get(p.profile_id) ?? 0) + 1);
    const byId = new Map(people.map((p) => [p.id, p]));
    incomplete = new Map(
      profiles
        .filter((p) => byId.has(p.id))
        .map((p) => {
          const d = byId.get(p.id)!;
          return [
            p.id,
            completion({
              ...p,
              phone: phone.has(p.id) ? phone.get(p.id)! : undefined,
              skillCount: kindCount(d.skills, "skill"),
              softwareCount: kindCount(d.skills, "software"),
              portfolioCount: folio.get(p.id) ?? 0,
            }).percent,
          ] as const;
        })
        .filter(([, pct]) => pct < 100),
    );
  }

  const activeIn = (committeeId?: string) =>
    people.filter((p) => p.memberships.some((m) => m.status === "active" && (!committeeId || m.committee_id === committeeId)));
  const myTeams = teams.filter((t) =>
    people.find((p) => p.id === profile.id)?.memberships.some((m) => m.team_ids.includes(t.id)),
  );
  const topMine = me.skills
    .filter((s) => s.proficiency !== null && skillById.has(s.skill_id))
    .sort((a, b) => b.proficiency! - a.proficiency!)
    .slice(0, 6);

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Welcome, {firstName}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {edition ? `${edition.name} workspace` : "No edition is active yet. A super admin needs to create one."}
        </p>
      </div>

      {liveEvents.length > 0 && (
        <Link href="/now" className="flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm hover:bg-muted/50">
          <span className="flex items-center gap-2"><span className="size-2 rounded-full bg-emerald-500" aria-hidden /> {liveEvents.length} event{liveEvents.length > 1 ? "s" : ""} live now: {liveEvents.slice(0, 3).map((e) => e.name).join(", ")}</span>
          <span className="shrink-0 text-muted-foreground">Now &amp; Next →</span>
        </Link>
      )}

      {/* Member view: everyone sees their own profile summary. */}
      <section className="grid gap-4 lg:grid-cols-3">
        <Card size="sm" className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Your profile</CardTitle>
            <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/settings/profile" />}>
              Edit
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <div className="flex items-center justify-between text-sm">
                <span>{mine.percent}% complete</span>
                {mine.missing[0] && (
                  <Link href={`/settings/profile?tab=${mine.missing[0].tab}`} className="text-muted-foreground hover:text-foreground hover:underline">
                    Next: {mine.missing[0].label.toLowerCase()}
                  </Link>
                )}
              </div>
              <Progress value={mine.percent} className="mt-2" aria-label="Profile completion" />
            </div>
            {memberships.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {profile.is_super_admin ? "You're a Super Admin with no committee membership this edition." : "No memberships yet."}
              </p>
            ) : (
              <ul className="space-y-2">
                {memberships.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-center gap-2 text-sm">
                    <Link href={`/committees/${m.committee.slug}`} className="hover:underline">
                      <CommitteeTag name={m.committee.name} color={m.committee.color} />
                    </Link>
                    <RoleBadge role={m.role} />
                    {myTeams
                      .filter((t) => t.committee_id === m.committee.id)
                      .map((t) => (
                        <Link key={t.id} href={`/teams/${t.id}`}>
                          <Badge variant="secondary" className="font-normal hover:bg-secondary/70">{t.name}</Badge>
                        </Link>
                      ))}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card size="sm">
          <CardHeader><CardTitle>Your top skills &amp; software</CardTitle></CardHeader>
          <CardContent>
            {topMine.length ? (
              <ul className="space-y-1.5">
                {topMine.map((s) => (
                  <li key={s.skill_id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate">{skillById.get(s.skill_id)!.name}</span>
                    <Level value={s.proficiency} showLabel={false} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
                <Link href="/settings/profile?tab=skills" className="underline underline-offset-4">Add your skills</Link> so heads can find you for work that fits.
              </p>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Member view: my tasks. */}
      {memberships.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium">My tasks</h2>
            <Link href="/my-work" className="text-sm text-muted-foreground hover:text-foreground hover:underline">All my work</Link>
          </div>
          <Stats
            items={[
              { label: "Open", value: myOpen.length, href: "/my-work" },
              { label: "Due today", value: myOpen.filter((t) => dueBucket(t, now) === "today").length, href: "/my-work?due=today" },
              { label: "Overdue", value: myOpen.filter(overdue).length, href: "/my-work?due=overdue", tone: myOpen.some(overdue) ? "text-destructive" : "" },
              { label: "Revision requests", value: myOpen.filter((t) => t.status === "revision_required").length, href: "/my-work?status=revision_required" },
              { label: "Completed", value: mineTasks.filter((t) => t.status === "completed" || t.status === "approved").length, href: "/my-work?status=completed" },
            ]}
          />
          <div className="grid gap-4 lg:grid-cols-2">
            <Card size="sm">
              <CardHeader><CardTitle>Upcoming deadlines</CardTitle></CardHeader>
              <CardContent>
                <TaskList tasks={myOpen.filter((t) => !waitingReview(t)).slice(0, 6)} now={now} empty="Nothing on your plate right now." />
              </CardContent>
            </Card>
            <Card size="sm">
              <CardHeader><CardTitle>Waiting for review</CardTitle></CardHeader>
              <CardContent>
                <TaskList tasks={myOpen.filter(waitingReview).slice(0, 6)} now={now} empty="No submissions waiting." />
              </CardContent>
            </Card>
          </div>
        </section>
      )}

      {/* Member view: availability, projects, notifications, upcoming events of my committees. */}
      {memberships.length > 0 && edition && (() => {
        const st = avail?.statusOf.get(profile.id);
        const away = blocksDuring(avail?.blocksOf.get(profile.id) ?? [], { from: now.toISOString(), to: new Date(now.getTime() + 60_000).toISOString() });
        const myCommittees = new Set(memberships.map((m) => m.committee.id));
        const upcoming = events.filter((e) => eventTiming(e, now) === "upcoming" && e.committees.some((c) => myCommittees.has(c.committee_id))).slice(0, 5);
        return (
          <section className="grid gap-4 lg:grid-cols-4">
            <Card size="sm">
              <CardHeader className="flex flex-row items-center justify-between"><CardTitle>Availability</CardTitle><Link href="/availability" className="text-xs text-muted-foreground hover:underline">Update</Link></CardHeader>
              <CardContent className="space-y-1 text-sm">
                <p>{away.length ? "On time off right now" : "Available"}</p>
                <p className="text-muted-foreground">Live status: {st ? `${dutyStatusLabel(st.status)}${st.venue ? ` · ${st.venue}` : ""}` : "not set"}</p>
              </CardContent>
            </Card>
            <Card size="sm">
              <CardHeader className="flex flex-row items-center justify-between"><CardTitle>Upcoming events</CardTitle><Link href="/events" className="text-xs text-muted-foreground hover:underline">All</Link></CardHeader>
              <CardContent>
                {upcoming.length ? (
                  <ul className="space-y-1.5 text-sm">{upcoming.map((e) => <li key={e.id} className="flex justify-between gap-2"><Link href={`/events/${e.id}`} className="truncate hover:underline">{e.name}</Link><span className="shrink-0 text-xs text-muted-foreground">{e.starts_at ? formatDay(e.starts_at) : ""}</span></li>)}</ul>
                ) : <p className="text-sm text-muted-foreground">No upcoming events for your committees.</p>}
              </CardContent>
            </Card>
            <Card size="sm">
              <CardHeader className="flex flex-row items-center justify-between"><CardTitle>My projects</CardTitle><Link href="/projects/mine" className="text-xs text-muted-foreground hover:underline">All</Link></CardHeader>
              <CardContent>
                {myProjects.length ? (
                  <ul className="space-y-1.5 text-sm">{myProjects.slice(0, 5).map((p) => <li key={p.id}><Link href={`/projects/${p.id}`} className="block truncate hover:underline">{p.name}</Link></li>)}</ul>
                ) : <p className="text-sm text-muted-foreground">You&rsquo;re not on a project.</p>}
              </CardContent>
            </Card>
            <Card size="sm">
              <CardHeader className="flex flex-row items-center justify-between"><CardTitle>Notifications</CardTitle><Link href="/inbox" className="text-xs text-muted-foreground hover:underline">Inbox</Link></CardHeader>
              <CardContent>
                {notes.length ? (
                  <ul className="space-y-1.5 text-sm">{notes.map((n) => <li key={n.id} className="truncate"><Link href={n.link ?? "/inbox"} className={n.read_at ? "text-muted-foreground hover:underline" : "font-medium hover:underline"}>{n.title}</Link></li>)}</ul>
                ) : <p className="text-sm text-muted-foreground">Nothing new.</p>}
              </CardContent>
            </Card>
          </section>
        );
      })()}

      {/* Events: my next duties; coordinators+ also see coverage gaps in their committees (super admins: all). */}
      {edition && (memberships.length > 0 || can.isSuper) && (() => {
        const myIds = new Set(memberships.map((m) => m.id));
        const eventById = new Map(events.map((e) => [e.id, e]));
        const myDuties = duties.filter((d) => myIds.has(d.membership_id) && d.status !== "cancelled" && d.status !== "completed" && Date.parse(d.ends_at) > now.getTime()).slice(0, 5);
        const oversees = can.isSuper || overseen.length > 0;
        const watched = (cid: string) => can.isSuper || can.atLeast(cid, "coordinator");
        const live = events.filter((e) => ["upcoming", "ongoing"].includes(eventTiming(e, now)));
        const gaps = live
          .map((e) => ({ e, c: coverage(reqs.filter((r) => r.event_id === e.id && watched(r.committee_id)), duties.filter((d) => d.event_id === e.id && watched(d.committee_id))).total }))
          .filter((x) => x.c.mandatoryGaps > 0);
        const myRequests = openRequests.filter((r) => {
          const d = duties.find((x) => x.id === r.assignment_id);
          return d && watched(d.committee_id);
        });
        if (!myDuties.length && !oversees) return null;
        return (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium">Events</h2>
              <Link href="/events" className="text-sm text-muted-foreground hover:text-foreground hover:underline">All events</Link>
            </div>
            {oversees && (
              <Stats
                items={[
                  { label: "Upcoming events", value: live.filter((e) => eventTiming(e, now) === "upcoming").length, href: "/events?tab=upcoming" },
                  { label: "Ongoing", value: live.filter((e) => eventTiming(e, now) === "ongoing").length, href: "/events?tab=ongoing" },
                  { label: "Events with gaps", value: gaps.length, href: "/coverage?gaps=1", tone: gaps.length ? "text-amber-700 dark:text-amber-400" : "" },
                  { label: "Change requests", value: myRequests.length, href: "/duties", tone: myRequests.length ? "text-amber-700 dark:text-amber-400" : "" },
                ]}
              />
            )}
            <div className="grid gap-4 lg:grid-cols-2">
              {memberships.length > 0 && (
              <Card size="sm">
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle>My upcoming duties</CardTitle>
                  <Link href="/my-events" className="text-xs text-muted-foreground hover:underline">My assignments</Link>
                </CardHeader>
                <CardContent>
                  {myDuties.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No duties coming up.</p>
                  ) : (
                    <ul className="divide-y text-sm">
                      {myDuties.map((d) => (
                        <li key={d.id} className="flex items-center justify-between gap-2 py-2">
                          <div className="min-w-0">
                            <Link href="/my-events" className="block truncate font-medium hover:underline">{d.responsibility}</Link>
                            <p className="truncate text-xs text-muted-foreground">
                              {eventById.get(d.event_id)?.name} · {formatDay(d.reporting_at ?? d.starts_at)}, {formatTime(d.reporting_at ?? d.starts_at)}
                            </p>
                          </div>
                          <DutyStatusBadge status={d.status} />
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
              )}
              {oversees && (
                <Card size="sm">
                  <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle>Coverage gaps</CardTitle>
                    <Link href="/coverage" className="text-xs text-muted-foreground hover:underline">Coverage planner</Link>
                  </CardHeader>
                  <CardContent>
                    {gaps.length === 0 ? (
                      <p className="text-sm text-muted-foreground">Every mandatory position is filled.</p>
                    ) : (
                      <ul className="divide-y text-sm">
                        {gaps.slice(0, 6).map(({ e, c }) => (
                          <li key={e.id} className="flex items-center justify-between gap-2 py-2">
                            <Link href={`/events/${e.id}`} className="min-w-0 truncate font-medium hover:underline">{e.name}</Link>
                            <span className="shrink-0 text-xs text-amber-700 dark:text-amber-400">{c.mandatoryGaps} unfilled</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>
          </section>
        );
      })()}

      {/* Team leaders: each team they lead (unless they already oversee the whole committee). */}
      {tc.ledTeams.filter((t) => !can.atLeast(t.committee_id, "coordinator")).map((team) => {
        const teamTasks = tasks.filter((t) => t.team_id === team.id);
        const open = teamTasks.filter((t) => isActive(t.status) || t.status === "backlog");
        const members = people.filter((p) => p.memberships.some((m) => m.status === "active" && m.team_ids.includes(team.id)));
        return (
          <section key={team.id} className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium">{team.name}</h2>
              <Link href={`/tasks?team=${team.id}`} className="text-sm text-muted-foreground hover:text-foreground hover:underline">Team tasks</Link>
            </div>
            <Stats
              items={[
                { label: "Open tasks", value: open.length, href: `/tasks?team=${team.id}` },
                { label: "Overdue", value: open.filter(overdue).length, href: `/tasks?team=${team.id}&due=overdue`, tone: open.some(overdue) ? "text-destructive" : "" },
                { label: "Pending assignment", value: teamTasks.filter((t) => t.status === "backlog" || t.status === "assigned").length, href: `/tasks?team=${team.id}&status=assigned` },
                { label: "To review", value: teamTasks.filter((t) => waitingReview(t) && tc.actor(t).reviewer).length, href: `/tasks?team=${team.id}&scope=review` },
                { label: "Duties next 7 days", value: duties.filter((d) => d.team_id === team.id && d.status !== "cancelled" && Date.parse(d.starts_at) > now.getTime() && Date.parse(d.starts_at) < now.getTime() + 7 * 86_400_000).length, href: "/duties" },
              ]}
            />
            <div className="grid gap-4 lg:grid-cols-2">
              <Card size="sm">
                <CardHeader><CardTitle>Member responsibilities</CardTitle></CardHeader>
                <CardContent>
                  <ul className="space-y-2 text-sm">
                    {members.map((p) => {
                      const l = loadOf(p.id, team.committee_id);
                      return (
                        <li key={p.id} className="flex items-center justify-between gap-2">
                          <Link href={`/people/${p.id}`} className="truncate hover:underline">{p.full_name ?? p.email}</Link>
                          <span className="flex shrink-0 items-center gap-1.5">
                            {awayToday(p.id) && <Badge variant="outline" className="text-muted-foreground">Away today</Badge>}
                            <WorkloadBadge level={l.level} count={l.n} />
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </CardContent>
              </Card>
              <Card size="sm">
                <CardHeader><CardTitle>Deadlines</CardTitle></CardHeader>
                <CardContent><TaskList tasks={open.filter((t) => t.due_at).sort(byDue).slice(0, 6)} now={now} empty="No deadlines set." /></CardContent>
              </Card>
            </div>
          </section>
        );
      })}

      {/* Super Admin: whole edition. */}
      {showOrg && edition && (
        <section className="space-y-4">
          <h2 className="text-sm font-medium">{edition.name} overview</h2>
          <Stats
            items={[
              { label: "Active members", value: activeIn().length, href: "/people" },
              { label: "Pending invites", value: pendingInvites.length, href: "/people/invites" },
              { label: "Active teams", value: teams.filter((t) => t.is_active).length, href: "/teams" },
              { label: "Incomplete profiles", value: incomplete.size },
            ]}
          />
          <Stats
            items={[
              { label: "Total tasks", value: tasks.filter((t) => t.status !== "cancelled").length, href: "/tasks" },
              { label: "Active", value: tasks.filter((t) => isActive(t.status)).length, href: "/tasks" },
              { label: "Completed", value: tasks.filter((t) => t.status === "completed").length, href: "/tasks?status=completed" },
              { label: "Overdue", value: tasks.filter(overdue).length, href: "/tasks?due=overdue", tone: tasks.some(overdue) ? "text-destructive" : "" },
              { label: "Pending approvals", value: tasks.filter(waitingReview).length, href: "/tasks?scope=review" },
            ]}
          />
          <Stats
            items={[
              { label: "Active projects", value: opsProjects.filter((p) => p.status === "active").length, href: "/projects" },
              { label: "Project invitations", value: projectInvites.length, href: "/projects" },
              { label: "Open requests", value: requests.filter(openReq).length, href: "/requests" },
              { label: "Assets in review", value: inReview.length, href: "/assets?status=under_review" },
            ]}
          />
          <Card size="sm">
            <CardHeader className="flex flex-row items-center justify-between"><CardTitle>Recent activity</CardTitle><Link href="/admin/audit" className="text-xs text-muted-foreground hover:underline">All activity</Link></CardHeader>
            <CardContent>{feedList(feed.slice(0, 8))}</CardContent>
          </Card>
          <div className="grid gap-4 lg:grid-cols-3">
            <Card size="sm">
              <CardHeader><CardTitle>Committee progress</CardTitle></CardHeader>
              <CardContent>
                <ul className="space-y-3 text-sm">
                  {committees.map((c) => {
                    const ct = tasks.filter((t) => t.committee_id === c.id && t.status !== "cancelled");
                    const doneN = ct.filter((t) => t.status === "completed" || t.status === "approved").length;
                    return (
                      <li key={c.id} className="space-y-1">
                        <div className="flex items-center justify-between">
                          <Link href={`/tasks?committee=${c.id}`} className="hover:underline"><CommitteeTag name={c.name} color={c.color} /></Link>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {doneN}/{ct.length} done{ct.filter(overdue).length ? ` · ${ct.filter(overdue).length} overdue` : ""}
                          </span>
                        </div>
                        <Progress value={ct.length ? (doneN / ct.length) * 100 : 0} aria-label={`${c.name} progress`} />
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
            </Card>
            <Card size="sm">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Workload distribution</CardTitle>
                <Link href="/tasks/workload" className="text-xs text-muted-foreground hover:underline">Details</Link>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2 text-sm">
                  {(["available", "normal", "high", "overloaded"] as WorkloadLevel[]).map((l) => (
                    <li key={l} className="flex items-center justify-between">
                      <span>{WORKLOAD_LABEL[l]}</span>
                      <span className="tabular-nums">
                        {activeIn().filter((p) => {
                          const m = p.memberships.find((x) => x.status === "active");
                          return m && loadOf(p.id, m.committee_id).level === l;
                        }).length}
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
            <Card size="sm">
              <CardHeader><CardTitle>Members by committee</CardTitle></CardHeader>
              <CardContent>
                <ul className="space-y-2 text-sm">
                  {committees.map((c) => (
                    <li key={c.id} className="flex items-center justify-between">
                      <Link href={`/committees/${c.slug}`} className="hover:underline"><CommitteeTag name={c.name} color={c.color} /></Link>
                      <span className="tabular-nums">{activeIn(c.id).length}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </div>
        </section>
      )}

      {/* Heads and coordinators: each committee they oversee. */}
      {overseen.map((c) => {
        const active = activeIn(c.id);
        const incompleteHere = active.filter((p) => incomplete.has(p.id)).sort((a, b) => incomplete.get(a.id)! - incomplete.get(b.id)!);
        const ct = tasks.filter((t) => t.committee_id === c.id && t.status !== "cancelled");
        const busy = active
          .map((p) => ({ p, l: loadOf(p.id, c.id) }))
          .filter((x) => x.l.level === "high" || x.l.level === "overloaded")
          .sort((a, b) => b.l.n - a.l.n);
        return (
          <section key={c.id} className="space-y-4">
            <h2 className="flex items-center gap-2 text-sm font-medium">
              <Link href={`/committees/${c.slug}`} className="hover:underline"><CommitteeTag name={c.name} color={c.color} /></Link>
            </h2>
            <Stats
              items={[
                { label: "Open tasks", value: ct.filter((t) => isActive(t.status) || t.status === "backlog").length, href: `/tasks?committee=${c.id}` },
                { label: "Overdue", value: ct.filter(overdue).length, href: `/tasks?committee=${c.id}&due=overdue`, tone: ct.some(overdue) ? "text-destructive" : "" },
                { label: "Pending reviews", value: ct.filter(waitingReview).length, href: `/tasks?committee=${c.id}&scope=review` },
                { label: "Active members", value: active.length, href: `/people?committee=${c.id}` },
                { label: "Pending invites", value: pendingInvites.filter((i) => i.committee_id === c.id).length, href: "/people/invites" },
              ]}
            />
            <Stats
              items={[
                { label: "Away today", value: active.filter((p) => awayToday(p.id)).length, href: `/availability?committee=${c.id}` },
                { label: "Active projects", value: opsProjects.filter((p) => p.committee_id === c.id && p.status === "active").length, href: "/projects" },
                { label: "Creative approvals", value: inReview.filter((a) => a.committee_id === c.id).length, href: `/assets?committee=${c.id}&status=under_review` },
                { label: "Requests in", value: requests.filter((r) => r.to_committee_id === c.id && openReq(r)).length, href: "/requests?box=incoming" },
                { label: "Requests out", value: requests.filter((r) => r.from_committee_id === c.id && openReq(r)).length, href: "/requests?box=outgoing" },
              ]}
            />
            <div className="grid gap-4 lg:grid-cols-3">
              <Card size="sm">
                <CardHeader><CardTitle>Tasks by status</CardTitle></CardHeader>
                <CardContent>
                  <ul className="space-y-1.5 text-sm">
                    {STATUSES.filter((st) => ct.some((t) => t.status === st.value)).map((st) => (
                      <li key={st.value} className="flex items-center justify-between">
                        <Link href={`/tasks?committee=${c.id}&status=${st.value}`} className="hover:underline">{st.label}</Link>
                        <span className="tabular-nums">{ct.filter((t) => t.status === st.value).length}</span>
                      </li>
                    ))}
                    {ct.length === 0 && <li className="text-muted-foreground">No tasks yet.</li>}
                  </ul>
                </CardContent>
              </Card>
              <Card size="sm">
                <CardHeader><CardTitle>Overdue &amp; upcoming</CardTitle></CardHeader>
                <CardContent>
                  <TaskList
                    tasks={ct.filter((t) => ACTIVE.includes(t.status) && t.due_at && Date.parse(t.due_at) < now.getTime() + 7 * 86_400_000).sort(byDue).slice(0, 7)}
                    now={now}
                    empty="Nothing due in the next 7 days."
                  />
                </CardContent>
              </Card>
              <Card size="sm">
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle>High workloads</CardTitle>
                  <Link href="/tasks/workload" className="text-xs text-muted-foreground hover:underline">Workload</Link>
                </CardHeader>
                <CardContent>
                  {busy.length ? (
                    <ul className="space-y-2 text-sm">
                      {busy.slice(0, 6).map(({ p, l }) => (
                        <li key={p.id} className="flex items-center justify-between gap-2">
                          <Link href={`/people/${p.id}`} className="truncate hover:underline">{p.full_name ?? p.email}</Link>
                          <WorkloadBadge level={l.level} count={l.n} />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground">Nobody is above normal workload.</p>
                  )}
                </CardContent>
              </Card>
            </div>
            <div className="grid gap-4 lg:grid-cols-3">
              <Card size="sm">
                <CardHeader className="flex flex-row items-center justify-between"><CardTitle>Team distribution</CardTitle><Link href="/teams" className="text-xs text-muted-foreground hover:underline">Teams</Link></CardHeader>
                <CardContent>
                  <ul className="space-y-1.5 text-sm">
                    {teams.filter((t) => t.committee_id === c.id && t.is_active).map((t) => (
                      <li key={t.id} className="flex justify-between gap-2"><Link href={`/teams/${t.id}`} className="truncate hover:underline">{t.name}</Link><span className="tabular-nums">{active.filter((p) => p.memberships.some((m) => m.team_ids.includes(t.id))).length}</span></li>
                    ))}
                    <li className="flex justify-between gap-2 text-muted-foreground"><span>No team</span><span className="tabular-nums">{active.filter((p) => !p.memberships.some((m) => m.committee_id === c.id && m.team_ids.length)).length}</span></li>
                  </ul>
                </CardContent>
              </Card>
              <Card size="sm" className="lg:col-span-2">
                <CardHeader className="flex flex-row items-center justify-between"><CardTitle>Recent committee activity</CardTitle><Link href={`/admin/audit?committee=${c.id}`} className="text-xs text-muted-foreground hover:underline">All</Link></CardHeader>
                <CardContent>{feedList(feed.filter((r) => r.committee_id === c.id).slice(0, 6))}</CardContent>
              </Card>
            </div>
            {incompleteHere.length > 0 && (
              <div className="rounded-xl border p-4">
                <p className="mb-2 text-sm font-medium">Profiles that need attention</p>
                <ul className="flex flex-wrap gap-2">
                  {incompleteHere.slice(0, 12).map((p) => (
                    <li key={p.id}>
                      <Link href={`/people/${p.id}`}>
                        <Badge variant="outline" className="font-normal hover:bg-muted">
                          {p.full_name ?? p.email} · {incomplete.get(p.id)}%
                        </Badge>
                      </Link>
                    </li>
                  ))}
                  {incompleteHere.length > 12 && <li className="text-sm text-muted-foreground">+{incompleteHere.length - 12} more</li>}
                </ul>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
