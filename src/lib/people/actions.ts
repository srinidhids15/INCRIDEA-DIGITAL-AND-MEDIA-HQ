"use server";

// Every mutation runs as the signed-in user, so RLS decides what is allowed; these actions only
// validate input and turn database errors into readable messages.
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { emailAllowed, getSession } from "@/lib/auth";
import { sendSignInLink } from "@/lib/mailer";
import { fail, noRows, type ActionResult } from "./result";
import { type Role, ROLE_ORDER, EQUIPMENT_CATEGORIES, PLATFORMS, WORK_PREFERENCES, AVAILABILITY, OWNERSHIP } from "./constants";

const done = (): ActionResult => {
  revalidatePath("/", "layout");
  return { ok: true };
};
const text = (v: FormDataEntryValue | null, max: number) => {
  const s = String(v ?? "").trim();
  return s ? s.slice(0, max) : null;
};
const oneOf = <T extends string>(list: readonly { value: T }[], v: unknown) => list.find((x) => x.value === v)?.value;

async function me() {
  const { profile, edition } = await getSession();
  return { supabase: await createClient(), userId: profile.id, edition };
}

// ───────────── Own profile ─────────────

export async function updateProfile(form: FormData): Promise<ActionResult> {
  const { supabase, userId } = await me();
  const full_name = text(form.get("full_name"), 120);
  if (!full_name) return { ok: false, error: "Name is required." };
  const year = Number(form.get("year_of_study"));
  const prefs = form.getAll("work_preferences").filter((p) => oneOf(WORK_PREFERENCES, p)) as string[];
  const { data, error } = await supabase
    .from("profiles")
    .update({
      full_name,
      usn: text(form.get("usn"), 20)?.toUpperCase() ?? null,
      department: text(form.get("department"), 80),
      year_of_study: year >= 1 && year <= 5 ? year : null,
      section: text(form.get("section"), 10),
      bio: text(form.get("bio"), 500),
      work_preferences: prefs,
    })
    .eq("id", userId)
    .select("id");
  if (error) return error.code === "23505" ? { ok: false, error: "That USN is already used by another profile." } : fail(error);

  const phone = text(form.get("phone"), 20);
  if (phone && !/^\+?[0-9 ()-]{7,20}$/.test(phone)) return { ok: false, error: "Enter a valid phone number." };
  const priv = await supabase
    .from("profile_private")
    .update({ phone, whatsapp: text(form.get("whatsapp"), 20) })
    .eq("profile_id", userId);
  if (priv.error) return fail(priv.error);
  return noRows(data) ?? done();
}

