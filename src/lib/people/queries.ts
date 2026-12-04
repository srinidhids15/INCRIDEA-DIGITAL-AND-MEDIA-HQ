import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Role, SkillKind } from "./constants";

type Client = Awaited<ReturnType<typeof createClient>>;

/** PostgREST caps responses at 1000 rows: page through until a short page comes back. */
export async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const size = 1000;
  const rows: T[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < size) return rows;
  }
}

export type TaxonomySkill = {
  id: string;
  name: string;
  aliases: string[];
  is_active: boolean;
  category_id: string;
  category: string;
  kind: SkillKind;
  committee_ids: string[];
};
export type TaxonomyCategory = { id: string; name: string; kind: SkillKind; sort_order: number; is_active: boolean };

export const getTaxonomy = cache(async () => {
  const supabase = await createClient();
  const [cats, skills, links] = await Promise.all([
    supabase.from("skill_categories").select("id, name, kind, sort_order, is_active").order("sort_order").order("name"),
    fetchAll((a, b) => supabase.from("skills").select("id, name, aliases, is_active, category_id").order("name").range(a, b)),
    fetchAll((a, b) => supabase.from("skill_committees").select("skill_id, committee_id").range(a, b)),
  ]);
  if (cats.error) throw cats.error;
  const categories: TaxonomyCategory[] = cats.data;
  const byCat = new Map(categories.map((c) => [c.id, c]));
  const committeesOf = new Map<string, string[]>();
  for (const l of links) committeesOf.set(l.skill_id, [...(committeesOf.get(l.skill_id) ?? []), l.committee_id]);
  const all: TaxonomySkill[] = skills.map((s) => {
    const c = byCat.get(s.category_id)!;
    return { ...s, category: c.name, kind: c.kind, committee_ids: committeesOf.get(s.id) ?? [] };
  });
  return { categories, skills: all };
});

export const getCommittees = cache(async (editionId: string | undefined) => {
  if (!editionId) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("edition_committees")
    .select("committee:committees(id, slug, name, short_name, color)")
    .eq("edition_id", editionId);
  if (error) throw error;
  return data
    .map((r) => r.committee as unknown as { id: string; slug: string; name: string; short_name: string; color: string })
    .sort((a, b) => a.name.localeCompare(b.name));
});

export type Team = {
  id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  committee_id: string;
  lead_membership_id: string | null;
};
export const getTeams = cache(async (editionId: string | undefined) => {
  if (!editionId) return [] as Team[];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("teams")
    .select("id, name, description, is_active, committee_id, lead_membership_id")
    .eq("edition_id", editionId)
    .order("name");
  if (error) throw error;
  return data as Team[];
});

export type MemberSkill = {
  skill_id: string;
  proficiency: number | null;
  is_learning: boolean;
  wants_to_learn: boolean;
  available: boolean;
  is_preferred: boolean;
  verified_at: string | null;
};

export type DirectoryMembership = {
  id: string;
  committee_id: string;
  role: Role;
  status: string;
  joined_on: string;
  team_ids: string[];
};
export type DirectoryPerson = {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  department: string | null;
  year_of_study: number | null;
  memberships: DirectoryMembership[];
  skills: MemberSkill[];
};

/**
 * Everyone with a membership in the edition, with their committees, teams and skills.
 * shortcut: loads the whole edition and filters in memory (fine for a few hundred members); move filtering
 * into a SQL view/RPC if the directory grows past a few thousand people.
 */
export const getDirectory = cache(async (editionId: string): Promise<DirectoryPerson[]> => {
  const supabase = await createClient();
  const [memberships, teamMembers, skills] = await Promise.all([
    fetchAll((a, b) =>
      supabase
        .from("memberships")
        .select("id, committee_id, role, status, joined_on, profile:profiles(id, email, full_name, avatar_url, department, year_of_study)")
        .eq("edition_id", editionId)
        .order("id")
        .range(a, b),
    ),
    fetchAll((a, b) => supabase.from("team_members").select("team_id, membership_id").eq("edition_id", editionId).range(a, b)),
    fetchAll((a, b) =>
      supabase
        .from("member_skills")
        .select("profile_id, skill_id, proficiency, is_learning, wants_to_learn, available, is_preferred, verified_at")
        .order("profile_id")
        .range(a, b),
    ),
  ]);

  const teamsOf = new Map<string, string[]>();
  for (const t of teamMembers) teamsOf.set(t.membership_id, [...(teamsOf.get(t.membership_id) ?? []), t.team_id]);
  const skillsOf = new Map<string, MemberSkill[]>();
  for (const { profile_id, ...s } of skills) skillsOf.set(profile_id, [...(skillsOf.get(profile_id) ?? []), s]);

  const people = new Map<string, DirectoryPerson>();
  for (const m of memberships) {
    const p = m.profile as unknown as Omit<DirectoryPerson, "memberships" | "skills"> | null;
    if (!p) continue; // profile hidden by RLS
    const person = people.get(p.id) ?? { ...p, memberships: [], skills: skillsOf.get(p.id) ?? [] };
    person.memberships.push({
      id: m.id,
      committee_id: m.committee_id,
      role: m.role,
      status: m.status,
      joined_on: m.joined_on,
      team_ids: teamsOf.get(m.id) ?? [],
    });
    people.set(p.id, person);
  }
  return [...people.values()];
});

export async function getPrivate(supabase: Client, profileId: string) {
  const { data } = await supabase.from("profile_private").select("phone, whatsapp").eq("profile_id", profileId).maybeSingle();
  return data; // null = not allowed to see
}

/** Everything the signed-in user edits about themselves (settings, onboarding, home). */
export const getMyProfile = cache(async (userId: string) => {
  const supabase = await createClient();
  const [profile, priv, skills, gear, portfolio] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, email, full_name, avatar_url, usn, department, year_of_study, section, bio, work_preferences, onboarded_at")
      .eq("id", userId)
      .single(),
    getPrivate(supabase, userId),
    supabase
      .from("member_skills")
      .select("skill_id, proficiency, is_learning, wants_to_learn, available, is_preferred, verified_at")
      .eq("profile_id", userId),
    supabase.from("member_equipment").select("id, name, category, ownership, availability, notes").eq("profile_id", userId).order("created_at"),
    supabase.from("portfolio_items").select("id, kind, platform, url, storage_path, title").eq("profile_id", userId).order("created_at"),
  ]);
  if (profile.error) throw profile.error;
  for (const r of [skills, gear, portfolio]) if (r.error) throw r.error;
  return {
    details: { ...profile.data, phone: priv?.phone ?? null, whatsapp: priv?.whatsapp ?? null },
    skills: skills.data!,
    equipment: gear.data!,
    portfolio: portfolio.data!.map((i) => ({
      ...i,
      imageUrl: i.storage_path ? supabase.storage.from("portfolio").getPublicUrl(i.storage_path).data.publicUrl : null,
    })),
  };
});
