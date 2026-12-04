"use server";

// Every mutation runs as the signed-in user: RLS and the workflow functions decide what's allowed.
// These actions validate input and turn database errors into readable messages.
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth";
import { fail, noRows, type ActionResult } from "@/lib/people/result";
import { fromIstInput } from "./dates";
import { PRIORITIES, STATUSES, type TaskPriority, type TaskStatus } from "./workflow";

const done = <T,>(data?: T): ActionResult<T> => {
  revalidatePath("/", "layout");
  return { ok: true, data };
};
const text = (v: FormDataEntryValue | null, max: number) => {
  const s = String(v ?? "").trim();
  return s ? s.slice(0, max) : null;
};
const isUrl = (s: string) => /^https?:\/\/\S+$/i.test(s) && s.length <= 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ids = (vs: FormDataEntryValue[]) => [...new Set(vs.map(String).filter((v) => UUID.test(v)))];

async function client() {
  await getSession(); // signed in, or redirect
  return createClient();
}

/** "Label | https://…" or just a URL, one per line. */
function parseLinks(raw: string | null) {
  const links: { url: string; title: string | null }[] = [];
  for (const line of (raw ?? "").split("\n").map((l) => l.trim()).filter(Boolean)) {
    const [a, b] = line.includes("|") ? line.split("|").map((x) => x.trim()) : [null, line];
    if (!b || !isUrl(b)) return { error: `"${line.slice(0, 60)}" isn't a valid http(s) link.` } as const;
    links.push({ url: b, title: a?.slice(0, 160) || null });
  }
  if (links.length > 20) return { error: "Up to 20 reference links." } as const;
  return { links } as const;
}

function taskFields(form: FormData) {
  const title = text(form.get("title"), 160);
  if (!title || title.length < 3) return { error: "Give the task a title (at least 3 characters)." } as const;
  const priority = String(form.get("priority") || "normal") as TaskPriority;
  if (!PRIORITIES.some((p) => p.value === priority)) return { error: "Pick a priority." } as const;
  const dueRaw = text(form.get("due_at"), 20);
  const due_at = fromIstInput(dueRaw);
  if (dueRaw && !due_at) return { error: "Enter a valid deadline." } as const;
  const start = text(form.get("start_on"), 10);
  if (start && !/^\d{4}-\d{2}-\d{2}$/.test(start)) return { error: "Enter a valid start date." } as const;
  return {
    fields: {
      title,
      team_id: ids([form.get("team_id") ?? ""])[0] ?? null,
      category_id: ids([form.get("category_id") ?? ""])[0] ?? null,
      description: text(form.get("description"), 5000),
      deliverables: text(form.get("deliverables"), 2000),
      instructions: text(form.get("instructions"), 2000),
      priority,
      start_on: start,
      due_at,
    },
  } as const;
}

const dateError = (e: { code?: string; message?: string } | null) =>
  e?.code === "23514" && e.message?.includes("start_on") ? { ok: false as const, error: "The start date must be on or before the deadline." } : null;

// ───────────── Create / edit / delete ─────────────

export async function createTask(form: FormData): Promise<ActionResult<string>> {
  const supabase = await client();
  const committee = ids([form.get("committee_id") ?? ""])[0];
  if (!committee) return { ok: false, error: "Pick a committee." };
  const parsed = taskFields(form);
  if ("error" in parsed) return { ok: false, error: parsed.error! };
  const links = parseLinks(text(form.get("links"), 20000));
  if ("error" in links) return { ok: false, error: links.error! };
  const assignees = ids(form.getAll("assignees"));
  const primary = ids([form.get("primary") ?? ""])[0];
  const f = parsed.fields;

  const { data, error } = await supabase.rpc("create_task", {
    p_committee: committee,
    p_title: f.title,
    p_team: f.team_id ?? undefined,
    p_category: f.category_id ?? undefined,
    p_description: f.description ?? undefined,
    p_deliverables: f.deliverables ?? undefined,
    p_instructions: f.instructions ?? undefined,
    p_priority: f.priority,
    p_start: f.start_on ?? undefined,
    p_due: f.due_at ?? undefined,
    p_skills: ids(form.getAll("skills")),
    p_links: links.links,
    p_assignees: assignees,
    p_primary: primary && assignees.includes(primary) ? primary : undefined,
  });
  if (error) return dateError(error) ?? fail(error, "Couldn't create the task.");
  // Created from a support request: link it (RLS: the request's receiving managers who may manage this task).
  const request = ids([form.get("request_id") ?? ""])[0];
  if (request) {
    const link = await supabase.from("support_request_tasks").insert({ request_id: request, task_id: data as string } as never);
    if (link.error) return { ok: false, error: "The task was created but couldn't be linked to the request. Link it from the request page." };
  }
  return done(data);
}

