"use server";

// Every mutation runs as the signed-in user: RLS, the conflict trigger and the workflow functions decide
// what's allowed. These actions validate input and turn database errors into readable messages.
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth";
import { fail, noRows, type ActionResult } from "@/lib/people/result";
import { fromIstInput } from "@/lib/tasks/dates";
import { CONTENT_PHASES, CONTENT_STATUSES, EQUIPMENT_SOURCES, EQUIPMENT_STATUSES, EVENT_STATUSES, REQUEST_KINDS, type EventStatus } from "./constants";
import { EQUIPMENT_CATEGORIES } from "@/lib/people/constants";

const done = <T,>(data?: T): ActionResult<T> => {
  revalidatePath("/", "layout");
  return { ok: true, data };
};
const text = (v: FormDataEntryValue | null | undefined, max: number) => {
  const s = String(v ?? "").trim();
  return s ? s.slice(0, max) : null;
};
const isUrl = (s: string) => /^https?:\/\/\S+$/i.test(s) && s.length <= 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const id = (v: FormDataEntryValue | null | undefined) => (UUID.test(String(v ?? "")) ? String(v) : null);
const ids = (vs: FormDataEntryValue[]) => [...new Set(vs.map(String).filter((v) => UUID.test(v)))];
const oneOf = <T extends readonly { value: string }[]>(list: T, v: FormDataEntryValue | null | undefined) =>
  list.find((x) => x.value === String(v ?? ""))?.value as T[number]["value"] | undefined;

async function client() {
  await getSession(); // signed in, or redirect
  return createClient();
}

