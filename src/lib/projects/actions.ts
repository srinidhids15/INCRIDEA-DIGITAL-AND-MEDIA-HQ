"use server";

// Every mutation runs as the signed-in user: RLS and the project triggers decide what's allowed.
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth";
import { fail, noRows, type ActionResult } from "@/lib/people/result";
import { PRIORITIES } from "@/lib/tasks/workflow";
import { findMentions, parseLinks, PROJECT_ROLES, PROJECT_STATUSES } from "./projects";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const str = (v: FormDataEntryValue | null) => String(v ?? "").trim();
const day = (v: FormDataEntryValue | null) => (DAY.test(str(v)) ? str(v) : null);
const done = <T,>(data?: T): ActionResult<T> => {
  revalidatePath("/", "layout");
  return { ok: true, data };
};
const BAD = { ok: false as const, error: "Unknown item." };

async function ctx() {
  const session = await getSession();
  if (!session.edition) return null;
  return { session, editionId: session.edition.id, supabase: await createClient() };
}

function details(form: FormData) {
  const name = str(form.get("name"));
  if (name.length < 3 || name.length > 120) return "Give the project a name (3–120 characters).";
  const starts_on = day(form.get("starts_on")), target_on = day(form.get("target_on"));
  if (starts_on && target_on && target_on < starts_on) return "The target date must be after the start.";
  const priority = PRIORITIES.find((p) => p.value === str(form.get("priority")))?.value ?? "normal";
  const status = PROJECT_STATUSES.find((s) => s.value === str(form.get("status")))?.value ?? "active";
  return { name, description: str(form.get("description")).slice(0, 5000) || null, starts_on, target_on, priority, status };
}

export async function createProject(form: FormData): Promise<ActionResult<string>> {
  const c = await ctx();
  if (!c) return { ok: false, error: "There is no active edition." };
  const committee = str(form.get("committee_id"));
  const d = details(form);
  if (typeof d === "string") return { ok: false, error: d };
  if (!UUID.test(committee)) return { ok: false, error: "Pick the lead committee." };
  const { data, error } = await c.supabase.rpc("create_project", {
    p_committee: committee, p_name: d.name, p_description: d.description ?? undefined, p_starts_on: d.starts_on ?? undefined,
    p_target_on: d.target_on ?? undefined, p_priority: d.priority, p_status: d.status,
  });
  return error ? fail(error) : done(data as string);
}