export async function updateTask(id: string, form: FormData): Promise<ActionResult> {
  const supabase = await client();
  const parsed = taskFields(form);
  if ("error" in parsed) return { ok: false, error: parsed.error! };
  const { data, error } = await supabase.from("tasks").update(parsed.fields).eq("id", id).select("id");
  if (error) return dateError(error) ?? fail(error);
  const blocked = noRows(data);
  if (blocked) return blocked;

  // Required skills: replace the set.
  const wanted = ids(form.getAll("skills"));
  const { data: current } = await supabase.from("task_skills").select("skill_id").eq("task_id", id);
  const have = new Set((current ?? []).map((s) => s.skill_id));
  const remove = [...have].filter((s) => !wanted.includes(s));
  const add = wanted.filter((s) => !have.has(s));
  if (remove.length) {
    const r = await supabase.from("task_skills").delete().eq("task_id", id).in("skill_id", remove);
    if (r.error) return fail(r.error);
  }
  if (add.length) {
    const r = await supabase.from("task_skills").insert(add.map((skill_id) => ({ task_id: id, skill_id })));
    if (r.error) return fail(r.error);
  }
  return done();
}

export async function deleteTask(id: string): Promise<ActionResult> {
  const supabase = await client();
  const { data: files } = await supabase.from("task_attachments").select("storage_path").eq("task_id", id).not("storage_path", "is", null);
  const { data, error } = await supabase.from("tasks").delete().eq("id", id).select("id");
  if (error) return fail(error);
  const blocked = noRows(data);
  if (blocked) return { ok: false, error: "Only the committee head can delete tasks. Cancel it instead." };
  if (files?.length) await supabase.storage.from("task-files").remove(files.map((f) => f.storage_path!));
  return done();
}

// ───────────── Assignment ─────────────

export async function assignMembers(taskId: string, membershipIds: string[]): Promise<ActionResult> {
  const supabase = await client();
  const list = ids(membershipIds);
  if (!list.length) return { ok: false, error: "Pick at least one person." };
  const { data: task } = await supabase.from("tasks").select("edition_id, committee_id").eq("id", taskId).maybeSingle();
  if (!task) return { ok: false, error: "Task not found." };
  const { data: existing } = await supabase.from("task_assignments").select("membership_id").eq("task_id", taskId);
  const fresh = list.filter((m) => !existing?.some((e) => e.membership_id === m));
  if (!fresh.length) return { ok: false, error: "They're already assigned." };
  const { error } = await supabase
    .from("task_assignments")
    .insert(fresh.map((membership_id) => ({ task_id: taskId, membership_id, edition_id: task.edition_id, committee_id: task.committee_id })));
  return error ? fail(error, "Couldn't assign. Team leaders can assign only their own teammates.") : done();
}

