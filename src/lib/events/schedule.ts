// Pure helpers for event timing, coverage counts, clash detection and equipment warnings.
// The database enforces the rules (conflict trigger, RLS); these only drive what the UI shows.

const TZ = "Asia/Kolkata";
const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone: TZ, ...o });
const dayFmt = fmt({ day: "numeric", month: "short" });
const weekdayFmt = fmt({ weekday: "short", day: "numeric", month: "short" });
const timeFmt = fmt({ hour: "numeric", minute: "2-digit" });
export const istDay = (d: Date | string) => new Date(d).toLocaleDateString("en-CA", { timeZone: TZ });

export const formatTime = (iso: string) => timeFmt.format(new Date(iso));
export const formatDay = (iso: string) => weekdayFmt.format(new Date(iso));

/** "Mon, 7 Dec · 9:30 am – 11:30 am", or across days "7 Dec, 2:00 pm – 8 Dec, 7:00 pm". */
export function formatRange(start: string | null, end: string | null) {
  if (!start) return "Date to be decided";
  if (!end) return `${formatDay(start)} · ${formatTime(start)}`;
  if (istDay(start) === istDay(end)) return `${formatDay(start)} · ${formatTime(start)} – ${formatTime(end)}`;
  return `${dayFmt.format(new Date(start))}, ${formatTime(start)} – ${dayFmt.format(new Date(end))}, ${formatTime(end)}`;
}

export type Timing = "upcoming" | "ongoing" | "past" | "cancelled" | "unscheduled";
/** Where an event stands for the list views. Status wins where it's explicit (cancelled, completed, ongoing). */
export function eventTiming(e: { status: string; starts_at: string | null; ends_at: string | null }, now = new Date()): Timing {
  if (e.status === "cancelled") return "cancelled";
  if (e.status === "completed") return "past";
  if (e.status === "ongoing") return "ongoing";
  if (!e.starts_at || !e.ends_at) return "unscheduled";
  const t = now.getTime();
  if (Date.parse(e.ends_at) <= t) return "past";
  if (Date.parse(e.starts_at) <= t) return "ongoing";
  return "upcoming";
}

/** Half-open windows [from, to) overlap. A duty's window starts at its reporting time. */
export const overlaps = (a: { from: string; to: string }, b: { from: string; to: string }) =>
  Date.parse(a.from) < Date.parse(b.to) && Date.parse(b.from) < Date.parse(a.to);
export const dutyWindow = (d: { reporting_at: string | null; starts_at: string; ends_at: string }) => ({
  from: d.reporting_at ?? d.starts_at,
  to: d.ends_at,
});

const ACTIVE = (s: string) => s !== "cancelled";

export type Requirement = { id: string; committee_id: string; required_count: number; mandatory: boolean };
export type DutyLite = { id: string; committee_id: string; requirement_id: string | null; status: string; membership_id: string };
export type Count = { required: number; assigned: number; confirmed: number; unfilled: number; mandatoryGaps: number };

/**
 * Coverage per requirement, per committee and overall. "Assigned" counts duties linked to a requirement
 * (capped at what's required so extra people don't hide another role's gap); "confirmed" counts those
 * the member confirmed (or completed).
 */
export function coverage(reqs: Requirement[], duties: DutyLite[]) {
  const byRequirement = new Map<string, Count>();
  const byCommittee = new Map<string, Count>();
  const total: Count = { required: 0, assigned: 0, confirmed: 0, unfilled: 0, mandatoryGaps: 0 };
  for (const r of reqs) {
    const linked = duties.filter((d) => d.requirement_id === r.id && ACTIVE(d.status));
    const assigned = Math.min(linked.length, r.required_count);
    const confirmed = Math.min(linked.filter((d) => d.status === "confirmed" || d.status === "completed").length, r.required_count);
    const unfilled = r.required_count - assigned;
    const c: Count = { required: r.required_count, assigned, confirmed, unfilled, mandatoryGaps: r.mandatory ? unfilled : 0 };
    byRequirement.set(r.id, c);
    const cm = byCommittee.get(r.committee_id) ?? { required: 0, assigned: 0, confirmed: 0, unfilled: 0, mandatoryGaps: 0 };
    for (const k of Object.keys(c) as (keyof Count)[]) {
      cm[k] += c[k];
      total[k] += c[k];
    }
    byCommittee.set(r.committee_id, cm);
  }
  const people = new Set(duties.filter((d) => ACTIVE(d.status)).map((d) => d.membership_id)).size;
  return { byRequirement, byCommittee, total, people };
}

/** Ids of duties that overlap another active duty of the same person (e.g. authorised overrides). */
export function clashingDuties<T extends { id: string; person: string; status: string; reporting_at: string | null; starts_at: string; ends_at: string }>(
  duties: T[],
) {
  const out = new Set<string>();
  const active = duties.filter((d) => d.status !== "cancelled" && d.status !== "completed");
  const byPerson = new Map<string, T[]>();
  for (const d of active) byPerson.set(d.person, [...(byPerson.get(d.person) ?? []), d]);
  for (const list of byPerson.values()) {
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++)
        if (overlaps(dutyWindow(list[i]), dutyWindow(list[j]))) {
          out.add(list[i].id);
          out.add(list[j].id);
        }
  }
  return out;
}

export type GearLine = {
  id: string;
  status: string;
  source: string;
  member_equipment_id: string | null;
  reserved_from: string | null;
  return_by: string | null;
};
/** Why an equipment line needs attention. A member's listing is never taken as "available" on its own. */
export function equipmentWarnings(line: GearLine, memberItem: { availability: string } | null | undefined, others: GearLine[]) {
  const w: string[] = [];
  if (line.status === "unavailable") w.push("Marked unavailable: find a replacement.");
  else if (line.status === "requested") w.push("Not confirmed yet.");
  if (line.source === "member" && line.member_equipment_id && memberItem && memberItem.availability !== "available")
    w.push(memberItem.availability === "unavailable" ? "Owner lists it as not available." : "Owner lists it as limited availability.");
  if (line.source === "member" && line.member_equipment_id && !memberItem) w.push("The member no longer lists this item.");
  if (line.member_equipment_id && line.reserved_from && line.return_by && line.status !== "returned") {
    const clash = others.some(
      (o) =>
        o.id !== line.id &&
        o.member_equipment_id === line.member_equipment_id &&
        o.status !== "returned" &&
        o.status !== "unavailable" &&
        o.reserved_from &&
        o.return_by &&
        overlaps({ from: line.reserved_from!, to: line.return_by! }, { from: o.reserved_from, to: o.return_by }),
    );
    if (clash) w.push("Already reserved for another event at the same time.");
  }
  return w;
}

// ── Calendar-day arithmetic on "YYYY-MM-DD" (India days; no time zone math needed) ──
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
export const validDay = (v: string | undefined, fallback: string) => (v && DAY_RE.test(v) && !Number.isNaN(Date.parse(v)) ? v : fallback);
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** Monday of the week containing the day. */
export const weekStart = (day: string) => addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
export const monthStart = (day: string) => `${day.slice(0, 7)}-01`;
/** The instant an India calendar day starts. */
export const dayStartIso = (day: string) => new Date(`${day}T00:00:00+05:30`).toISOString();
/** Does [from, to) touch any of the India days [first, last]? */
export const inDays = (from: string, to: string, first: string, last: string) =>
  overlaps({ from, to }, { from: dayStartIso(first), to: dayStartIso(addDays(last, 1)) });
const labelFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });
export const dayLabel = (day: string) => labelFmt.format(new Date(`${day}T00:00:00Z`));
