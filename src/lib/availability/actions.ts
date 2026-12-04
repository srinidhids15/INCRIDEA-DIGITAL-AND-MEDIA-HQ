"use server";

// Every mutation runs as the signed-in user: RLS and the signup trigger decide what's allowed.
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth";
import { fail, noRows, type ActionResult } from "@/lib/people/result";
import { fromIstInput } from "@/lib/tasks/dates";
import { DUTY_STATUSES, REASONS } from "./availability";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;
const str = (v: FormDataEntryValue | null) => String(v ?? "").trim();
const done = (): ActionResult => {
  revalidatePath("/", "layout");
  return { ok: true };
};

async function ctx() {
  const session = await getSession();
  if (!session.edition) return null;
  return { session, editionId: session.edition.id, supabase: await createClient() };
}

/** Add a block: from-day [time] → to-day [time], India time. Whole days when times are left blank. */
export async function addBlock(form: FormData): Promise<ActionResult> {
  const c = await ctx();
  if (!c) return { ok: false, error: "There is no active edition." };
  const profileId = str(form.get("profile_id")) || c.session.profile.id;
  const fromDay = str(form.get("from_day")), toDay = str(form.get("to_day")) || fromDay;
  const fromTime = str(form.get("from_time")), toTime = str(form.get("to_time"));
  if (!UUID.test(profileId) || !DAY.test(fromDay) || !DAY.test(toDay)) return { ok: false, error: "Pick the dates." };
  if ((fromTime && !TIME.test(fromTime)) || (toTime && !TIME.test(toTime))) return { ok: false, error: "Times look wrong." };
  const starts_at = fromIstInput(`${fromDay}T${fromTime || "00:00"}`);
  // No end time = the whole of the last day.
  const ends_at = toTime ? fromIstInput(`${toDay}T${toTime}`) : new Date(Date.parse(fromIstInput(`${toDay}T00:00`)!) + 86_400_000).toISOString();
  if (!starts_at || !ends_at || Date.parse(ends_at) <= Date.parse(starts_at)) return { ok: false, error: "The end must be after the start." };
  if (Date.parse(ends_at) - Date.parse(starts_at) > 62 * 86_400_000) return { ok: false, error: "Keep a block under two months; add another for longer." };
  const reason = REASONS.find((r) => r.value === str(form.get("reason")))?.value ?? "other";
  const note = str(form.get("note")).slice(0, 200) || null;
  const { error } = await c.supabase.from("unavailability").insert({ profile_id: profileId, edition_id: c.editionId, starts_at, ends_at, reason, note });
  return error ? fail(error) : done();
}

export async function deleteBlock(id: string): Promise<ActionResult> {
  if (!UUID.test(id)) return { ok: false, error: "Unknown block." };
  const c = await ctx();
  if (!c) return { ok: false, error: "There is no active edition." };
  const { data, error } = await c.supabase.from("unavailability").delete().eq("id", id).select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

/** One-tap live status on fest days (yourself). */
export async function setDutyStatus(status: string, venue: string): Promise<ActionResult> {
  if (!DUTY_STATUSES.some((s) => s.value === status)) return { ok: false, error: "Unknown status." };
  const c = await ctx();
  if (!c) return { ok: false, error: "There is no active edition." };
  const row = { status, venue: venue.trim().slice(0, 120) || null };
  // Update-then-insert: only status/venue are updatable, so a plain upsert would be refused.
  const { data, error } = await c.supabase.from("duty_status").update(row).eq("profile_id", c.session.profile.id).eq("edition_id", c.editionId).select("status");
  if (error) return fail(error);
  if (data.length) return done();
  const res = await c.supabase.from("duty_status").insert({ ...row, profile_id: c.session.profile.id, edition_id: c.editionId });
  return res.error ? fail(res.error) : done();
}

export async function publishShift(form: FormData): Promise<ActionResult> {
  const c = await ctx();
  if (!c) return { ok: false, error: "There is no active edition." };
  const committee_id = str(form.get("committee_id"));
  const label = str(form.get("label")).slice(0, 80);
  const day = str(form.get("day")), from = str(form.get("from")), to = str(form.get("to"));
  if (!UUID.test(committee_id)) return { ok: false, error: "Pick a committee." };
  if (!label) return { ok: false, error: "Name the shift, e.g. Day 1 · Morning." };
  if (!DAY.test(day) || !TIME.test(from) || !TIME.test(to)) return { ok: false, error: "Give the shift a day, a start and an end." };
  const starts_at = fromIstInput(`${day}T${from}`)!;
  let ends_at = fromIstInput(`${day}T${to}`)!;
  if (Date.parse(ends_at) <= Date.parse(starts_at)) ends_at = new Date(Date.parse(ends_at) + 86_400_000).toISOString(); // runs past midnight
  const capRaw = str(form.get("capacity"));
  const capacity = capRaw ? Number(capRaw) : null;
  if (capacity !== null && !(Number.isInteger(capacity) && capacity >= 1 && capacity <= 200)) return { ok: false, error: "Capacity is 1–200, or blank for no limit." };
  const { error } = await c.supabase.from("shifts").insert({ edition_id: c.editionId, committee_id, label, starts_at, ends_at, capacity });
  return error ? fail(error) : done();
}

export async function deleteShift(id: string): Promise<ActionResult> {
  if (!UUID.test(id)) return { ok: false, error: "Unknown shift." };
  const c = await ctx();
  if (!c) return { ok: false, error: "There is no active edition." };
  const { data, error } = await c.supabase.from("shifts").delete().eq("id", id).select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

/**
 * Set someone's place on a shift: "preferred", "confirmed" or null (remove). Members only ever touch their
 * own preference; confirming is for coordinators/heads (RLS + the capacity trigger decide).
 */
export async function setSignup(shiftId: string, membershipId: string, status: "preferred" | "confirmed" | null): Promise<ActionResult> {
  if (!UUID.test(shiftId) || !UUID.test(membershipId)) return { ok: false, error: "Unknown shift." };
  const c = await ctx();
  if (!c) return { ok: false, error: "There is no active edition." };
  const { data: shift } = await c.supabase.from("shifts").select("committee_id").eq("id", shiftId).maybeSingle();
  if (!shift) return { ok: false, error: "That shift no longer exists." };
  if (status === null) {
    const { data, error } = await c.supabase.from("shift_signups").delete().eq("shift_id", shiftId).eq("membership_id", membershipId).select("shift_id");
    if (error) return fail(error);
    return noRows(data) ?? done();
  }
  const { data: existing } = await c.supabase.from("shift_signups").select("status").eq("shift_id", shiftId).eq("membership_id", membershipId).maybeSingle();
  if (existing) {
    const { data, error } = await c.supabase.from("shift_signups").update({ status }).eq("shift_id", shiftId).eq("membership_id", membershipId).select("shift_id");
    if (error) return fail(error);
    return noRows(data) ?? done();
  }
  const { error } = await c.supabase
    .from("shift_signups")
    .insert({ shift_id: shiftId, membership_id: membershipId, edition_id: c.editionId, committee_id: shift.committee_id, status });
  return error ? fail(error) : done();
}