/** IST date + "HH:MM" start/end → ISO instants. An end at or before the start means the next morning. */
function window(date: string | null, from: string | null, to: string | null) {
  const start = date && from ? fromIstInput(`${date}T${from}`) : null;
  let end = date && to ? fromIstInput(`${date}T${to}`) : null;
  if (!start || !end) return null;
  if (Date.parse(end) <= Date.parse(start)) end = new Date(Date.parse(end) + 86_400_000).toISOString();
  return { start, end };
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

const codeError = (e: { code?: string; message?: string } | null) =>
  e?.code === "23505" && e.message?.includes("code") ? { ok: false as const, error: "Another event already uses that code." } : null;

// ───────────── Events ─────────────

function eventFields(form: FormData) {
  const name = text(form.get("name"), 160);
  if (!name || name.length < 3) return { error: "Give the event a name (at least 3 characters)." } as const;
  const code = text(form.get("code"), 20)?.toUpperCase().replace(/\s+/g, "-");
  if (!code || !/^[A-Z0-9][A-Z0-9-]{1,19}$/.test(code)) return { error: "The code is 2–20 letters, digits or dashes (e.g. ROBOWARS)." } as const;
  const status = oneOf(EVENT_STATUSES, form.get("status")) ?? "planning";
  const links = parseLinks(text(form.get("links"), 20000));
  if ("error" in links) return { error: links.error } as const;
  return {
    fields: {
      name,
      code,
      status: status as EventStatus,
      category_id: id(form.get("category_id")),
      description: text(form.get("description"), 5000),
      venue: text(form.get("venue"), 160),
      venue_details: text(form.get("venue_details"), 1000),
      coordinator_name: text(form.get("coordinator_name"), 120),
      coordinator_profile_id: id(form.get("coordinator_profile_id")),
      requirements: text(form.get("requirements"), 3000),
      instructions: text(form.get("instructions"), 3000),
      reference_links: links.links,
      confirmation_required: form.get("confirmation_required") === "on",
    },
  } as const;
}

type SessionInput = { id?: string; title?: string; date?: string; from?: string; to?: string; venue?: string };
function parseSessions(raw: FormDataEntryValue | null) {
  let list: SessionInput[];
  try {
    list = JSON.parse(String(raw ?? "[]"));
  } catch {
    return { error: "Couldn't read the dates." } as const;
  }
  if (!Array.isArray(list) || list.length === 0) return { error: "Add at least one date and time." } as const;
  if (list.length > 14) return { error: "Up to 14 sessions per event." } as const;
  const sessions = [];
  for (const s of list) {
    const w = window(s.date ?? null, s.from ?? null, s.to ?? null);
    if (!w) return { error: "Every session needs a date, a start and an end time." } as const;
    sessions.push({ id: s.id && UUID.test(s.id) ? s.id : undefined, title: text(s.title, 120), starts_at: w.start, ends_at: w.end, venue: text(s.venue, 160) });
  }
  return { sessions } as const;
}

export async function createEvent(form: FormData): Promise<ActionResult<string>> {
  const supabase = await client();
  const parsed = eventFields(form);
  if ("error" in parsed) return { ok: false, error: parsed.error! };
  const s = parseSessions(form.get("sessions"));
  if ("error" in s) return { ok: false, error: s.error! };
  const committees = ids(form.getAll("committees"));
  const f = parsed.fields;
  const { data, error } = await supabase.rpc("create_event", {
    p_code: f.code,
    p_name: f.name,
    p_committees: committees,
    p_sessions: s.sessions.map(({ title, starts_at, ends_at, venue }) => ({ title, starts_at, ends_at, venue })),
    p_category: f.category_id ?? undefined,
    p_description: f.description ?? undefined,
    p_venue: f.venue ?? undefined,
    p_venue_details: f.venue_details ?? undefined,
    p_coordinator_name: f.coordinator_name ?? undefined,
    p_coordinator_profile: f.coordinator_profile_id ?? undefined,
    p_requirements: f.requirements ?? undefined,
    p_instructions: f.instructions ?? undefined,
    p_links: f.reference_links,
    p_status: f.status,
    p_confirmation: f.confirmation_required,
  });
  if (error) return codeError(error) ?? fail(error, "Couldn't create the event.");
  return done(data);
}

/** Edit details and sessions. Committees are managed on the event page (each committee opts itself in/out). */
export async function updateEvent(eventId: string, form: FormData): Promise<ActionResult> {
  const supabase = await client();
  const parsed = eventFields(form);
  if ("error" in parsed) return { ok: false, error: parsed.error! };
  const s = parseSessions(form.get("sessions"));
  if ("error" in s) return { ok: false, error: s.error! };
  const fields = { ...parsed.fields, status: undefined }; // status changes go through setEventStatus
  const { data, error } = await supabase.from("events").update(fields).eq("id", eventId).select("id");
  if (error) return codeError(error) ?? fail(error);
  const blocked = noRows(data);
  if (blocked) return blocked;

  const { data: existing, error: e2 } = await supabase.from("event_sessions").select("id").eq("event_id", eventId);
  if (e2) return fail(e2);
  const keep = new Set(s.sessions.map((x) => x.id).filter(Boolean));
  const gone = existing.map((x) => x.id).filter((x) => !keep.has(x));
  // Upsert first so the event never has zero sessions mid-way; then drop removed ones.
  for (const x of s.sessions) {
    const row = { title: x.title, starts_at: x.starts_at, ends_at: x.ends_at, venue: x.venue };
    const res = x.id
      ? await supabase.from("event_sessions").update(row).eq("id", x.id).eq("event_id", eventId)
      : await supabase.from("event_sessions").insert({ ...row, event_id: eventId });
    if (res.error) return fail(res.error);
  }
  if (gone.length) {
    const { error: e3 } = await supabase.from("event_sessions").delete().in("id", gone);
    if (e3) return fail(e3);
  }
  return done();
}

export async function setEventStatus(eventId: string, status: string, reason?: string): Promise<ActionResult> {
  const value = oneOf(EVENT_STATUSES, status);
  if (!value) return { ok: false, error: "Pick a status." };
  const cancelled_reason = value === "cancelled" ? text(reason, 300) : null;
  if (value === "cancelled" && !cancelled_reason) return { ok: false, error: "Say why the event is cancelled (members see this)." };
  const supabase = await client();
  const { data, error } = await supabase.from("events").update({ status: value as EventStatus, cancelled_reason }).eq("id", eventId).select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

export async function deleteEvent(eventId: string): Promise<ActionResult> {
  const supabase = await client();
  const { data, error } = await supabase.from("events").delete().eq("id", eventId).select("id");
  if (error) return fail(error, "Remove its coverage plan first, or cancel the event instead.");
  return noRows(data) ?? done();
}

export async function setEventCover(eventId: string, path: string | null): Promise<ActionResult> {
  if (path && !path.startsWith(`${eventId}/`)) return { ok: false, error: "Invalid upload." };
  const supabase = await client();
  const { data: before } = await supabase.from("events").select("cover_path").eq("id", eventId).maybeSingle();
  const { data, error } = await supabase.from("events").update({ cover_path: path }).eq("id", eventId).select("id");
  if (error) return fail(error);
  const blocked = noRows(data);
  if (blocked) return blocked;
  if (before?.cover_path && before.cover_path !== path) await supabase.storage.from("event-covers").remove([before.cover_path]);
  return done();
}

export async function addEventCommittee(eventId: string, committeeId: string, editionId: string): Promise<ActionResult> {
  const supabase = await client();
  const { error } = await supabase.from("event_committees").insert({ event_id: eventId, committee_id: committeeId, edition_id: editionId });
  return error ? fail(error) : done();
}

export async function removeEventCommittee(eventId: string, committeeId: string): Promise<ActionResult> {
  const supabase = await client();
  const { data, error } = await supabase.from("event_committees").delete().eq("event_id", eventId).eq("committee_id", committeeId).select("event_id");
  if (error) return fail(error, "This committee already has coverage planned here. Remove its requirements, duties and deliverables first.");
  return noRows(data) ?? done();
}

export async function saveResponsibilities(eventId: string, committeeId: string, value: string): Promise<ActionResult> {
  const supabase = await client();
  const { data, error } = await supabase
    .from("event_committees")
    .update({ responsibilities: text(value, 2000) })
    .eq("event_id", eventId)
    .eq("committee_id", committeeId)
    .select("event_id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

// ───────────── Coverage requirements ─────────────

export async function saveRequirement(form: FormData): Promise<ActionResult> {
  const supabase = await client();
  const reqId = id(form.get("id"));
  const count = Number(form.get("required_count"));
  if (!Number.isInteger(count) || count < 1 || count > 50) return { ok: false, error: "How many people: 1 to 50." };
  const fields = {
    role_id: id(form.get("role_id")),
    session_id: id(form.get("session_id")),
    required_count: count,
    mandatory: form.get("mandatory") === "on",
    notes: text(form.get("notes"), 500),
  };
  const role_id = fields.role_id;
  if (!role_id) return { ok: false, error: "Pick a role." };
  if (reqId) {
    const { data, error } = await supabase.from("event_requirements").update({ ...fields, role_id }).eq("id", reqId).select("id");
    if (error) return fail(error);
    return noRows(data) ?? done();
  }
  const event = id(form.get("event_id"));
  const committee = id(form.get("committee_id"));
  const edition = id(form.get("edition_id"));
  if (!event || !committee || !edition) return { ok: false, error: "Missing event or committee." };
  const { error } = await supabase
    .from("event_requirements")
    .insert({ ...fields, role_id, event_id: event, committee_id: committee, edition_id: edition });
  if (error?.code === "23505") return { ok: false, error: "That role is already required for this session. Change its number instead." };
  return error ? fail(error) : done();
}

export async function deleteRequirement(reqId: string): Promise<ActionResult> {
  const supabase = await client();
  const { data, error } = await supabase.from("event_requirements").delete().eq("id", reqId).select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

// ───────────── Duties ─────────────

export type Conflict = { kind: "duty_overlap" | "venue_clash" | "task_due" | "unavailable"; title: string; starts_at: string; ends_at: string; location: string | null };

/** What clashes with a proposed duty (shown before saving). */
export async function checkConflicts(membershipId: string, from: string, to: string, location: string | null, excludeId?: string): Promise<ActionResult<Conflict[]>> {
  if (!UUID.test(membershipId)) return { ok: true, data: [] };
  const supabase = await client();
  const { data, error } = await supabase.rpc("duty_conflicts", {
    p_membership: membershipId,
    p_from: from,
    p_to: to,
    p_location: location ?? undefined,
    p_exclude: excludeId ?? undefined,
  });
  if (error) return fail(error);
  return { ok: true, data: data as Conflict[] };
}

function dutyFields(form: FormData) {
  const date = text(form.get("date"), 10);
  const w = window(date, text(form.get("from"), 5), text(form.get("to"), 5));
  if (!w) return { error: "Give the duty a date, a start and an end time." } as const;
  const reportRaw = text(form.get("report"), 5);
  let reporting_at = reportRaw && date ? fromIstInput(`${date}T${reportRaw}`) : null;
  // A reporting time later than the start on the same day means the night before isn't intended: keep it ≤ start.
  if (reporting_at && Date.parse(reporting_at) > Date.parse(w.start)) return { error: "Reporting time must be at or before the start." } as const;
  if (reporting_at === w.start) reporting_at = null;
  const membership_id = id(form.get("membership_id"));
  if (!membership_id) return { error: "Pick a member." } as const;
  const responsibility = text(form.get("responsibility"), 200);
  if (!responsibility) return { error: "Describe the responsibility." } as const;
  return {
    fields: {
      membership_id,
      team_id: id(form.get("team_id")),
      role_id: id(form.get("role_id")),
      session_id: id(form.get("session_id")),
      responsibility,
      reporting_at,
      starts_at: w.start,
      ends_at: w.end,
      location: text(form.get("location"), 160),
      instructions: text(form.get("instructions"), 2000),
      equipment_notes: text(form.get("equipment_notes"), 500),
      override_reason: text(form.get("override_reason"), 300),
    },
  } as const;
}

const dutyError = (e: { code?: string; message?: string } | null) =>
  e?.code === "23514" && e.message?.includes("reporting") ? { ok: false as const, error: "Reporting can be at most 6 hours before the start." } : null;

export async function saveDuty(form: FormData): Promise<ActionResult> {
  const supabase = await client();
  const parsed = dutyFields(form);
  if ("error" in parsed) return { ok: false, error: parsed.error! };
  const f = parsed.fields;
  if (f.override_reason && f.override_reason.length < 3) return { ok: false, error: "Give a short reason for the override." };
  const dutyId = id(form.get("id"));
  if (dutyId) {
    // Leave the requirement link to the database (it re-links by role).
    const { data, error } = await supabase.from("event_assignments").update({ ...f, requirement_id: null }).eq("id", dutyId).select("id");
    if (error) return dutyError(error) ?? fail(error);
    return noRows(data) ?? done();
  }
  const event = id(form.get("event_id"));
  const committee = id(form.get("committee_id"));
  const edition = id(form.get("edition_id"));
  if (!event || !committee || !edition) return { ok: false, error: "Missing event or committee." };
  const { error } = await supabase.from("event_assignments").insert({ ...f, event_id: event, committee_id: committee, edition_id: edition });
  return error ? (dutyError(error) ?? fail(error, "Couldn't save the duty.")) : done();
}

export async function cancelDuty(dutyId: string, reason: string): Promise<ActionResult> {
  const supabase = await client();
  const { data, error } = await supabase
    .from("event_assignments")
    .update({ status: "cancelled", cancelled_reason: text(reason, 300) })
    .eq("id", dutyId)
    .select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

export async function restoreDuty(dutyId: string): Promise<ActionResult> {
  const supabase = await client();
  const { data, error } = await supabase.from("event_assignments").update({ status: "assigned", cancelled_reason: null }).eq("id", dutyId).select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

export async function completeDuty(dutyId: string): Promise<ActionResult> {
  const supabase = await client();
  const { data, error } = await supabase.from("event_assignments").update({ status: "completed" }).eq("id", dutyId).select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

export async function confirmDuty(dutyId: string): Promise<ActionResult> {
  const supabase = await client();
  const { error } = await supabase.rpc("confirm_duty", { p_assignment: dutyId });
  return error ? fail(error) : done();
}

export async function requestDutyChange(dutyId: string, kind: string, message: string): Promise<ActionResult> {
  const k = oneOf(REQUEST_KINDS, kind);
  const m = text(message, 1000);
  if (!k) return { ok: false, error: "Pick what kind of change you need." };
  if (!m || m.length < 3) return { ok: false, error: "Tell your head what needs to change." };
  const supabase = await client();
  const { error } = await supabase.from("event_assignment_requests").insert({ assignment_id: dutyId, kind: k, message: m });
  if (error?.code === "23505") return { ok: false, error: "You already have an open request for this duty." };
  return error ? fail(error) : done();
}

export async function resolveDutyRequest(requestId: string, approve: boolean, note?: string): Promise<ActionResult> {
  const supabase = await client();
  const { error } = await supabase.rpc("resolve_duty_request", { p_request: requestId, p_approve: approve, p_note: text(note, 500) ?? undefined });
  return error ? fail(error) : done();
}

// ───────────── Content schedule ─────────────

export async function saveContentItem(form: FormData): Promise<ActionResult> {
  const supabase = await client();
  const title = text(form.get("title"), 160);
  if (!title || title.length < 2) return { ok: false, error: "Give the content item a title." };
  const phase = oneOf(CONTENT_PHASES, form.get("phase"));
  if (!phase) return { ok: false, error: "Pick a phase." };
  const status = oneOf(CONTENT_STATUSES, form.get("status")) ?? "planned";
  const ref = text(form.get("reference_url"), 1000);
  if (ref && !isUrl(ref)) return { ok: false, error: "The reference must be an http(s) link." };
  const plannedRaw = text(form.get("planned_at"), 20);
  const planned_at = fromIstInput(plannedRaw);
  if (plannedRaw && !planned_at) return { ok: false, error: "Enter a valid publishing time." };
  const fields = { title, phase, status, reference_url: ref, planned_at, membership_id: id(form.get("membership_id")), notes: text(form.get("notes"), 1000) };
  const itemId = id(form.get("id"));
  if (itemId) {
    const { data, error } = await supabase.from("event_content_items").update(fields).eq("id", itemId).select("id");
    if (error) return fail(error);
    return noRows(data) ?? done();
  }
  const event = id(form.get("event_id"));
  const committee = id(form.get("committee_id"));
  const edition = id(form.get("edition_id"));
  if (!event || !committee || !edition) return { ok: false, error: "Missing event or committee." };
  const { error } = await supabase.from("event_content_items").insert({ ...fields, event_id: event, committee_id: committee, edition_id: edition });
  return error ? fail(error) : done();
}

export async function deleteContentItem(itemId: string): Promise<ActionResult> {
  const supabase = await client();
  const { data, error } = await supabase.from("event_content_items").delete().eq("id", itemId).select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

// ───────────── Deliverables ─────────────

export async function saveDeliverable(form: FormData): Promise<ActionResult> {
  const supabase = await client();
  const name = text(form.get("name"), 160);
  if (!name || name.length < 2) return { ok: false, error: "Name the deliverable." };
  const dueRaw = text(form.get("due_at"), 20);
  const due_at = fromIstInput(dueRaw);
  if (dueRaw && !due_at) return { ok: false, error: "Enter a valid deadline." };
  const output = text(form.get("output_url"), 1000);
  if (output && !isUrl(output)) return { ok: false, error: "The delivered link must be an http(s) link." };
  const refs = String(form.get("reference_links") ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  if (refs.some((r) => !isUrl(r))) return { ok: false, error: "Reference links must be http(s) links, one per line." };
  if (refs.length > 10) return { ok: false, error: "Up to 10 reference links." };
  const fields = {
    name,
    type_id: id(form.get("type_id")),
    membership_id: id(form.get("membership_id")),
    due_at,
    format: text(form.get("format"), 80),
    dimensions: text(form.get("dimensions"), 80),
    brief: text(form.get("brief"), 2000),
    reference_links: refs,
    output_url: output,
  };
  const itemId = id(form.get("id"));
  if (itemId) {
    const { data, error } = await supabase.from("event_deliverables").update(fields).eq("id", itemId).select("id");
    if (error) return fail(error);
    return noRows(data) ?? done();
  }
  const event = id(form.get("event_id"));
  const committee = id(form.get("committee_id"));
  const edition = id(form.get("edition_id"));
  if (!event || !committee || !edition) return { ok: false, error: "Missing event or committee." };
  const { error } = await supabase.from("event_deliverables").insert({ ...fields, event_id: event, committee_id: committee, edition_id: edition });
  return error ? fail(error) : done();
}

export async function deleteDeliverable(itemId: string): Promise<ActionResult> {
  const supabase = await client();
  const { data, error } = await supabase.from("event_deliverables").delete().eq("id", itemId).select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

/**
 * Hand a deliverable or content item over to the task workflow: creates a task in the same committee,
 * tied to the event, assigned to the responsible member, and links it back. Reviews/approval then happen
 * on the task (the single source of truth).
 */
export async function createLinkedTask(kind: "deliverable" | "content", itemId: string): Promise<ActionResult<string>> {
  const supabase = await client();
  const table = kind === "deliverable" ? "event_deliverables" : "event_content_items";
  const { data: item, error } = await supabase
    .from(table)
    .select(kind === "deliverable" ? "event_id, committee_id, membership_id, task_id, name, due_at, brief, format, dimensions, reference_links" : "event_id, committee_id, membership_id, task_id, title, planned_at, notes, reference_url")
    .eq("id", itemId)
    .maybeSingle();
  if (error) return fail(error);
  if (!item) return { ok: false, error: "That item no longer exists." };
  const it = item as unknown as Record<string, string | string[] | null>;
  if (it.task_id) return { ok: false, error: "This already has a task." };
  const { data: ev } = await supabase.from("events").select("name").eq("id", it.event_id as string).single();
  const title = `${ev?.name ?? "Event"}: ${(it.name ?? it.title) as string}`.slice(0, 160);
  const deliverables = [it.format, it.dimensions].filter(Boolean).join(" · ") || null;
  const links = [...((it.reference_links as string[] | null) ?? []), ...(it.reference_url ? [it.reference_url as string] : [])].map((url) => ({ url, title: null }));
  const due = (it.due_at ?? it.planned_at) as string | null;
  const { data: taskId, error: e2 } = await supabase.rpc("create_task", {
    p_committee: it.committee_id as string,
    p_title: title.length >= 3 ? title : `${title} task`,
    p_description: ((it.brief ?? it.notes) as string | null) ?? undefined,
    p_deliverables: deliverables ?? undefined,
    p_due: due && Date.parse(due) > Date.now() ? due : undefined,
    p_links: links,
    p_assignees: it.membership_id ? [it.membership_id as string] : [],
  });
  if (e2) return fail(e2, "Couldn't create the task.");
  const { error: e3 } = await supabase.from("tasks").update({ event_id: it.event_id as string }).eq("id", taskId);
  if (e3) return fail(e3);
  const { error: e4 } = await supabase.from(table).update({ task_id: taskId }).eq("id", itemId);
  if (e4) return fail(e4);
  return done(taskId);
}

/** Link an existing task of the same committee (it joins the event too). */
export async function linkExistingTask(kind: "deliverable" | "content", itemId: string, taskId: string | null): Promise<ActionResult> {
  const supabase = await client();
  const table = kind === "deliverable" ? "event_deliverables" : "event_content_items";
  if (taskId) {
    const { data: item } = await supabase.from(table).select("event_id").eq("id", itemId).maybeSingle();
    if (!item) return { ok: false, error: "That item no longer exists." };
    const { data: t, error: e1 } = await supabase.from("tasks").update({ event_id: item.event_id }).eq("id", taskId).select("id");
    if (e1) return fail(e1);
    const blocked = noRows(t);
    if (blocked) return blocked;
  }
  const { data, error } = await supabase.from(table).update({ task_id: taskId }).eq("id", itemId).select("id");
  if (error) return fail(error, "That task belongs to a different committee.");
  return noRows(data) ?? done();
}

// ───────────── Equipment ─────────────

export async function saveEquipment(form: FormData): Promise<ActionResult> {
  const supabase = await client();
  const item = text(form.get("item"), 120);
  if (!item) return { ok: false, error: "Name the item." };
  const category = oneOf(EQUIPMENT_CATEGORIES, form.get("category"));
  if (!category) return { ok: false, error: "Pick a category." };
  const source = oneOf(EQUIPMENT_SOURCES, form.get("source")) ?? "member";
  const status = oneOf(EQUIPMENT_STATUSES, form.get("status")) ?? "requested";
  const quantity = Number(form.get("quantity") || 1);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) return { ok: false, error: "Quantity: 1 to 50." };
  const fromRaw = text(form.get("reserved_from"), 20);
  const toRaw = text(form.get("return_by"), 20);
  const reserved_from = fromIstInput(fromRaw);
  const return_by = fromIstInput(toRaw);
  if ((fromRaw && !reserved_from) || (toRaw && !return_by)) return { ok: false, error: "Enter valid reservation times." };
  if (reserved_from && return_by && Date.parse(return_by) <= Date.parse(reserved_from)) return { ok: false, error: "Return must be after the reservation starts." };
  const fields = {
    item,
    category,
    quantity,
    source,
    status,
    member_equipment_id: source === "member" ? id(form.get("member_equipment_id")) : null,
    provider: text(form.get("provider"), 120),
    responsible_membership_id: id(form.get("responsible_membership_id")),
    assignment_id: id(form.get("assignment_id")),
    reserved_from,
    return_by,
    notes: text(form.get("notes"), 500),
  };
  const lineId = id(form.get("id"));
  if (lineId) {
    const { data, error } = await supabase.from("event_equipment").update(fields).eq("id", lineId).select("id");
    if (error) return fail(error);
    return noRows(data) ?? done();
  }
  const event = id(form.get("event_id"));
  const committee = id(form.get("committee_id"));
  const edition = id(form.get("edition_id"));
  if (!event || !committee || !edition) return { ok: false, error: "Missing event or committee." };
  const { error } = await supabase.from("event_equipment").insert({ ...fields, event_id: event, committee_id: committee, edition_id: edition });
  return error ? fail(error) : done();
}

export async function deleteEquipment(lineId: string): Promise<ActionResult> {
  const supabase = await client();
  const { data, error } = await supabase.from("event_equipment").delete().eq("id", lineId).select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

// ───────────── Settings (categories, coverage roles, deliverable types) ─────────────

export async function saveEventCategory(form: FormData): Promise<ActionResult> {
  const supabase = await client();
  const name = text(form.get("name"), 60);
  if (!name) return { ok: false, error: "Name the category." };
  const row = { name, sort_order: Number(form.get("sort_order") || 0) || 0 };
  const catId = id(form.get("id"));
  const { data, error } = catId
    ? await supabase.from("event_categories").update(row).eq("id", catId).select("id")
    : await supabase.from("event_categories").insert(row).select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

export async function saveCoverageRole(form: FormData): Promise<ActionResult> {
  const supabase = await client();
  const name = text(form.get("name"), 80);
  const area = text(form.get("area"), 40);
  if (!name || !area) return { ok: false, error: "Give the role a name and an area." };
  const row = { name, area, skill_id: id(form.get("skill_id")), sort_order: Number(form.get("sort_order") || 0) || 0 };
  const roleId = id(form.get("id"));
  const committee = id(form.get("committee_id"));
  const { data, error } = roleId
    ? await supabase.from("coverage_roles").update(row).eq("id", roleId).select("id")
    : committee
      ? await supabase.from("coverage_roles").insert({ ...row, committee_id: committee }).select("id")
      : { data: null, error: null };
  if (error) return fail(error);
  return noRows(data) ?? done();
}

export async function saveDeliverableType(form: FormData): Promise<ActionResult> {
  const supabase = await client();
  const name = text(form.get("name"), 80);
  if (!name) return { ok: false, error: "Name the deliverable type." };
  const row = { name, sort_order: Number(form.get("sort_order") || 0) || 0 };
  const typeId = id(form.get("id"));
  const committee = id(form.get("committee_id"));
  const { data, error } = typeId
    ? await supabase.from("deliverable_types").update(row).eq("id", typeId).select("id")
    : committee
      ? await supabase.from("deliverable_types").insert({ ...row, committee_id: committee }).select("id")
      : { data: null, error: null };
  if (error) return fail(error);
  return noRows(data) ?? done();
}

export async function setConfigActive(table: "event_categories" | "coverage_roles" | "deliverable_types", rowId: string, active: boolean): Promise<ActionResult> {
  if (!["event_categories", "coverage_roles", "deliverable_types"].includes(table)) return { ok: false, error: "Unknown setting." };
  const supabase = await client();
  const { data, error } = await supabase.from(table).update({ is_active: active }).eq("id", rowId).select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}
