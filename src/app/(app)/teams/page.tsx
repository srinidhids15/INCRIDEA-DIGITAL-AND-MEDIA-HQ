import Link from "next/link";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { getCommittees, getDirectory, getTeams } from "@/lib/people/queries";
import { access } from "@/lib/people/access";
import { Badge } from "@/components/ui/badge";
import { CommitteeTag, StatusBadge } from "@/components/people/badges";
import { TeamDialog } from "./team-ui";

export const metadata: Metadata = { title: "Teams" };
export const instant = false;

export default async function TeamsPage() {
  const session = await getSession();
  if (!session.edition) return <p className="text-sm text-muted-foreground">There is no active edition yet.</p>;
  const can = access(session);
  const [teams, committees, people] = await Promise.all([
    getTeams(session.edition.id),
    getCommittees(session.edition.id),
    getDirectory(session.edition.id),
  ]);
  const memberships = people.flatMap((p) => p.memberships.map((m) => ({ ...m, name: p.full_name ?? p.email })));
  const byMembership = new Map(memberships.map((m) => [m.id, m]));
  const manageable = committees.filter((c) => can.atLeast(c.id, "coordinator"));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Teams</h1>
          <p className="text-sm text-muted-foreground">{teams.filter((t) => t.is_active).length} active teams in {session.edition.name}</p>
        </div>
        {manageable.length > 0 && <TeamDialog committees={manageable} />}
      </div>

      {committees.map((c) => {
        const list = teams.filter((t) => t.committee_id === c.id);
        return (
          <section key={c.id} className="space-y-2">
            <h2 className="flex items-center gap-2 text-sm font-medium">
              <CommitteeTag name={c.name} color={c.color} />
              <span className="text-muted-foreground">{list.length}</span>
            </h2>
            {list.length === 0 ? (
              <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">No teams yet.</p>
            ) : (
              <ul className="divide-y rounded-xl border">
                {list.map((t) => {
                  const roster = memberships.filter((m) => m.team_ids.includes(t.id) && m.status === "active");
                  const lead = t.lead_membership_id ? byMembership.get(t.lead_membership_id) : null;
                  return (
                    <li key={t.id}>
                      <Link href={`/teams/${t.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{t.name}</p>
                          <p className="truncate text-xs text-muted-foreground">{lead ? `Led by ${lead.name}` : "No leader"}</p>
                        </div>
                        <Badge variant="secondary" className="font-normal">{roster.length} members</Badge>
                        {!t.is_active && <StatusBadge status="inactive" />}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
