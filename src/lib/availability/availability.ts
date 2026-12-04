// Pure helpers for availability (ARCHITECTURE §11). Default is available: only blocks are recorded.
// The database enforces the rules (RLS, the clash trigger); these only drive what the UI shows.
import { addDays, dayLabel, formatRange, istDay } from "../events/schedule.ts";

export const REASONS = [
  { value: "exam", label: "Exams" },
  { value: "class", label: "Class" },
  { value: "travel", label: "Travelling" },
  { value: "other", label: "Busy" },
] as const;
export const DUTY_STATUSES = [
  { value: "on_duty", label: "On duty" },
  { value: "break", label: "Break" },
  { value: "off_duty", label: "Off duty" },
] as const;
export const reasonLabel = (r: string) => REASONS.find((x) => x.value === r)?.label ?? "Busy";
export const dutyStatusLabel = (s: string) => DUTY_STATUSES.find((x) => x.value === s)?.label ?? s;

export type Block = { id: string; profile_id: string; starts_at: string; ends_at: string; reason: string; note: string | null };
export type Window = { from: string; to: string };

/** Blocks that overlap [from, to) (half-open). */
export const blocksDuring = <T extends Pick<Block, "starts_at" | "ends_at">>(blocks: T[], w: Window) =>
  blocks.filter((b) => Date.parse(b.starts_at) < Date.parse(w.to) && Date.parse(w.from) < Date.parse(b.ends_at));

/** The India calendar day as [start, end) instants. */
export const dayWindow = (day: string): Window => ({
  from: new Date(`${day}T00:00:00+05:30`).toISOString(),
  to: new Date(Date.parse(`${day}T00:00:00+05:30`) + 86_400_000).toISOString(),
});

/** Grid cell for one person on one day: away all day, away part of it, or free. */
export function dayState(blocks: Pick<Block, "starts_at" | "ends_at">[], day: string): "away" | "partly" | "free" {
  const w = dayWindow(day);
  const hit = blocksDuring(blocks, w);
  if (!hit.length) return "free";
  return hit.some((b) => Date.parse(b.starts_at) <= Date.parse(w.from) && Date.parse(b.ends_at) >= Date.parse(w.to)) ? "away" : "partly";
}

/** Blocks that haven't ended yet, soonest first. */
export const upcoming = <T extends Pick<Block, "starts_at" | "ends_at">>(blocks: T[], now = new Date()) =>
  blocks.filter((b) => Date.parse(b.ends_at) > now.getTime()).sort((a, b) => a.starts_at.localeCompare(b.starts_at));

type M = { committee_id: string; role: string; status: string; team_ids: string[] };
/**
 * UI hint mirroring SQL can_view_availability(): yourself, Super Admin, any coordinator/head, team leaders
 * for their committee, everyone for people sharing a team. Used so "no blocks" is never shown as
 * "available" for someone whose blocks RLS hides from you.
 */
export function canSeeAvailability(viewer: { id: string; isSuper: boolean; memberships: M[] }, person: { id: string; memberships: M[] }) {
  if (viewer.isSuper || viewer.id === person.id) return true;
  const mine = viewer.memberships.filter((m) => m.status === "active");
  if (mine.some((m) => m.role === "coordinator" || m.role === "head")) return true;
  if (mine.some((m) => m.role === "team_leader" && person.memberships.some((p) => p.committee_id === m.committee_id))) return true;
  const myTeams = new Set(mine.flatMap((m) => m.team_ids));
  return person.memberships.some((p) => p.team_ids.some((t) => myTeams.has(t)));
}

const atMidnight = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour12: false }) === "00:00:00";
/** "Tue, 15 Dec – Wed, 16 Dec" for whole days (ends at midnight = through the previous day), else a time range. */
export function blockLabel(b: Pick<Block, "starts_at" | "ends_at">) {
  if (!atMidnight(b.starts_at) || !atMidnight(b.ends_at)) return formatRange(b.starts_at, b.ends_at);
  const first = istDay(b.starts_at), last = addDays(istDay(b.ends_at), -1);
  return first === last ? dayLabel(first) : `${dayLabel(first)} – ${dayLabel(last)}`;
}
