import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ListTodoIcon } from "lucide-react";
import { getSession } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { getCommittees, getDirectory, getTaxonomy, getTeams } from "@/lib/people/queries";
import { access } from "@/lib/people/access";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CommitteeTag, PersonAvatar, RoleBadge, StatusBadge } from "@/components/people/badges";
import { SkillDistribution } from "@/components/people/skill-distribution";
import { AddMembers, LeadSelect, RemoveMember, TeamActiveToggle, TeamDialog } from "../team-ui";

export const metadata: Metadata = { title: "Team" };
export const instant = false;

export default async function TeamPage({ params }: PageProps<"/teams/[id]">) {
  const { id } = await params;
  const session = await getSession();
  if (!session.edition) notFound();
  const can = access(session);
  const [teams, committees, people, taxonomy] = await Promise.all([
    getTeams(session.edition.id),
    getCommittees(session.edition.id),
    getDirectory(session.edition.id),
    getTaxonomy(),
  ]);
  const team = teams.find((t) => t.id === id);
  if (!team) notFound();
  const committee = committees.find((c) => c.id === team.committee_id)!;

  const inCommittee = people.flatMap((p) =>
    p.memberships.filter((m) => m.committee_id === team.committee_id).map((m) => ({ person: p, membership: m })),
  );
  const roster = inCommittee.filter((x) => x.membership.team_ids.includes(team.id));
  const isLeader = !!team.lead_membership_id && session.memberships.some((m) => m.id === team.lead_membership_id);
  const canManage = can.atLeast(team.committee_id, "coordinator");
  const canRoster = canManage || isLeader;
  const name = (x: (typeof roster)[number]) => x.person.full_name ?? x.person.email;
  const activeRoster = roster.filter((x) => x.membership.status === "active");

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm">
            <Link href="/teams" className="text-muted-foreground hover:text-foreground">Teams</Link>
            <span className="text-muted-foreground"> / </span>
            <Link href={`/committees/${committee.slug}`} className="hover:underline"><CommitteeTag name={committee.name} color={committee.color} /></Link>
          </p>
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
            {team.name} {!team.is_active && <StatusBadge status="inactive" />}
          </h1>
          {team.description && <p className="max-w-2xl text-sm text-muted-foreground">{team.description}</p>}
        </div>
        {(
          <div className="flex gap-2">
            <Button variant="outline" size="sm" nativeButton={false} render={<Link href={`/tasks?team=${team.id}`} />}>
              <ListTodoIcon /> Team tasks
            </Button>
            {canManage && <TeamDialog team={team} />}
            {canManage && <TeamActiveToggle teamId={team.id} isActive={team.is_active} />}
          </div>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card size="sm" className="lg:col-span-2">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle>Members ({activeRoster.length})</CardTitle>
            {canManage ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                Leader
                <LeadSelect
                  teamId={team.id}
                  leadId={team.lead_membership_id}
                  options={inCommittee.filter((x) => x.membership.status === "active").map((x) => ({ value: x.membership.id, label: name(x) }))}
                />
              </div>
            ) : null}
          </CardHeader>
          <CardContent className="space-y-3">
            {canRoster && team.is_active && (
              <AddMembers
                teamId={team.id}
                options={inCommittee
                  .filter((x) => x.membership.status === "active" && !x.membership.team_ids.includes(team.id))
                  .map((x) => ({ value: x.membership.id, label: name(x), hint: x.person.email }))}
              />
            )}
            {roster.length === 0 ? (
              <p className="text-sm text-muted-foreground">No members yet.</p>
            ) : (
              <ul className="divide-y">
                {roster
                  .sort((a, b) => Number(b.membership.id === team.lead_membership_id) - Number(a.membership.id === team.lead_membership_id) || name(a).localeCompare(name(b)))
                  .map((x) => (
                    <li key={x.membership.id} className="flex items-center gap-3 py-2">
                      <PersonAvatar name={name(x)} url={x.person.avatar_url} className="size-7" />
                      <Link href={`/people/${x.person.id}`} className="min-w-0 flex-1 truncate text-sm font-medium hover:underline">
                        {name(x)}
                      </Link>
                      {x.membership.id === team.lead_membership_id && <span className="text-xs font-medium">Team lead</span>}
                      <RoleBadge role={x.membership.role} />
                      {x.membership.status !== "active" && <StatusBadge status={x.membership.status} />}
                      {canRoster && x.membership.id !== team.lead_membership_id && (
                        <RemoveMember teamId={team.id} membershipId={x.membership.id} name={name(x)} />
                      )}
                    </li>
                  ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card size="sm">
            <CardHeader><CardTitle>Team skills</CardTitle></CardHeader>
            <CardContent><SkillDistribution people={activeRoster.map((x) => x.person)} catalogue={taxonomy.skills} kind="skill" limit={6} /></CardContent>
          </Card>
          <Card size="sm">
            <CardHeader><CardTitle>Team software</CardTitle></CardHeader>
            <CardContent><SkillDistribution people={activeRoster.map((x) => x.person)} catalogue={taxonomy.skills} kind="software" limit={6} /></CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
