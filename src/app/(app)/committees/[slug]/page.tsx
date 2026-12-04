import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCommittees, getDirectory, getTaxonomy, getTeams } from "@/lib/people/queries";
import { access } from "@/lib/people/access";
import { yearLabel, type Role } from "@/lib/people/constants";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { PersonAvatar, RoleBadge, StatusBadge } from "@/components/people/badges";
import { SkillDistribution } from "@/components/people/skill-distribution";
import { MembershipControls } from "../../people/[id]/controls";
import { TeamDialog } from "../../teams/team-ui";

export const metadata: Metadata = { title: "Committee" };
export const instant = false;

const ROLE_SORT: Record<Role, number> = { head: 0, coordinator: 1, team_leader: 2, member: 3 };

export default async function CommitteePage({ params }: PageProps<"/committees/[slug]">) {
  const { slug } = await params;
  const session = await getSession();
  if (!session.edition) notFound();
  const can = access(session);
  const [committees, teams, people, taxonomy] = await Promise.all([
    getCommittees(session.edition.id),
    getTeams(session.edition.id),
    getDirectory(session.edition.id),
    getTaxonomy(),
  ]);
  const committee = committees.find((c) => c.slug === slug);
  if (!committee) notFound();

  const rows = people
    .flatMap((p) => p.memberships.filter((m) => m.committee_id === committee.id).map((m) => ({ person: p, m })))
    .sort((a, b) => ROLE_SORT[a.m.role] - ROLE_SORT[b.m.role] || (a.person.full_name ?? "").localeCompare(b.person.full_name ?? ""));
  const active = rows.filter((r) => r.m.status === "active");
  const name = (r: (typeof rows)[number]) => r.person.full_name ?? r.person.email;
  const heads = active.filter((r) => r.m.role === "head");
  const coordinators = active.filter((r) => r.m.role === "coordinator");
  const committeeTeams = teams.filter((t) => t.committee_id === committee.id);
  const teamName = new Map(committeeTeams.map((t) => [t.id, t.name]));
  const isCoordinator = can.atLeast(committee.id, "coordinator");
  const grantable = can.grantable(committee.id);

  let pendingInvites: number | null = null;
  if (isCoordinator) {
    const supabase = await createClient();
    const { count } = await supabase
      .from("invites")
      .select("id", { count: "exact", head: true })
      .eq("edition_id", session.edition.id)
      .eq("committee_id", committee.id)
      .is("accepted_at", null)
      .is("revoked_at", null)
      .gt("expires_at", new Date().toISOString());
    pendingInvites = count ?? 0;
  }

  const peopleLinks = (list: typeof rows) =>
    list.length ? (
      <>{list.map((r, i) => <span key={r.m.id}>{i > 0 && ", "}<Link href={`/people/${r.person.id}`} className="hover:underline">{name(r)}</Link></span>)}</>
    ) : (
      <span className="text-muted-foreground">—</span>
    );

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="space-y-2">
        <h1 className="flex items-center gap-2.5 text-xl font-semibold tracking-tight">
          <span className="size-3 rounded-full" style={{ backgroundColor: committee.color }} aria-hidden />
          {committee.name}
        </h1>
        <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <div className="flex gap-1.5"><dt className="text-muted-foreground">Head</dt><dd>{peopleLinks(heads)}</dd></div>
          <div className="flex gap-1.5"><dt className="text-muted-foreground">Coordinators</dt><dd>{peopleLinks(coordinators)}</dd></div>
        </dl>
        <p className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{active.length}</span> active · {rows.length} total members ·{" "}
          {committeeTeams.filter((t) => t.is_active).length} teams ·{" "}
          <Link href={`/tasks?committee=${committee.id}`} className="underline-offset-4 hover:underline">Committee tasks</Link>
          {pendingInvites !== null && (
            <> · <Link href="/people/invites" className="underline-offset-4 hover:underline">{pendingInvites} pending invites</Link></>
          )}
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card size="sm" className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Teams</CardTitle>
            {isCoordinator && <TeamDialog committees={[{ id: committee.id, name: committee.name }]} />}
          </CardHeader>
          <CardContent>
            {committeeTeams.length === 0 ? (
              <p className="text-sm text-muted-foreground">No teams yet.</p>
            ) : (
              <ul className="divide-y">
                {committeeTeams.map((t) => {
                  const lead = rows.find((r) => r.m.id === t.lead_membership_id);
                  const count = active.filter((r) => r.m.team_ids.includes(t.id)).length;
                  return (
                    <li key={t.id}>
                      <Link href={`/teams/${t.id}`} className="flex items-center gap-3 py-2 text-sm hover:underline-offset-4">
                        <span className="min-w-0 flex-1 truncate font-medium">{t.name}</span>
                        <span className="hidden truncate text-muted-foreground sm:inline">{lead ? name(lead) : "No leader"}</span>
                        <Badge variant="secondary" className="font-normal">{count}</Badge>
                        {!t.is_active && <StatusBadge status="inactive" />}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card size="sm">
          <CardHeader><CardTitle>Skills</CardTitle></CardHeader>
          <CardContent><SkillDistribution people={active.map((r) => r.person)} catalogue={taxonomy.skills} kind="skill" limit={6} /></CardContent>
        </Card>
      </div>

      <Card size="sm">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Members</CardTitle>
          <Link href={`/people?committee=${committee.id}&status=all`} className="text-sm text-muted-foreground hover:text-foreground">Open in directory</Link>
        </CardHeader>
        <CardContent className="px-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Name</TableHead>
                <TableHead>Role</TableHead>
                <TableHead className="hidden md:table-cell">Teams</TableHead>
                <TableHead className="hidden sm:table-cell">Year</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.m.id}>
                  <TableCell className="pl-4">
                    <Link href={`/people/${r.person.id}`} className="flex items-center gap-2 font-medium hover:underline">
                      <PersonAvatar name={name(r)} url={r.person.avatar_url} className="size-6" />
                      {name(r)}
                    </Link>
                  </TableCell>
                  <TableCell><RoleBadge role={r.m.role} /></TableCell>
                  <TableCell className="hidden max-w-60 truncate text-muted-foreground md:table-cell">
                    {r.m.team_ids.map((id) => teamName.get(id)).filter(Boolean).join(", ") || "—"}
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground sm:table-cell">{yearLabel(r.person.year_of_study) || "—"}</TableCell>
                  <TableCell><StatusBadge status={r.m.status} /></TableCell>
                  <TableCell>
                    {r.person.id !== session.profile.id && grantable.includes(r.m.role) && (
                      <MembershipControls membershipId={r.m.id} role={r.m.role} status={r.m.status} grantable={grantable} />
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader><CardTitle>Software</CardTitle></CardHeader>
        <CardContent><SkillDistribution people={active.map((r) => r.person)} catalogue={taxonomy.skills} kind="software" limit={10} /></CardContent>
      </Card>
    </div>
  );
}
