// Pure helpers for the fest-day Now & Next board. Times are UTC instants; the page shows them in IST.

export const WINDOWS = [2, 4, 8] as const;
export const parseWindow = (v: string | undefined) => ((WINDOWS as readonly number[]).includes(Number(v)) ? Number(v) : 2);

type Span = { starts_at: string; ends_at: string };

/** "now": running at `now` · "next": starts within the next `hours` · null: neither (finished or later). */
export function phase(s: Span, now: number, hours: number): "now" | "next" | null {
  const a = Date.parse(s.starts_at);
  const b = Date.parse(s.ends_at);
  if (a <= now && now < b) return "now";
  if (a > now && a <= now + hours * 3_600_000) return "next";
  return null;
}

/** A running span that finishes inside the window (people coming off duty, events wrapping up). */
export const endsWithin = (s: Span, now: number, hours: number) => Date.parse(s.ends_at) <= now + hours * 3_600_000;

/** Sessions of an event, or the event's own span when it has none. */
export function slotsOf<E extends { id: string; venue: string | null; starts_at: string | null; ends_at: string | null; sessions: { id: string; title: string | null; starts_at: string; ends_at: string; venue: string | null }[] }>(e: E) {
  if (e.sessions.length) return e.sessions.map((s) => ({ ...s, venue: s.venue ?? e.venue }));
  return e.starts_at && e.ends_at ? [{ id: e.id, title: null, starts_at: e.starts_at, ends_at: e.ends_at, venue: e.venue }] : [];
}

/** The board's data is older than this → show it as stale, never as live. */
export const STALE_AFTER_MS = 3 * 60_000;
export const isStale = (renderedAt: number, now: number) => now - renderedAt > STALE_AFTER_MS;