export async function updateProject(id: string, form: FormData): Promise<ActionResult> {
  if (!UUID.test(id)) return BAD;
  const c = await ctx();
  if (!c) return { ok: false, error: "There is no active edition." };
  const d = details(form);
  if (typeof d === "string") return { ok: false, error: d };
  const { data, error } = await c.supabase.from("projects").update(d).eq("id", id).select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

/** Cover image: the browser uploads to assets/projects/<id>/…, then this records (or clears) it. */
export async function setProjectCover(id: string, path: string | null): Promise<ActionResult> {
  if (!UUID.test(id) || (path && !path.startsWith(`projects/${id}/`))) return BAD;
  const c = await ctx();
  if (!c) return { ok: false, error: "There is no active edition." };
  const { data: old } = await c.supabase.from("projects").select("cover_path").eq("id", id).maybeSingle();
  const { data, error } = await c.supabase.from("projects").update({ cover_path: path }).eq("id", id).select("id");
  if (error) return fail(error);
  if (noRows(data)) return noRows(data)!;
  if (old?.cover_path && old.cover_path !== path) await c.supabase.storage.from("assets").remove([old.cover_path]);
  return done();
}

export async function inviteCommittee(projectId: string, committeeId: string): Promise<ActionResult> {
  if (!UUID.test(projectId) || !UUID.test(committeeId)) return BAD;
  const c = await ctx();
  if (!c) return { ok: false, error: "There is no active edition." };
  const { error } = await c.supabase.from("project_committees").insert({ project_id: projectId, committee_id: committeeId, edition_id: c.editionId });
  return error ? fail(error) : done();
}

/** Accept an invitation for your committee (coordinator/head), or remove a committee (owner / that committee leaving). */
export async function setCommittee(projectId: string, committeeId: string, accept: boolean): Promise<ActionResult> {
  if (!UUID.test(projectId) || !UUID.test(committeeId)) return BAD;
  const c = await ctx();
  if (!c) return { ok: false, error: "There is no active edition." };
  const q = c.supabase.from("project_committees");
  const { data, error } = accept
    ? await q.update({ status: "joined" }).eq("project_id", projectId).eq("committee_id", committeeId).select("project_id")
    : await q.delete().eq("project_id", projectId).eq("committee_id", committeeId).select("project_id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

export async function addMember(projectId: string, membershipId: string, role: string): Promise<ActionResult> {
  if (!UUID.test(projectId) || !UUID.test(membershipId) || !PROJECT_ROLES.some((r) => r.value === role)) return BAD;
  const c = await ctx();
  if (!c) return { ok: false, error: "There is no active edition." };
  const { data: m } = await c.supabase.from("memberships").select("committee_id").eq("id", membershipId).eq("edition_id", c.editionId).maybeSingle();
  if (!m) return { ok: false, error: "Pick someone from a participating committee." };
  const { error } = await c.supabase.from("project_members")
    .insert({ project_id: projectId, membership_id: membershipId, committee_id: m.committee_id, edition_id: c.editionId, role });
  return error ? fail(error) : done();
}

/** Change a member's role, or remove them (role null). */
export async function setMember(projectId: string, membershipId: string, role: string | null): Promise<ActionResult> {
  if (!UUID.test(projectId) || !UUID.test(membershipId) || (role && !PROJECT_ROLES.some((r) => r.value === role))) return BAD;
  const c = await ctx();
  if (!c) return { ok: false, error: "There is no active edition." };
  const q = c.supabase.from("project_members");
  const { data, error } = role
    ? await q.update({ role }).eq("project_id", projectId).eq("membership_id", membershipId).select("project_id")
    : await q.delete().eq("project_id", projectId).eq("membership_id", membershipId).select("project_id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

/** Link or unlink a task / event. Linking never grants rights on the task itself. */
export async function linkWork(projectId: string, kind: "task" | "event", targetId: string, link: boolean): Promise<ActionResult> {
  if (!UUID.test(projectId) || !UUID.test(targetId) || (kind !== "task" && kind !== "event")) return BAD;
  const c = await ctx();
  if (!c) return { ok: false, error: "There is no active edition." };
  if (kind === "task") {
    const q = c.supabase.from("project_tasks");
    const { error } = link
      ? await q.insert({ project_id: projectId, task_id: targetId, edition_id: c.editionId })
      : await q.delete().eq("project_id", projectId).eq("task_id", targetId);
    return error ? fail(error) : done();
  }
  const q = c.supabase.from("project_events");
  const { error } = link
    ? await q.insert({ project_id: projectId, event_id: targetId, edition_id: c.editionId })
    : await q.delete().eq("project_id", projectId).eq("event_id", targetId);
  return error ? fail(error) : done();
}

/** Post an update or announcement. "@Full Name" mentions resolve against the project's members only. */
export async function postUpdate(projectId: string, form: FormData): Promise<ActionResult> {
  if (!UUID.test(projectId)) return BAD;
  const c = await ctx();
  if (!c) return { ok: false, error: "There is no active edition." };
  const body = str(form.get("body"));
  if (!body || body.length > 5000) return { ok: false, error: "Write the update (up to 5000 characters)." };
  const kind = str(form.get("kind")) === "announcement" ? "announcement" : "update";
  const { error } = await c.supabase.from("project_posts").insert({
    project_id: projectId, kind, body, links: parseLinks(str(form.get("links"))), mentions: await mentionsIn(c.supabase, projectId, body),
  });
  return error ? fail(error) : done();
}

export async function addComment(projectId: string, postId: string, body: string): Promise<ActionResult> {
  if (!UUID.test(projectId) || !UUID.test(postId)) return BAD;
  const text = body.trim();
  if (!text || text.length > 2000) return { ok: false, error: "Write a comment (up to 2000 characters)." };
  const c = await ctx();
  if (!c) return { ok: false, error: "There is no active edition." };
  const { error } = await c.supabase.from("project_comments")
    .insert({ project_id: projectId, post_id: postId, body: text, mentions: await mentionsIn(c.supabase, projectId, text) });
  return error ? fail(error) : done();
}

export async function pinPost(postId: string, pinned: boolean): Promise<ActionResult> {
  if (!UUID.test(postId)) return BAD;
  const c = await ctx();
  if (!c) return { ok: false, error: "There is no active edition." };
  const { error } = await c.supabase.rpc("pin_project_post", { p_post: postId, p_pinned: pinned });
  return error ? fail(error) : done();
}

export async function deletePost(kind: "post" | "comment", id: string): Promise<ActionResult> {
  if (!UUID.test(id)) return BAD;
  const c = await ctx();
  if (!c) return { ok: false, error: "There is no active edition." };
  const { data, error } = await c.supabase.from(kind === "post" ? "project_posts" : "project_comments").delete().eq("id", id).select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

async function mentionsIn(supabase: Awaited<ReturnType<typeof createClient>>, projectId: string, body: string) {
  if (!body.includes("@")) return [];
  const { data } = await supabase.from("project_members").select("membership:memberships(profile:profiles(id, full_name))").eq("project_id", projectId);
  const people = (data ?? []).flatMap((m) => (m.membership?.profile?.full_name ? [{ id: m.membership.profile.id, name: m.membership.profile.full_name }] : []));
  return findMentions(body, people);
}
