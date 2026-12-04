import Link from "next/link";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fetchAll, getCommittees, getDirectory, getMyProfile, getTaxonomy, getTeams, type DirectoryPerson } from "@/lib/people/queries";
import { access } from "@/lib/people/access";
import { completion } from "@/lib/people/completion";
import { ACADEMIC_YEARS, yearLabel } from "@/lib/people/constants";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CommitteeTag, Level, RoleBadge } from "@/components/people/badges";
import { SkillDistribution } from "@/components/people/skill-distribution";

export const instant = false;

/** A row of plain numbers: the dashboard's only "stat" element, kept deliberately small. */
function Stats({ items }: { items: { label: string; value: number | string; href?: string }[] }) {
  return (
    <dl className="grid grid-cols-2 divide-x divide-y rounded-xl border sm:grid-cols-4 sm:divide-y-0">
      {items.map((s) => (
        <div key={s.label} className="p-3">
          <dt className="text-xs text-muted-foreground">{s.label}</dt>
          <dd className="mt-0.5 text-xl font-semibold tabular-nums">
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

  const [me, taxonomy, committees, teams, people] = await Promise.all([
    getMyProfile(profile.id),
    getTaxonomy(),
    getCommittees(edition?.id),
    getTeams(edition?.id),
    edition ? getDirectory(edition.id) : Promise.resolve([] as DirectoryPerson[]),
  ]);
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
          <div className="grid gap-4 lg:grid-cols-3">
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
            <Card size="sm">
              <CardHeader><CardTitle>Members by academic year</CardTitle></CardHeader>
              <CardContent>
                <ul className="space-y-2 text-sm">
                  {ACADEMIC_YEARS.map((y) => ({ y, n: activeIn().filter((p) => p.year_of_study === y).length }))
                    .filter((r) => r.n > 0)
                    .map((r) => (
                      <li key={r.y} className="flex items-center justify-between">
                        <Link href={`/people?year=${r.y}`} className="hover:underline">{yearLabel(r.y)}</Link>
                        <span className="tabular-nums">{r.n}</span>
                      </li>
                    ))}
                  {activeIn().some((p) => !p.year_of_study) && (
                    <li className="flex items-center justify-between text-muted-foreground">
                      <span>Not set</span>
                      <span className="tabular-nums">{activeIn().filter((p) => !p.year_of_study).length}</span>
                    </li>
                  )}
                </ul>
              </CardContent>
            </Card>
            <Card size="sm">
              <CardHeader><CardTitle>Top skills</CardTitle></CardHeader>
              <CardContent><SkillDistribution people={activeIn()} catalogue={taxonomy.skills} kind="skill" limit={6} /></CardContent>
            </Card>
          </div>
        </section>
      )}

      {/* Heads and coordinators: each committee they oversee. */}
      {overseen.map((c) => {
        const active = activeIn(c.id);
        const committeeTeams = teams.filter((t) => t.committee_id === c.id && t.is_active);
        const incompleteHere = active.filter((p) => incomplete.has(p.id)).sort((a, b) => incomplete.get(a.id)! - incomplete.get(b.id)!);
        return (
          <section key={c.id} className="space-y-4">
            <h2 className="flex items-center gap-2 text-sm font-medium">
              <Link href={`/committees/${c.slug}`} className="hover:underline"><CommitteeTag name={c.name} color={c.color} /></Link>
            </h2>
            <Stats
              items={[
                { label: "Active members", value: active.length, href: `/people?committee=${c.id}` },
                { label: "Teams", value: committeeTeams.length, href: `/committees/${c.slug}` },
                { label: "Pending invites", value: pendingInvites.filter((i) => i.committee_id === c.id).length, href: "/people/invites" },
                { label: "Incomplete profiles", value: incompleteHere.length },
              ]}
            />
            <div className="grid gap-4 lg:grid-cols-3">
              <Card size="sm">
                <CardHeader><CardTitle>Team sizes</CardTitle></CardHeader>
                <CardContent>
                  {committeeTeams.length ? (
                    <ul className="space-y-2 text-sm">
                      {committeeTeams.map((t) => (
                        <li key={t.id} className="flex items-center justify-between gap-2">
                          <Link href={`/teams/${t.id}`} className="truncate hover:underline">{t.name}</Link>
                          <span className="tabular-nums">{active.filter((p) => p.memberships.some((m) => m.team_ids.includes(t.id))).length}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground">No teams yet.</p>
                  )}
                </CardContent>
              </Card>
              <Card size="sm">
                <CardHeader><CardTitle>Skills</CardTitle></CardHeader>
                <CardContent><SkillDistribution people={active} catalogue={taxonomy.skills} kind="skill" limit={5} /></CardContent>
              </Card>
              <Card size="sm">
                <CardHeader><CardTitle>Software</CardTitle></CardHeader>
                <CardContent><SkillDistribution people={active} catalogue={taxonomy.skills} kind="software" limit={5} /></CardContent>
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
