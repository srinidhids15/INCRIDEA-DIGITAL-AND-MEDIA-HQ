// All times are stored as UTC timestamptz and shown in India time. IST has no daylight saving,
// so a fixed +05:30 offset is exact.
export const TZ = "Asia/Kolkata";
const OFFSET = "+05:30";
const DAY = 86_400_000;

/** Calendar day in India for an instant: "2026-12-04". */
export const istDay = (d: Date | string) => new Date(d).toLocaleDateString("en-CA", { timeZone: TZ });

/** Days between two India calendar days (b - a). */
const dayDiff = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

/** <input type="datetime-local"> value (India time) ⇄ ISO instant. */
export function fromIstInput(v: string | null | undefined) {
  if (!v || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return null;
  return new Date(`${v}:00${OFFSET}`).toISOString();
}
export function toIstInput(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() + 5.5 * 3_600_000);
  return d.toISOString().slice(0, 16);
}

export type DueBucket = "overdue" | "today" | "tomorrow" | "week" | "later" | "none" | "on_time" | "late";

export const BUCKET_LABEL: Record<DueBucket, string> = {
  overdue: "Overdue",
  today: "Due today",
  tomorrow: "Due tomorrow",
  week: "Due this week",
  later: "Later",
  none: "No deadline",
  on_time: "Completed on time",
  late: "Completed late",
};

/**
 * Where a task stands against its deadline. Finished work (approved/completed) is judged by when it
 * was approved/completed; a passed deadline only ever makes open work "overdue", never complete.
 */
export function dueBucket(
  t: { due_at: string | null; status: string; completed_at?: string | null; approved_at?: string | null },
  now = new Date(),
): DueBucket {
  if (!t.due_at) return "none";
  if (t.status === "completed" || t.status === "approved") {
    const doneAt = t.completed_at ?? t.approved_at;
    return doneAt && Date.parse(doneAt) > Date.parse(t.due_at) ? "late" : "on_time";
  }
  if (t.status === "cancelled") return "none";
  if (Date.parse(t.due_at) < now.getTime()) return "overdue";
  const days = dayDiff(istDay(now), istDay(t.due_at));
  return days === 0 ? "today" : days === 1 ? "tomorrow" : days < 7 ? "week" : "later";
}

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone: TZ, ...opts });
const dateFmt = fmt({ day: "numeric", month: "short" });
const dateYearFmt = fmt({ day: "numeric", month: "short", year: "numeric" });
const timeFmt = fmt({ hour: "numeric", minute: "2-digit" });

/** "Today, 6:30 pm" · "Tomorrow, 9:00 am" · "12 Dec, 5:00 pm" (always India time). */
export function formatDue(iso: string | null, now = new Date()) {
  if (!iso) return "—";
  const days = dayDiff(istDay(now), istDay(iso));
  const day = days === 0 ? "Today" : days === 1 ? "Tomorrow" : days === -1 ? "Yesterday" : dateFmt.format(new Date(iso));
  return `${day}, ${timeFmt.format(new Date(iso))}`;
}
export const formatDate = (iso: string | null) => (iso ? dateYearFmt.format(new Date(iso)) : "—");
export const formatDateTime = (iso: string) => `${dateYearFmt.format(new Date(iso))}, ${timeFmt.format(new Date(iso))}`;
