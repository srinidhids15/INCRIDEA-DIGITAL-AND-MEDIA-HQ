import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ExternalLinkIcon, MailIcon, PencilIcon, PhoneIcon, ShieldCheckIcon } from "lucide-react";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCommittees, getPrivate, getTaxonomy, getTeams } from "@/lib/people/queries";
import { access } from "@/lib/people/access";
import {
  AVAILABILITY, EQUIPMENT_CATEGORIES, OWNERSHIP, PLATFORMS, WORK_PREFERENCES, labelOf, yearLabel, type Role,
} from "@/lib/people/constants";
import { completion } from "@/lib/people/completion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { CommitteeTag, Level, PersonAvatar, RoleBadge, StatusBadge } from "@/components/people/badges";
import { DutyStatusBadge } from "@/components/events/event-badges";
import { formatDay, formatTime } from "@/lib/events/schedule";
import { blockLabel, dutyStatusLabel, reasonLabel } from "@/lib/availability/availability";
import { MembershipControls, VerifyToggle } from "./controls";

export const metadata: Metadata = { title: "Profile" };
export const instant = false;

export default async function ProfilePage({ params }: PageProps<"/people/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const session = await getSession();
  const can = access(session);
  const supabase = await createClient();
  const editionId = session.edition?.id;

  const [profileRes, membershipsRes, skillsRes, gearRes, portfolioRes, priv, taxonomy, committees, teams] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, email, full_name, avatar_url, usn, department, year_of_study, section, bio, work_preferences")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("memberships")
      .select("id, committee_id, role, status, joined_on, team_members(team_id)")
      .eq("profile_id", id)
      .eq("edition_id", editionId ?? ""),
    supabase
      .from("member_skills")
      .select("skill_id, proficiency, is_learning, wants_to_learn, available, is_preferred, verified_at, verifier:profiles!member_skills_verified_by_fkey(full_name)")
      .eq("profile_id", id),
    supabase.from("member_equipment").select("id, name, category, ownership, availability, notes").eq("profile_id", id).order("created_at"),
    supabase.from("portfolio_items").select("id, kind, platform, url, storage_path, title").eq("profile_id", id).order("created_at"),
    getPrivate(supabase, id),
    getTaxonomy(),
    getCommittees(editionId),
    getTeams(editionId),
  ]);
  if (profileRes.error) throw profileRes.error;
  const p = profileRes.data;
  if (!p) notFound(); // missing, or hidden by RLS

  const memberships = membershipsRes.data ?? [];
  // Time off and live status, if the viewer may see this person's availability (RLS decides; the rpc tells
  // us whether "nothing listed" means available or just hidden).
  const [canSeeAvail, blocksRes, statusRes] = editionId
    ? await Promise.all([
        supabase.rpc("can_view_availability", { p_profile: id, p_edition: editionId }),
        supabase.from("unavailability").select("id, starts_at, ends_at, reason, note").eq("profile_id", id).eq("edition_id", editionId)
          .gt("ends_at", new Date().toISOString()).order("starts_at").limit(5),
        supabase.from("duty_status").select("status, venue").eq("profile_id", id).eq("edition_id", editionId).maybeSingle(),
      ])
    : [{ data: false }, { data: [] }, { data: null }];
  // Upcoming event duties (the duty sheet is visible to the whole edition).
  const dutiesRes = memberships.length
    ? await supabase
        .from("event_assignments")
        .select("id, event_id, responsibility, reporting_at, starts_at, ends_at, location, status, ec:event_committees(event:events(name))")
        .in("membership_id", memberships.map((m) => m.id))
        .neq("status", "cancelled")
        .gt("ends_at", new Date().toISOString())
        .order("starts_at")
        .limit(10)
    : { data: [], error: null };
  if (dutiesRes.error) throw dutiesRes.error;
  const isSelf = p.id === session.profile.id;
  const committeeById = new Map(committees.map((c) => [c.id, c]));
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const skillById = new Map(taxonomy.skills.map((s) => [s.id, s]));

  // Reporting head for each committee the person belongs to.
  const { data: heads } = await supabase
    .from("memberships")
    .select("committee_id, profile:profiles(id, full_name, email)")
    .eq("edition_id", editionId ?? "")
    .eq("role", "head")
    .eq("status", "active")
    .in("committee_id", memberships.map((m) => m.committee_id));

  const myLeadTeams = new Set(
    teams.filter((t) => t.lead_membership_id && session.memberships.some((m) => m.id === t.lead_membership_id)).map((t) => t.id),
  );
  const canVerify =
    !isSelf &&
    (can.isSuper ||
      memberships.some((m) => m.status === "active" && can.atLeast(m.committee_id, "coordinator")) ||
      memberships.some((m) => m.team_members.some((tm) => myLeadTeams.has(tm.team_id))));

  const skills = (skillsRes.data ?? []).filter((s) => skillById.has(s.skill_id));
  const byKind = (kind: "skill" | "software") =>
    skills
      .filter((s) => skillById.get(s.skill_id)!.kind === kind)
      .sort((a, b) => (b.proficiency ?? 0) - (a.proficiency ?? 0) || skillById.get(a.skill_id)!.name.localeCompare(skillById.get(b.skill_id)!.name));
  const portfolio = portfolioRes.data ?? [];
  const pct = completion({
    ...p,
    phone: priv ? priv.phone : undefined,
    skillCount: byKind("skill").length,
    softwareCount: byKind("software").length,
    portfolioCount: portfolio.length,
  }).percent;
  const name = p.full_name ?? p.email;

  const skillList = (kind: "skill" | "software") => {
    const rows = byKind(kind);
    if (!rows.length) return <p className="text-sm text-muted-foreground">None added yet.</p>;
    return (
      <ul className="divide-y">
        {rows.map((s) => {
          const verifier = s.verifier as unknown as { full_name: string | null } | null;
          return (
            <li key={s.skill_id} className="flex items-center gap-3 py-2 text-sm">
              <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                <span className="mr-1 font-medium">{skillById.get(s.skill_id)!.name}</span>
                {s.is_preferred && <Badge variant="secondary">Preferred</Badge>}
                {s.is_learning && <Badge variant="outline">Learning</Badge>}
                {s.proficiency !== null && !s.available && <Badge variant="outline" className="text-muted-foreground">Not taking work</Badge>}
                {s.verified_at && (
                  <Badge variant="outline" className="gap-1 text-emerald-700 dark:text-emerald-400" title={verifier?.full_name ? `Verified by ${verifier.full_name}` : "Verified"}>
                    <ShieldCheckIcon className="size-3" /> Verified
                  </Badge>
                )}
              </span>
              <span className="w-36 shrink-0">
                <Level value={s.proficiency} />
              </span>
              {canVerify && s.proficiency !== null && <VerifyToggle profileId={p.id} skillId={s.skill_id} verified={!!s.verified_at} />}
            </li>
          );
        })}
      </ul>
    );
  };

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      {/* Overview */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <PersonAvatar name={name} url={p.avatar_url} className="size-16 text-base" />
        <div className="min-w-0 flex-1 space-y-1">
          <h1 className="text-xl font-semibold tracking-tight">{name}</h1>
          <p className="text-sm text-muted-foreground">
            {[p.department, yearLabel(p.year_of_study), p.section && `Section ${p.section}`, p.usn].filter(Boolean).join(" · ") || "Academic details not added"}
          </p>
          <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-sm">
            <a href={`mailto:${p.email}`} className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground">
              <MailIcon className="size-3.5" /> {p.email}
            </a>
            {priv?.phone && (
              <a href={`tel:${priv.phone}`} className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground">
                <PhoneIcon className="size-3.5" /> {priv.phone}
              </a>
            )}
          </div>
        </div>
        {isSelf && (
          <div className="flex items-center gap-3 sm:flex-col sm:items-end">
            <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/settings/profile" />}>
              <PencilIcon /> Edit profile
            </Button>
            <div className="w-36 space-y-1 text-right text-xs text-muted-foreground">
              <Progress value={pct} aria-label="Profile completion" />
              {pct}% complete
            </div>
          </div>
        )}
      </div>
      {p.bio && <p className="max-w-3xl text-sm leading-relaxed whitespace-pre-line">{p.bio}</p>}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card size="sm">
            <CardHeader>
              <CardTitle>Committee membership</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {memberships.length === 0 && <p className="text-sm text-muted-foreground">Not a member in {session.edition?.name ?? "this edition"}.</p>}
              {memberships.map((m) => {
                const c = committeeById.get(m.committee_id);
                const head = heads?.find((h) => h.committee_id === m.committee_id)?.profile as unknown as { id: string; full_name: string | null; email: string } | null;
                const teamNames = m.team_members.map((t) => teamById.get(t.team_id)).filter(Boolean);
                const grantable = can.grantable(m.committee_id);
                const manageable = !isSelf && grantable.includes(m.role as Role);
                return (
                  <div key={m.id} className="rounded-lg border p-3 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      {c && <CommitteeTag name={c.name} color={c.color} />}
                      <RoleBadge role={m.role} />
                      <StatusBadge status={m.status} />
                      {manageable && (
                        <span className="ml-auto">
                          <MembershipControls membershipId={m.id} role={m.role} status={m.status} grantable={grantable} />
                        </span>
                      )}
                    </div>
                    <dl className="mt-2 grid grid-cols-[7rem_1fr] gap-y-1 text-muted-foreground">
                      <dt>Edition</dt>
                      <dd className="text-foreground">{session.edition?.name}</dd>
                      <dt>Teams</dt>
                      <dd className="text-foreground">
                        {teamNames.length
                          ? teamNames.map((t, i) => (
                              <span key={t!.id}>
                                {i > 0 && ", "}
                                <Link href={`/teams/${t!.id}`} className="hover:underline">{t!.name}</Link>
                                {t!.lead_membership_id === m.id && " (lead)"}
                              </span>
                            ))
                          : "—"}
                      </dd>
                      <dt>Reports to</dt>
                      <dd className="text-foreground">
                        {head && head.id !== p.id ? <Link href={`/people/${head.id}`} className="hover:underline">{head.full_name ?? head.email}</Link> : "—"}
                      </dd>
                      <dt>Joined</dt>
                      <dd className="text-foreground">{new Date(m.joined_on).toLocaleDateString("en-IN", { dateStyle: "medium" })}</dd>
                    </dl>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          {dutiesRes.data.length > 0 && (
            <Card size="sm">
              <CardHeader>
                <CardTitle>Upcoming event duties</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="divide-y text-sm">
                  {dutiesRes.data.map((d) => (
                    <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <div className="min-w-0">
                        <p className="font-medium">{d.responsibility}</p>
                        <Link href={`/events/${d.event_id}`} className="text-xs text-muted-foreground hover:underline">
                          {(d.ec as unknown as { event: { name: string } | null } | null)?.event?.name} · {formatDay(d.reporting_at ?? d.starts_at)}, {formatTime(d.reporting_at ?? d.starts_at)}
                          {d.location && ` · ${d.location}`}
                        </Link>
                      </div>
                      <DutyStatusBadge status={d.status} />
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          <Card size="sm">
            <CardHeader>
              <CardTitle>Skills</CardTitle>
            </CardHeader>
            <CardContent>
              {skillList("skill")}
            </CardContent>
          </Card>

          <Card size="sm">
            <CardHeader>
              <CardTitle>Software</CardTitle>
            </CardHeader>
            <CardContent>
              {skillList("software")}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card size="sm">
            <CardHeader>
              <CardTitle>Availability</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {(p.work_preferences ?? []).length ? (
                <div className="flex flex-wrap gap-1">
                  {p.work_preferences.map((w) => (
                    <Badge key={w} variant="secondary" className="font-normal">{labelOf(WORK_PREFERENCES, w)}</Badge>
                  ))}
                </div>
              ) : (
                <p className="text-muted-foreground">No work preferences added.</p>
              )}
              {skills.some((s) => s.wants_to_learn && s.proficiency === null) && (
                <p className="text-muted-foreground">
                  Wants to learn:{" "}
                  <span className="text-foreground">
                    {skills.filter((s) => s.wants_to_learn && s.proficiency === null).map((s) => skillById.get(s.skill_id)!.name).join(", ")}
                  </span>
                </p>
              )}
              {canSeeAvail.data ? (
                <>
                  {statusRes.data && (
                    <p>
                      <span className="font-medium">{dutyStatusLabel(statusRes.data.status)}</span>
                      {statusRes.data.venue && <span className="text-muted-foreground"> · {statusRes.data.venue}</span>}
                    </p>
                  )}
                  {blocksRes.data?.length ? (
                    <ul className="space-y-1">
                      {blocksRes.data.map((b) => (
                        <li key={b.id}>
                          <span className="font-medium">{reasonLabel(b.reason)}</span>{" "}
                          <span className="text-muted-foreground">{blockLabel(b)}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-muted-foreground">No time off marked: available.</p>
                  )}
                  <Link href="/availability" className="text-xs underline">{isSelf ? "Manage your availability" : "Team availability"}</Link>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">Time off is visible to their team, their committee&rsquo;s team leaders, and coordinators and heads.</p>
              )}
            </CardContent>
          </Card>

          <Card size="sm">
            <CardHeader>
              <CardTitle>Equipment</CardTitle>
            </CardHeader>
            <CardContent>
              {gearRes.data?.length ? (
                <ul className="space-y-2 text-sm">
                  {gearRes.data.map((g) => (
                    <li key={g.id}>
                      <p className="font-medium">{g.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {[labelOf(EQUIPMENT_CATEGORIES, g.category), labelOf(OWNERSHIP, g.ownership), labelOf(AVAILABILITY, g.availability)].join(" · ")}
                      </p>
                      {g.notes && <p className="text-xs text-muted-foreground">{g.notes}</p>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No equipment listed.</p>
              )}
              <p className="mt-3 text-xs text-muted-foreground">Listed equipment is personal and not a guarantee it’s available for an event.</p>
            </CardContent>
          </Card>

          <Card size="sm">
            <CardHeader>
              <CardTitle>Portfolio</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {portfolio.length === 0 && <p className="text-sm text-muted-foreground">No work samples yet.</p>}
              <ul className="space-y-1.5 text-sm">
                {portfolio
                  .filter((i) => i.kind === "link")
                  .map((i) => (
                    <li key={i.id}>
                      <a href={i.url!} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1.5 hover:underline">
                        <ExternalLinkIcon className="size-3.5 text-muted-foreground" />
                        {i.title || labelOf(PLATFORMS, i.platform)}
                      </a>
                    </li>
                  ))}
              </ul>
              <div className="grid grid-cols-3 gap-2">
                {portfolio
                  .filter((i) => i.kind === "image" && i.storage_path)
                  .map((i) => {
                    const url = supabase.storage.from("portfolio").getPublicUrl(i.storage_path!).data.publicUrl;
                    return (
                      <a key={i.id} href={url} target="_blank" rel="noopener noreferrer" title={i.title ?? undefined}>
                        {/* eslint-disable-next-line @next/next/no-img-element -- user uploads from Supabase storage */}
                        <img src={url} alt={i.title ?? "Portfolio image"} className="aspect-square w-full rounded-md border object-cover" loading="lazy" />
                      </a>
                    );
                  })}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