export async function setAvatar(url: string | null): Promise<ActionResult> {
  const { supabase, userId } = await me();
  if (url && !url.startsWith(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/avatars/${userId}/`))
    return { ok: false, error: "Invalid image." };
  const { error } = await supabase.from("profiles").update({ avatar_url: url }).eq("id", userId);
  return error ? fail(error) : done();
}

export async function finishOnboarding(): Promise<ActionResult> {
  const { supabase, userId } = await me();
  const { error } = await supabase.from("profiles").update({ onboarded_at: new Date().toISOString() }).eq("id", userId);
  return error ? fail(error) : done();
}

// ───────────── Own skills ─────────────

export type SkillInput = {
  skill_id: string;
  proficiency: number | null;
  is_learning: boolean;
  wants_to_learn: boolean;
  available: boolean;
  is_preferred: boolean;
};

export async function saveMySkill(s: SkillInput): Promise<ActionResult> {
  const { supabase, userId } = await me();
  const proficiency = s.proficiency && s.proficiency >= 1 && s.proficiency <= 4 ? s.proficiency : null;
  if (!proficiency && !s.wants_to_learn) return { ok: false, error: "Pick a level, or mark it as something you want to learn." };
  const values = {
    proficiency,
    is_learning: !!s.is_learning,
    wants_to_learn: !!s.wants_to_learn,
    available: !!s.available,
    is_preferred: !!s.is_preferred,
  };
  // Not an upsert: the key columns aren't updatable (column grants), and ON CONFLICT DO UPDATE would set them.
  const upd = await supabase.from("member_skills").update(values).eq("profile_id", userId).eq("skill_id", s.skill_id).select("skill_id");
  if (upd.error) return fail(upd.error);
  if (upd.data.length) return done();
  const { error } = await supabase.from("member_skills").insert({ ...values, profile_id: userId, skill_id: s.skill_id });
  return error ? fail(error) : done();
}

export async function removeMySkill(skillId: string): Promise<ActionResult> {
  const { supabase, userId } = await me();
  const { error } = await supabase.from("member_skills").delete().eq("profile_id", userId).eq("skill_id", skillId);
  return error ? fail(error) : done();
}

export async function suggestSkill(form: FormData): Promise<ActionResult> {
  const { supabase } = await me();
  const name = text(form.get("name"), 80);
  const kind = form.get("kind") === "software" ? "software" : "skill";
  if (!name) return { ok: false, error: "Enter a name." };
  const { data: existing } = await supabase.from("skills").select("name").ilike("name", name).maybeSingle();
  if (existing) return { ok: false, error: `"${existing.name}" is already in the list. Search for it in the picker.` };
  const { error } = await supabase.from("skill_suggestions").insert({
    name,
    kind,
    committee_id: text(form.get("committee_id"), 40),
    note: text(form.get("note"), 300),
  });
  if (error?.code === "23505") return { ok: false, error: "Someone has already suggested that. It's waiting for review." };
  return error ? fail(error) : done();
}

export async function setSkillVerified(profileId: string, skillId: string, verified: boolean): Promise<ActionResult> {
  const { supabase } = await me();
  const { error } = await supabase.rpc("set_skill_verified", { p_profile: profileId, p_skill: skillId, p_verified: verified });
  return error ? fail(error) : done();
}

// ───────────── Own equipment & portfolio ─────────────

export async function saveEquipment(form: FormData): Promise<ActionResult> {
  const { supabase, userId } = await me();
  const row = {
    name: text(form.get("name"), 120),
    category: oneOf(EQUIPMENT_CATEGORIES, form.get("category")),
    ownership: oneOf(OWNERSHIP, form.get("ownership")) ?? "owned",
    availability: oneOf(AVAILABILITY, form.get("availability")) ?? "available",
    notes: text(form.get("notes"), 300),
  };
  if (!row.name || !row.category) return { ok: false, error: "Name and type are required." };
  const id = text(form.get("id"), 40);
  const { error } = id
    ? await supabase.from("member_equipment").update({ ...row, name: row.name, category: row.category }).eq("id", id)
    : await supabase.from("member_equipment").insert({ ...row, name: row.name, category: row.category, profile_id: userId });
  return error ? fail(error) : done();
}

export async function deleteEquipment(id: string): Promise<ActionResult> {
  const { supabase } = await me();
  const { error } = await supabase.from("member_equipment").delete().eq("id", id);
  return error ? fail(error) : done();
}

export async function addPortfolioLink(form: FormData): Promise<ActionResult> {
  const { supabase, userId } = await me();
  const url = text(form.get("url"), 500);
  if (!url || !/^https?:\/\/[^\s.]+\.[^\s]+$/i.test(url)) return { ok: false, error: "Enter a full link starting with https://" };
  const { error } = await supabase.from("portfolio_items").insert({
    profile_id: userId,
    kind: "link",
    platform: oneOf(PLATFORMS, form.get("platform")) ?? "other",
    url,
    title: text(form.get("title"), 120),
  });
  return error ? fail(error) : done();
}

export async function addPortfolioImage(storagePath: string, title: string | null): Promise<ActionResult> {
  const { supabase, userId } = await me();
  if (!storagePath.startsWith(`${userId}/`)) return { ok: false, error: "Invalid upload." };
  const { error } = await supabase
    .from("portfolio_items")
    .insert({ profile_id: userId, kind: "image", storage_path: storagePath, title: title?.slice(0, 120) || null });
  if (error?.code === "23514") {
    await supabase.storage.from("portfolio").remove([storagePath]);
    return { ok: false, error: "You can upload up to 6 images. Remove one first." };
  }
  return error ? fail(error) : done();
}

export async function deletePortfolioItem(id: string): Promise<ActionResult> {
  const { supabase } = await me();
  const { data, error } = await supabase.from("portfolio_items").delete().eq("id", id).select("storage_path");
  if (error) return fail(error);
  const path = data?.[0]?.storage_path;
  if (path) await supabase.storage.from("portfolio").remove([path]);
  return noRows(data) ?? done();
}

// ───────────── Invitations ─────────────

const isRole = (r: unknown): r is Role => ROLE_ORDER.includes(r as Role);

export async function createInvite(form: FormData): Promise<ActionResult> {
  const { supabase, userId, edition } = await me();
  if (!edition) return { ok: false, error: "There is no active edition." };
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const committee_id = text(form.get("committee_id"), 40);
  const role = form.get("role");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Enter a valid email address." };
  if (!emailAllowed(email)) return { ok: false, error: `Only @${process.env.ALLOWED_EMAIL_DOMAIN} addresses can be invited.` };
  if (!committee_id || !isRole(role)) return { ok: false, error: "Choose a committee and role." };

  // Already an active member of this committee? Then there's nothing to invite them to.
  const { data: existing } = await supabase
    .from("memberships")
    .select("id, status, profile:profiles!inner(email)")
    .eq("edition_id", edition.id)
    .eq("committee_id", committee_id)
    .eq("profile.email", email)
    .maybeSingle();
  if (existing?.status === "active") return { ok: false, error: "This person is already an active member of that committee." };

  const { error } = await supabase.from("invites").insert({
    email,
    full_name: text(form.get("full_name"), 120),
    edition_id: edition.id,
    committee_id,
    team_id: text(form.get("team_id"), 40),
    role,
    invited_by: userId,
    last_sent_at: new Date().toISOString(),
    send_count: 1,
  });
  if (error?.code === "23505") return { ok: false, error: "There's already an open invitation for this email and committee." };
  if (error?.code === "42501") return { ok: false, error: "You can't invite someone to that committee with that role." };
  if (error) return fail(error);

  const mailError = await sendSignInLink(email);
  revalidatePath("/", "layout");
  return mailError
    ? { ok: false, error: "Invitation saved, but the email couldn't be sent. Use Resend to try again." }
    : { ok: true };
}

export async function resendInvite(id: string): Promise<ActionResult> {
  const { supabase } = await me();
  const { data: inv, error: readErr } = await supabase.from("invites").select("email, send_count").eq("id", id).maybeSingle();
  if (readErr || !inv) return fail(readErr, "Invitation not found.");
  const { data, error } = await supabase
    .from("invites")
    .update({
      revoked_at: null,
      revoked_by: null,
      expires_at: new Date(Date.now() + 14 * 864e5).toISOString(),
      last_sent_at: new Date().toISOString(),
      send_count: inv.send_count + 1,
    })
    .eq("id", id)
    .select("id");
  if (error?.code === "23505") return { ok: false, error: "There's already another open invitation for this email and committee." };
  if (error) return fail(error);
  if (noRows(data)) return noRows(data)!;
  const mailError = await sendSignInLink(inv.email);
  revalidatePath("/", "layout");
  return mailError ? { ok: false, error: "Couldn't send the email. Try again in a minute." } : { ok: true };
}

export async function revokeInvite(id: string): Promise<ActionResult> {
  const { supabase, userId } = await me();
  const { data, error } = await supabase
    .from("invites")
    .update({ revoked_at: new Date().toISOString(), revoked_by: userId })
    .eq("id", id)
    .select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

// ───────────── Memberships ─────────────

export async function setMembershipRole(membershipId: string, role: Role): Promise<ActionResult> {
  if (!isRole(role)) return { ok: false, error: "Unknown role." };
  const { supabase, userId } = await me();
  const { data: m } = await supabase.from("memberships").select("profile_id").eq("id", membershipId).maybeSingle();
  if (m?.profile_id === userId) return { ok: false, error: "You can't change your own role." };
  const { data, error } = await supabase.from("memberships").update({ role }).eq("id", membershipId).select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

export async function setMembershipStatus(membershipId: string, status: "active" | "inactive"): Promise<ActionResult> {
  const { supabase, userId } = await me();
  const { data: m } = await supabase.from("memberships").select("profile_id").eq("id", membershipId).maybeSingle();
  if (m?.profile_id === userId) return { ok: false, error: "You can't deactivate your own membership." };
  const { data, error } = await supabase
    .from("memberships")
    .update({ status: status === "inactive" ? "inactive" : "active" })
    .eq("id", membershipId)
    .select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

// ───────────── Teams ─────────────

export async function saveTeam(form: FormData): Promise<ActionResult<{ id: string }>> {
  const { supabase, edition } = await me();
  if (!edition) return { ok: false, error: "There is no active edition." };
  const name = text(form.get("name"), 80);
  if (!name) return { ok: false, error: "Team name is required." };
  const description = text(form.get("description"), 300);
  const id = text(form.get("id"), 40);
  const res = id
    ? await supabase.from("teams").update({ name, description }).eq("id", id).select("id")
    : await supabase
        .from("teams")
        .insert({ name, description, edition_id: edition.id, committee_id: String(form.get("committee_id")) })
        .select("id");
  if (res.error?.code === "23505") return { ok: false, error: "A team with that name already exists in this committee." };
  if (res.error) return fail(res.error);
  if (noRows(res.data)) return noRows(res.data)!;
  revalidatePath("/", "layout");
  return { ok: true, data: { id: res.data[0].id } };
}

export async function setTeamActive(teamId: string, isActive: boolean): Promise<ActionResult> {
  const { supabase } = await me();
  const { data, error } = await supabase.from("teams").update({ is_active: isActive }).eq("id", teamId).select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

export async function setTeamLead(teamId: string, membershipId: string | null): Promise<ActionResult> {
  const { supabase } = await me();
  const { data, error } = await supabase.from("teams").update({ lead_membership_id: membershipId }).eq("id", teamId).select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

export async function addTeamMembers(teamId: string, membershipIds: string[]): Promise<ActionResult> {
  const { supabase } = await me();
  const { data: team } = await supabase.from("teams").select("edition_id, committee_id").eq("id", teamId).maybeSingle();
  if (!team) return { ok: false, error: "Team not found." };
  const { error } = await supabase.from("team_members").upsert(
    membershipIds.map((membership_id) => ({ team_id: teamId, membership_id, ...team })),
    { ignoreDuplicates: true },
  );
  if (error?.code === "23503") return { ok: false, error: "Only members of this team's committee can join it." };
  return error ? fail(error) : done();
}

export async function removeTeamMember(teamId: string, membershipId: string): Promise<ActionResult> {
  const { supabase } = await me();
  const { data: team } = await supabase.from("teams").select("lead_membership_id").eq("id", teamId).maybeSingle();
  if (team?.lead_membership_id === membershipId) return { ok: false, error: "Choose a different team leader first." };
  const { data, error } = await supabase
    .from("team_members")
    .delete()
    .eq("team_id", teamId)
    .eq("membership_id", membershipId)
    .select("team_id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

// ───────────── Skills library (heads + super admin) ─────────────

export async function saveCategory(form: FormData): Promise<ActionResult> {
  const { supabase } = await me();
  const name = text(form.get("name"), 60);
  if (!name) return { ok: false, error: "Name is required." };
  const id = text(form.get("id"), 40);
  const sort_order = Number(form.get("sort_order")) || 0;
  const res = id
    ? await supabase.from("skill_categories").update({ name, sort_order }).eq("id", id).select("id")
    : await supabase
        .from("skill_categories")
        .insert({ name, sort_order, kind: form.get("kind") === "software" ? "software" : "skill" })
        .select("id");
  if (res.error) return fail(res.error);
  return noRows(res.data) ?? done();
}

export async function setCategoryActive(id: string, isActive: boolean): Promise<ActionResult> {
  const { supabase } = await me();
  const { data, error } = await supabase.from("skill_categories").update({ is_active: isActive }).eq("id", id).select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

const parseAliases = (v: FormDataEntryValue | null) =>
  [...new Set(String(v ?? "").split(",").map((a) => a.trim().toLowerCase()).filter(Boolean))].slice(0, 12);

export async function saveSkill(form: FormData): Promise<ActionResult> {
  const { supabase, userId } = await me();
  const name = text(form.get("name"), 80);
  const category_id = text(form.get("category_id"), 40);
  if (!name || !category_id) return { ok: false, error: "Name and category are required." };
  const aliases = parseAliases(form.get("aliases"));
  const id = text(form.get("id"), 40);
  const res = id
    ? await supabase.from("skills").update({ name, category_id, aliases }).eq("id", id).select("id")
    : await supabase.from("skills").insert({ name, category_id, aliases, created_by: userId }).select("id");
  if (res.error?.code === "23505") return { ok: false, error: "A skill with that name already exists." };
  if (res.error) return fail(res.error);
  if (noRows(res.data)) return noRows(res.data)!;
  return setSkillCommittees(res.data[0].id, form.getAll("committee_ids").map(String));
}

async function setSkillCommittees(skillId: string, committeeIds: string[]): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: current, error } = await supabase.from("skill_committees").select("committee_id").eq("skill_id", skillId);
  if (error) return fail(error);
  const have = new Set(current.map((c) => c.committee_id));
  const add = committeeIds.filter((c) => !have.has(c));
  const remove = [...have].filter((c) => !committeeIds.includes(c));
  if (add.length) {
    const r = await supabase.from("skill_committees").insert(add.map((committee_id) => ({ skill_id: skillId, committee_id })));
    if (r.error) return fail(r.error);
  }
  if (remove.length) {
    const r = await supabase.from("skill_committees").delete().eq("skill_id", skillId).in("committee_id", remove);
    if (r.error) return fail(r.error);
  }
  return done();
}

export async function setSkillActive(id: string, isActive: boolean): Promise<ActionResult> {
  const { supabase } = await me();
  const { data, error } = await supabase.from("skills").update({ is_active: isActive }).eq("id", id).select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

export async function reviewSuggestion(form: FormData): Promise<ActionResult> {
  const { supabase, userId } = await me();
  const id = String(form.get("id"));
  const approve = form.get("decision") === "approve";
  let skill_id: string | null = null;
  if (approve) {
    const name = text(form.get("name"), 80);
    const category_id = text(form.get("category_id"), 40);
    if (!name || !category_id) return { ok: false, error: "Choose a category for the new skill." };
    const ins = await supabase.from("skills").insert({ name, category_id, created_by: userId }).select("id");
    if (ins.error?.code === "23505") return { ok: false, error: "A skill with that name already exists. Reject this suggestion instead." };
    if (ins.error) return fail(ins.error);
    skill_id = ins.data[0].id;
    const committee_id = text(form.get("committee_id"), 40);
    if (committee_id) await supabase.from("skill_committees").insert({ skill_id, committee_id });
  }
  const { data, error } = await supabase
    .from("skill_suggestions")
    .update({ status: approve ? "approved" : "rejected", reviewed_by: userId, reviewed_at: new Date().toISOString(), skill_id })
    .eq("id", id)
    .select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}
