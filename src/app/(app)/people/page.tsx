import Link from "next/link";
import type { Metadata } from "next";
import { MailPlusIcon } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getCommittees, getDirectory, getTaxonomy, getTeams } from "@/lib/people/queries";
import { filterDirectory, type DirectoryParams } from "@/lib/people/directory";
import { access } from "@/lib/people/access";
import { levelLabel, yearLabel } from "@/lib/people/constants";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CommitteeTag, Level, PersonAvatar, RoleBadge, StatusBadge } from "@/components/people/badges";
import { getAvailability } from "@/lib/availability/queries";
import { canSeeAvailability, dayState, reasonLabel, upcoming } from "@/lib/availability/availability";
import { istDay } from "@/lib/tasks/dates";
import { formatDay } from "@/lib/events/schedule";
import { DirectoryFilters } from "./directory-filters";

export const metadata: Metadata = { title: "Directory" };
export const instant = false;

export default async function DirectoryPage({ searchParams }: PageProps<"/people">) {
  const session = await getSession();
  const raw = await searchParams;
  const params = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as DirectoryParams &
    Record<string, string | undefined>;
  const can = access(session);

  if (!session.edition) return <p className="text-sm text-muted-foreground">There is no active edition yet.</p>;
  const [people, taxonomy, committees, teams, av] = await Promise.all([
    getDirectory(session.edition.id),
    getTaxonomy(),
    getCommittees(session.edition.id),
    getTeams(session.edition.id),
    getAvailability(session.edition.id),
  ]);

  const result = filterDirectory(people, params, taxonomy.skills);
  const committeeById = new Map(committees.map((c) => [c.id, c]));
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const skillById = new Map(taxonomy.skills.map((s) => [s.id, s]));
  const wanted = new Set([...(params.skills ?? "").split(","), ...(result.interpreted?.skills.map((s) => s.id) ?? [])]);
  const options = (kind: "skill" | "software") =>
    taxonomy.skills.filter((s) => s.is_active && s.kind === kind).map((s) => ({ value: s.id, label: s.name, group: s.category, hint: s.aliases.join(" ") }));

  // The person's most relevant skills: the ones being searched for first, then their strongest.
  const topSkills = (p: (typeof people)[number], n = 3) =>
    p.skills
      .filter((s) => s.proficiency !== null && skillById.has(s.skill_id))
      .sort((a, b) => Number(wanted.has(b.skill_id)) - Number(wanted.has(a.skill_id)) || b.proficiency! - a.proficiency!)
      .slice(0, n);
  const scoped = (p: (typeof people)[number]) =>
    p.memberships.filter((m) => (!params.committee || m.committee_id === params.committee) && ((params.status ?? "active") === "all" || m.status === (params.status ?? "active")));

  // Today's availability, only for people whose blocks the viewer may see (otherwise "no blocks" means nothing).
  const viewer = { id: session.profile.id, isSuper: can.isSuper, memberships: people.find((p) => p.id === session.profile.id)?.memberships ?? [] };
  const today = istDay(new Date());
  const availability = (p: (typeof people)[number]) => {
    if (!canSeeAvailability(viewer, p)) return null;
    const blocks = av.blocksOf.get(p.id) ?? [];
    const state = dayState(blocks, today);
    if (state !== "free") return { away: true, text: state === "away" ? "Away today" : "Away part of today" };
    const next = upcoming(blocks)[0];
    return next ? { away: false, text: `Away ${formatDay(next.starts_at)} · ${reasonLabel(next.reason)}` } : { away: false, text: "Available" };
  };

  const href = (page: number) => {
    const sp = new URLSearchParams(Object.entries({ ...params, page: String(page) }).filter(([, v]) => v) as [string, string][]);
    return `/people?${sp}`;
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Directory</h1>
          <p className="text-sm text-muted-foreground">
            {result.total} {result.total === 1 ? "person" : "people"} · {session.edition.name}
          </p>
        </div>
        {can.anyAtLeast("coordinator") && (
          <Button variant="outline" nativeButton={false} render={<Link href="/people/invites" />}>
            <MailPlusIcon /> Invitations
          </Button>
        )}
      </div>

      <DirectoryFilters
        params={params}
        committees={committees.map((c) => ({ value: c.id, label: c.name }))}
        teams={teams.map((t) => ({ value: t.id, label: t.name, committee_id: t.committee_id }))}
        skillOptions={options("skill")}
        softwareOptions={options("software")}
      />

      {result.interpreted && (
        <p className="text-sm text-muted-foreground">
          Showing people with{" "}
          <span className="font-medium text-foreground">{result.interpreted.skills.map((s) => s.name).join(" + ") || "any skill"}</span>
          {result.interpreted.minLevel && <> at {levelLabel(result.interpreted.minLevel)} level or above</>}, best match first.
        </p>
      )}

      {result.rows.length === 0 ? (
        <Card className="py-12 text-center text-sm text-muted-foreground">No one matches these filters.</Card>
      ) : params.view === "cards" ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {result.rows.map((p) => (
            <Link key={p.id} href={`/people/${p.id}`} className="rounded-xl border p-3 transition-colors hover:bg-muted/50">
              <div className="flex items-center gap-3">
                <PersonAvatar name={p.full_name ?? p.email} url={p.avatar_url} className="size-9" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{p.full_name ?? p.email}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {[p.department, yearLabel(p.year_of_study)].filter(Boolean).join(" · ") || p.email}
                  </p>
                </div>
              </div>
              <div className="mt-3 space-y-1">
                {scoped(p).map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-2">
                    <CommitteeTag name={committeeById.get(m.committee_id)?.short_name ?? "?"} color={committeeById.get(m.committee_id)?.color ?? "#999"} />
                    <RoleBadge role={m.role} />
                  </div>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap gap-1">
                {topSkills(p).map((s) => (
                  <Badge key={s.skill_id} variant="secondary" className="font-normal">
                    {skillById.get(s.skill_id)!.name}
                  </Badge>
                ))}
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Committee</TableHead>
                <TableHead className="hidden lg:table-cell">Teams</TableHead>
                <TableHead className="hidden md:table-cell">Year</TableHead>
                <TableHead className="hidden md:table-cell">Top skills</TableHead>
                <TableHead className="hidden sm:table-cell">Availability</TableHead>
                <TableHead className="hidden sm:table-cell">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.rows.map((p) => {
                const ms = scoped(p);
                const avail = availability(p);
                return (
                  <TableRow key={p.id} className="relative">
                    <TableCell>
                      <Link href={`/people/${p.id}`} className="flex items-center gap-2.5 after:absolute after:inset-0">
                        <PersonAvatar name={p.full_name ?? p.email} url={p.avatar_url} className="size-7" />
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{p.full_name ?? "—"}</span>
                          <span className="block truncate text-xs text-muted-foreground">{p.email}</span>
                        </span>
                      </Link>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        {ms.map((m) => (
                          <div key={m.id} className="flex items-center gap-2">
                            <CommitteeTag name={committeeById.get(m.committee_id)?.short_name ?? "?"} color={committeeById.get(m.committee_id)?.color ?? "#999"} />
                            <RoleBadge role={m.role} />
                          </div>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="hidden max-w-56 truncate text-muted-foreground lg:table-cell">
                      {ms.flatMap((m) => m.team_ids).map((id) => teamById.get(id)?.name).filter(Boolean).join(", ") || "—"}
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground md:table-cell">{yearLabel(p.year_of_study) || "—"}</TableCell>
                    <TableCell className="hidden md:table-cell">
                      <div className="space-y-1">
                        {topSkills(p, 2).map((s) => (
                          <div key={s.skill_id} className="flex items-center gap-2 text-xs">
                            <span className="w-36 truncate">{skillById.get(s.skill_id)!.name}</span>
                            <Level value={s.proficiency} showLabel={false} />
                          </div>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="hidden text-xs sm:table-cell">
                      <span className={avail?.away ? "font-medium" : "text-muted-foreground"}>{avail?.text ?? "—"}</span>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <StatusBadge status={ms.some((m) => m.status === "active") ? "active" : "inactive"} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {result.pages > 1 && (
        <nav className="flex items-center justify-between text-sm" aria-label="Pagination">
          <span className="text-muted-foreground">
            Page {result.page} of {result.pages}
          </span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" nativeButton={result.page <= 1} disabled={result.page <= 1} render={result.page > 1 ? <Link href={href(result.page - 1)} /> : undefined}>
              Previous
            </Button>
            <Button variant="outline" size="sm" nativeButton={result.page >= result.pages} disabled={result.page >= result.pages} render={result.page < result.pages ? <Link href={href(result.page + 1)} /> : undefined}>
              Next
            </Button>
          </div>
        </nav>
      )}
    </div>
  );
}
