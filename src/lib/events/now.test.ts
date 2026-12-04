import { test } from "node:test";
import assert from "node:assert/strict";
import { endsWithin, isStale, parseWindow, phase, slotsOf } from "./now.ts";

const now = Date.parse("2026-12-12T10:00:00Z");
const span = (from: string, to: string) => ({ starts_at: `2026-12-12T${from}:00Z`, ends_at: `2026-12-12T${to}:00Z` });

test("phase: running, starting within the window, outside it", () => {
  assert.equal(phase(span("09:00", "11:00"), now, 2), "now");
  assert.equal(phase(span("10:00", "11:00"), now, 2), "now"); // starts exactly now
  assert.equal(phase(span("08:00", "10:00"), now, 2), null); // ended exactly now
  assert.equal(phase(span("11:30", "12:00"), now, 2), "next");
  assert.equal(phase(span("12:00", "13:00"), now, 2), "next"); // window edge is inclusive
  assert.equal(phase(span("12:30", "13:00"), now, 2), null);
  assert.equal(phase(span("12:30", "13:00"), now, 4), "next");
});

test("endsWithin and window parsing", () => {
  assert.equal(endsWithin(span("09:00", "11:30"), now, 2), true);
  assert.equal(endsWithin(span("09:00", "13:30"), now, 2), false);
  assert.equal(parseWindow("4"), 4);
  assert.equal(parseWindow("3"), 2);
  assert.equal(parseWindow(undefined), 2);
});

test("slotsOf falls back to the event span and venue", () => {
  const e = { id: "e", venue: "Main Stage", starts_at: "2026-12-12T09:00:00Z", ends_at: "2026-12-12T11:00:00Z", sessions: [] };
  assert.deepEqual(slotsOf(e).map((s) => s.venue), ["Main Stage"]);
  const withSessions = { ...e, sessions: [{ id: "s", title: "Finals", starts_at: e.starts_at, ends_at: e.ends_at, venue: null }] };
  assert.equal(slotsOf(withSessions)[0]!.venue, "Main Stage");
  assert.equal(slotsOf({ ...e, starts_at: null }).length, 0);
});

test("stale after three minutes", () => {
  assert.equal(isStale(now, now + 60_000), false);
  assert.equal(isStale(now, now + 4 * 60_000), true);
});
