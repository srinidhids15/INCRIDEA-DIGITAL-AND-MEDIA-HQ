import Link from "next/link";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { getCommittees, getDirectory, getTeams } from "@/lib/people/queries";
import { getWorkload, getWorkloadSettings, taskAccess } from "@/lib/tasks/queries";
import { workloadLevel, WORKLOAD_LABEL, type WorkloadLevel } from "@/lib/tasks/workload";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CommitteeTag, PersonAvatar } from "@/components/people/badges";
import { WorkloadBadge } from "@/components/tasks/task-badges";
import { getAvailability } from "@/lib/availability/queries";
import { dayState } from "@/lib/availability/availability";
import { istDay } from "@/lib/tasks/dates";

export const metadata: Metadata = { title: "Workload" };
export const instant = false;

const LEVELS: WorkloadLevel[] = ["available", "normal", "high", "overloaded"];

export default async function WorkloadPage() {
  const session = await getSession();
  if (!session.edition) return <p className="text-sm text-muted-foreground">There is no active edition yet.</p>;
  const [people, committees, teams, workload, bandsFor, av] = await Promise.all([
    getDirectory(session.edition.id),
    getCommittees(session.edition.id),
    getTeams(session.edition.id),
    getWorkload(),
    getWorkloadSettings(),
    getAvailability(session.edition.id),
  ]);
  const today = istDay(new Date());
  const can = taskAccess(session, teams);
  // Coordinators+ see their committees; team leaders see their own teams.
  const scopes = committees.flatMap((c) => {
    if (can.atLeast(c.id, "coordinator")) return [{ committee: c, teamIds: null as string[] | null }];
    const led = can.ledTeams.filter((t) => t.committee_id === c.id).map((t) => t.id);
    return led.length ? [{ committee: c, teamIds: led }] : [];
  });
  if (!scopes.length) return <p className="text-sm text-muted-foreground">Workload is visible to team leaders, coordinators and heads.</p>;

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Workload</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Open tasks per person across all committees, to spread work fairly. These are indicators, not productivity scores.
          &ldquo;Away today&rdquo; comes from members&rsquo; time off on the Availability page. Heads set the bands in Task settings.
        </p>
      </div>
      {scopes.map(({ committee: c, teamIds }) => {
        const bands = bandsFor(c.id);
        const rows = people
          .flatMap((p) => {
            const m = p.memberships.find((x) => x.committee_id === c.id && x.status === "active");
            if (!m || (teamIds && !m.team_ids.some((t) => teamIds.includes(t)))) return [];
            const active = workload.active.get(p.id) ?? 0;
            return [{ p, m, active, overdue: workload.overdue.get(p.id) ?? 0, level: workloadLevel(active, bands) }];
          })
          .sort((a, b) => b.active - a.active || (a.p.full_name ?? "").localeCompare(b.p.full_name ?? ""));
        const committeeTeams = teams.filter((t) => t.committee_id === c.id && t.is_active && (!teamIds || teamIds.includes(t.id)));
        return (
          <section key={c.id} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-medium"><CommitteeTag name={teamIds ? `${c.name} · your teams` : c.name} color={c.color} /></h2>
              <p className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                {LEVELS.map((l) => (
                  <span key={l}>{WORKLOAD_LABEL[l]}: <span className="font-medium text-foreground tabular-nums">{rows.filter((r) => r.level === l).length}</span></span>
                ))}
              </p>
            </div>
            <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
              <div className="rounded-xl border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Member</TableHead>
                      <TableHead className="hidden md:table-cell">Teams</TableHead>
                      <TableHead className="text-right">Open</TableHead>
                      <TableHead className="text-right">Overdue</TableHead>
                      <TableHead>Load</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map(({ p, m, active, overdue, level }) => (
                      <TableRow key={p.id}>
                        <TableCell>
                          <Link href={`/tasks?q=${encodeURIComponent(p.full_name ?? p.email)}&committee=${c.id}`} className="flex items-center gap-2 hover:underline">
                            <PersonAvatar name={p.full_name ?? p.email} url={p.avatar_url} className="size-6" />
                            <span className="truncate">{p.full_name ?? p.email}</span>
                          </Link>
                          {dayState(av.blocksOf.get(p.id) ?? [], today) !== "free" && <span className="ml-8 text-xs text-amber-700 dark:text-amber-400">Away today</span>}
                        </TableCell>
                        <TableCell className="hidden max-w-48 truncate text-muted-foreground md:table-cell">
                          {m.team_ids.map((id) => teams.find((t) => t.id === id)?.name).filter(Boolean).join(", ") || "—"}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{active}</TableCell>
                        <TableCell className={`text-right tabular-nums ${overdue ? "text-destructive" : "text-muted-foreground"}`}>{overdue}</TableCell>
                        <TableCell><WorkloadBadge level={level} /></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="h-fit rounded-xl border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Team</TableHead>
                      <TableHead className="text-right">Open</TableHead>
                      <TableHead className="text-right">Per head</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {committeeTeams.map((t) => {
                      const members = rows.filter((r) => r.m.team_ids.includes(t.id));
                      const total = members.reduce((s, r) => s + r.active, 0);
                      const hot = members.filter((r) => r.level === "high" || r.level === "overloaded").length;
                      return (
                        <TableRow key={t.id}>
                          <TableCell className="whitespace-normal">
                            <Link href={`/tasks?team=${t.id}`} className="hover:underline">{t.name}</Link>
                            {hot > 0 && <span className="ml-1.5 text-xs text-amber-700 dark:text-amber-400">{hot} busy</span>}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">{total}</TableCell>
                          <TableCell className="text-right tabular-nums">{members.length ? (total / members.length).toFixed(1) : "—"}</TableCell>
                        </TableRow>
                      );
                    })}
                    {committeeTeams.length === 0 && (
                      <TableRow><TableCell colSpan={3} className="text-muted-foreground">No teams.</TableCell></TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
