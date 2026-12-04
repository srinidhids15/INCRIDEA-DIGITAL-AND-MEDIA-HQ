"use server";

// Every mutation runs as the signed-in user: RLS and set_request_status() decide what's allowed.
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth";
import { fail, noRows, type ActionResult } from "@/lib/people/result";
import { PRIORITIES } from "@/lib/tasks/workflow";
import { fromIstInput } from "@/lib/tasks/dates";
import { parseLinks } from "@/lib/projects/projects";
import { REQUEST_STATUSES } from "./requests";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const str = (v: FormDataEntryValue | null) => String(v ?? "").trim();
const optId = (v: FormDataEntryValue | null) => (UUID.test(str(v)) ? str(v) : null);
const BAD = { ok: false as const, error: "Unknown item." };
const done = <T,>(data?: T): ActionResult<T> => {
  revalidatePath("/", "layout");
  return { ok: true, data };
};

function fields(form: FormData) {
  const title = str(form.get("title"));
  if (title.length < 3 || title.length > 160) return "Give the request a title (3–160 characters).";
  const needed = Number(str(form.get("members_needed")) || 1);
  if (!Number.isInteger(needed) || needed < 1 || needed > 20) return "Members required must be 1–20.";
  const dueRaw = str(form.get("due_at"));
  const due_at = dueRaw ? fromIstInput(dueRaw) : null;
  if (dueRaw && !due_at) return "That deadline isn't a valid date.";
  return {
    title,
    description: str(form.get("description")).slice(0, 5000) || null,
    instructions: str(form.get("instructions")).slice(0, 2000) || null,
    event_id: optId(form.get("event_id")),
    project_id: optId(form.get("project_id")),
    skill_id: optId(form.get("skill_id")),
    members_needed: needed,
    due_at,
    priority: PRIORITIES.find((p) => p.value === str(form.get("priority")))?.value ?? "normal",
    reference_links: parseLinks(str(form.get("reference_links"))),
  };
}

export async function createRequest(form: FormData): Promise<ActionResult<string>> {
  const { edition } = await getSession();
  if (!edition) return { ok: false, error: "There is no active edition." };
  const from = optId(form.get("from_committee_id")), to = optId(form.get("to_committee_id"));
  if (!from || !to) return { ok: false, error: "Pick both committees." };
  if (from === to) return { ok: false, error: "A request goes to another committee." };
  const f = fields(form);
  if (typeof f === "string") return { ok: false, error: f };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("support_requests")
    .insert({ ...f, edition_id: edition.id, from_committee_id: from, to_committee_id: to })
    .select("id")
    .single();
  if (error) return fail(error, "Couldn't save the request.");
  if (str(form.get("submit")) === "1") {
    const s = await supabase.rpc("set_request_status", { p_request: data.id, p_status: "submitted" });
    if (s.error) return fail(s.error);
  }
  return done(data.id);
}

export async function updateRequest(id: string, form: FormData): Promise<ActionResult> {
  if (!UUID.test(id)) return BAD;
  const f = fields(form);
  if (typeof f === "string") return { ok: false, error: f };
  const supabase = await createClient();
  const { data, error } = await supabase.from("support_requests").update(f).eq("id", id).select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

export async function setRequestStatus(id: string, status: string, note: string, proposedDue: string): Promise<ActionResult> {
  if (!UUID.test(id) || !REQUEST_STATUSES.some((s) => s.value === status)) return BAD;
  const due = proposedDue ? fromIstInput(proposedDue) : null;
  if (proposedDue && !due) return { ok: false, error: "That deadline isn't a valid date." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_request_status", {
    p_request: id, p_status: status, p_note: note.trim().slice(0, 1000) || undefined, p_proposed_due: due ?? undefined,
  });
  return error ? fail(error) : done();
}

export async function deleteRequest(id: string): Promise<ActionResult> {
  if (!UUID.test(id)) return BAD;
  const supabase = await createClient();
  const { data, error } = await supabase.from("support_requests").delete().eq("id", id).select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

export async function staffRequest(id: string, membershipId: string, add: boolean): Promise<ActionResult> {
  if (!UUID.test(id) || !UUID.test(membershipId)) return BAD;
  const supabase = await createClient();
  const q = add
    ? supabase.from("support_request_members").insert({ request_id: id, membership_id: membershipId } as never).select("request_id") // edition/committee are filled by trigger
    : supabase.from("support_request_members").delete().eq("request_id", id).eq("membership_id", membershipId).select("request_id");
  const { data, error } = await q;
  if (error) return fail(error);
  return noRows(data) ?? done();
}

/** Links an existing task of the receiving committee; needs the normal right to manage that task too. */
export async function linkRequestTask(id: string, taskId: string, link: boolean): Promise<ActionResult> {
  if (!UUID.test(id) || !UUID.test(taskId)) return BAD;
  const supabase = await createClient();
  const q = link
    ? supabase.from("support_request_tasks").insert({ request_id: id, task_id: taskId } as never).select("request_id") // edition/committee are filled by trigger
    : supabase.from("support_request_tasks").delete().eq("request_id", id).eq("task_id", taskId).select("request_id");
  const { data, error } = await q;
  if (error) return fail(error);
  return noRows(data) ?? done();
}

export async function commentOnRequest(id: string, body: string): Promise<ActionResult> {
  const text = body.trim();
  if (!UUID.test(id)) return BAD;
  if (!text || text.length > 2000) return { ok: false, error: "Write a comment (up to 2000 characters)." };
  const supabase = await createClient();
  const { error } = await supabase.from("support_request_comments").insert({ request_id: id, body: text });
  return error ? fail(error) : done();
}