export async function unassignMember(taskId: string, membershipId: string): Promise<ActionResult> {
  const supabase = await client();
  const { data, error } = await supabase.from("task_assignments").delete().eq("task_id", taskId).eq("membership_id", membershipId).select("task_id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

export async function setPrimary(taskId: string, membershipId: string): Promise<ActionResult> {
  const supabase = await client();
  const { error } = await supabase.rpc("set_task_primary", { p_task: taskId, p_membership: membershipId });
  return error ? fail(error) : done();
}

// ───────────── Workflow ─────────────

export async function setTaskStatus(taskId: string, status: TaskStatus, reason?: string): Promise<ActionResult> {
  if (!STATUSES.some((s) => s.value === status)) return { ok: false, error: "Unknown status." };
  const supabase = await client();
  const { error } = await supabase.rpc("set_task_status", { p_task: taskId, p_status: status, p_reason: reason?.trim().slice(0, 300) || undefined });
  return error ? fail(error) : done();
}

export async function submitWork(taskId: string, note: string, links: string[], attachmentIds: string[]): Promise<ActionResult> {
  const clean = links.map((l) => l.trim()).filter(Boolean);
  const bad = clean.find((l) => !isUrl(l));
  if (bad) return { ok: false, error: `"${bad.slice(0, 60)}" isn't a valid http(s) link.` };
  const supabase = await client();
  const { error } = await supabase.rpc("submit_task_work", {
    p_task: taskId,
    p_note: note.slice(0, 2000),
    p_links: clean,
    p_attachments: ids(attachmentIds),
  });
  return error ? fail(error) : done();
}

export async function reviewSubmission(submissionId: string, decision: "approved" | "revision_required", feedback: string): Promise<ActionResult> {
  const supabase = await client();
  const { error } = await supabase.rpc("review_task_submission", {
    p_submission: submissionId,
    p_decision: decision,
    p_feedback: feedback.slice(0, 2000) || undefined,
  });
  return error ? fail(error) : done();
}

// ───────────── Comments ─────────────

export async function addComment(taskId: string, body: string, parentId: string | null, mentions: string[]): Promise<ActionResult> {
  const text = body.trim();
  if (!text) return { ok: false, error: "Write something first." };
  const supabase = await client();
  const { error } = await supabase
    .from("task_comments")
    .insert({ task_id: taskId, body: text.slice(0, 4000), parent_id: parentId, mentions: ids(mentions).slice(0, 20) });
  return error ? fail(error, "Couldn't post the comment. Only people on the task and its managers can comment.") : done();
}

export async function deleteComment(id: string): Promise<ActionResult> {
  const supabase = await client();
  const { data, error } = await supabase.from("task_comments").delete().eq("id", id).select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

// ───────────── Links & files ─────────────

export async function addTaskLink(taskId: string, url: string, title: string): Promise<ActionResult> {
  if (!isUrl(url.trim())) return { ok: false, error: "Enter a full link starting with https://" };
  const supabase = await client();
  const { error } = await supabase.from("task_attachments").insert({ task_id: taskId, kind: "link", url: url.trim(), title: title.trim().slice(0, 160) || null });
  return error ? fail(error) : done();
}

/** Registers a file the browser already uploaded to task-files/<task id>/… (storage RLS checked the upload). */
export async function addTaskFile(taskId: string, path: string, name: string, mime: string, size: number): Promise<ActionResult<string>> {
  if (!path.startsWith(`${taskId}/`)) return { ok: false, error: "Invalid upload." };
  const supabase = await client();
  const { data, error } = await supabase
    .from("task_attachments")
    .insert({ task_id: taskId, kind: "file", storage_path: path, title: name.slice(0, 160), mime_type: mime, size_bytes: size })
    .select("id")
    .single();
  if (error) {
    await supabase.storage.from("task-files").remove([path]);
    return fail(error);
  }
  return done(data.id);
}

export async function deleteAttachment(id: string): Promise<ActionResult> {
  const supabase = await client();
  const { data, error } = await supabase.from("task_attachments").delete().eq("id", id).select("storage_path");
  if (error) return fail(error);
  const blocked = noRows(data);
  if (blocked) return blocked;
  if (data[0]!.storage_path) await supabase.storage.from("task-files").remove([data[0]!.storage_path]);
  return done();
}

// ───────────── Dependencies ─────────────

export async function addDependency(taskId: string, dependsOn: string): Promise<ActionResult> {
  const supabase = await client();
  const { error } = await supabase.from("task_dependencies").insert({ task_id: taskId, depends_on_id: dependsOn });
  return error ? fail(error) : done();
}

export async function removeDependency(taskId: string, dependsOn: string): Promise<ActionResult> {
  const supabase = await client();
  const { data, error } = await supabase.from("task_dependencies").delete().eq("task_id", taskId).eq("depends_on_id", dependsOn).select("task_id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

// ───────────── Notifications ─────────────

export async function markNotificationsRead(id?: string): Promise<ActionResult> {
  const { profile } = await getSession();
  const supabase = await createClient();
  let q = supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("profile_id", profile.id).is("read_at", null);
  if (id) q = q.eq("id", id);
  const { error } = await q;
  return error ? fail(error) : done();
}

// ───────────── Categories & workload bands (heads) ─────────────

export async function saveTaskCategory(form: FormData): Promise<ActionResult> {
  const supabase = await client();
  const id = ids([form.get("id") ?? ""])[0];
  const name = text(form.get("name"), 60);
  if (!name) return { ok: false, error: "Name is required." };
  const sort_order = Math.max(0, Math.min(999, Number(form.get("sort_order")) || 0));
  if (id) {
    const { data, error } = await supabase.from("task_categories").update({ name, sort_order }).eq("id", id).select("id");
    if (error) return fail(error);
    return noRows(data) ?? done();
  }
  const committee_id = ids([form.get("committee_id") ?? ""])[0];
  if (!committee_id) return { ok: false, error: "Pick a committee." };
  const { error } = await supabase.from("task_categories").insert({ committee_id, name, sort_order });
  return error ? fail(error) : done();
}

export async function setTaskCategoryActive(id: string, active: boolean): Promise<ActionResult> {
  const supabase = await client();
  const { data, error } = await supabase.from("task_categories").update({ is_active: active }).eq("id", id).select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

export async function saveWorkloadSettings(form: FormData): Promise<ActionResult> {
  const supabase = await client();
  const committee_id = ids([form.get("committee_id") ?? ""])[0];
  const [normal_from, high_from, overloaded_from] = ["normal_from", "high_from", "overloaded_from"].map((k) => Number(form.get(k)));
  if (!committee_id || ![normal_from, high_from, overloaded_from].every(Number.isInteger) || !(0 < normal_from! && normal_from! < high_from! && high_from! < overloaded_from! && overloaded_from! <= 50))
    return { ok: false, error: "Each band must start higher than the one before (between 1 and 50)." };
  const { data, error } = await supabase
    .from("task_settings")
    .update({ normal_from: normal_from!, high_from: high_from!, overloaded_from: overloaded_from! })
    .eq("committee_id", committee_id)
    .select("committee_id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}
