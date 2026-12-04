import { test } from "node:test";
import assert from "node:assert/strict";
import { dueBucket, formatDue, fromIstInput, istDay, toIstInput } from "./dates.ts";

// 4 Dec 2026, 10:00 pm IST = 16:30 UTC. Late evening is where UTC-vs-IST day bugs show up.
const now = new Date("2026-12-04T16:30:00Z");
const open = (due_at: string | null) => dueBucket({ due_at, status: "in_progress" }, now);

test("India calendar day, not UTC", () => {
  assert.equal(istDay("2026-12-04T19:00:00Z"), "2026-12-05"); // 12:30 am IST on the 5th
  assert.equal(istDay("2026-12-04T18:00:00Z"), "2026-12-04"); // 11:30 pm IST on the 4th
});

test("deadline buckets in IST", () => {
  assert.equal(open("2026-12-04T18:00:00Z"), "today"); // 11:30 pm tonight
  assert.equal(open("2026-12-04T19:00:00Z"), "tomorrow"); // 12:30 am tomorrow
  assert.equal(open("2026-12-08T10:00:00Z"), "week");
  assert.equal(open("2026-12-20T10:00:00Z"), "later");
  assert.equal(open("2026-12-04T16:00:00Z"), "overdue");
  assert.equal(open(null), "none");
});

test("a passed deadline never counts as done; finished work is on time or late", () => {
  assert.equal(dueBucket({ due_at: "2026-12-01T10:00:00Z", status: "assigned" }, now), "overdue");
  assert.equal(dueBucket({ due_at: "2026-12-01T10:00:00Z", status: "completed", completed_at: "2026-12-01T09:00:00Z" }, now), "on_time");
  assert.equal(dueBucket({ due_at: "2026-12-01T10:00:00Z", status: "completed", completed_at: "2026-12-02T09:00:00Z" }, now), "late");
  assert.equal(dueBucket({ due_at: "2026-12-01T10:00:00Z", status: "approved", approved_at: "2026-11-30T09:00:00Z" }, now), "on_time");
});

test("datetime-local round trip is India time", () => {
  assert.equal(fromIstInput("2026-12-05T18:30"), "2026-12-05T13:00:00.000Z");
  assert.equal(toIstInput("2026-12-05T13:00:00.000Z"), "2026-12-05T18:30");
  assert.equal(fromIstInput("garbage"), null);
  assert.match(formatDue("2026-12-04T18:00:00Z", now), /^Today, 11:30\spm$/i);
});
