import { test } from "node:test";
import assert from "node:assert/strict";
import { clashingDuties, coverage, equipmentWarnings, eventTiming, formatRange, istDay, overlaps } from "./schedule.ts";
import { deliverableState } from "./constants.ts";

test("overlap is half-open: back-to-back duties don't clash", () => {
  assert.equal(overlaps({ from: "2026-12-07T04:00:00Z", to: "2026-12-07T06:00:00Z" }, { from: "2026-12-07T06:00:00Z", to: "2026-12-07T07:00:00Z" }), false);
  assert.equal(overlaps({ from: "2026-12-07T04:00:00Z", to: "2026-12-07T06:00:00Z" }, { from: "2026-12-07T05:59:00Z", to: "2026-12-07T07:00:00Z" }), true);
});

test("event timing follows explicit status first, then the clock", () => {
  const now = new Date("2026-12-07T05:00:00Z");
  const e = (status: string, s: string | null, en: string | null) => eventTiming({ status, starts_at: s, ends_at: en }, now);
  assert.equal(e("scheduled", "2026-12-07T04:00:00Z", "2026-12-07T06:00:00Z"), "ongoing");
  assert.equal(e("scheduled", "2026-12-08T04:00:00Z", "2026-12-08T06:00:00Z"), "upcoming");
  assert.equal(e("scheduled", "2026-12-06T04:00:00Z", "2026-12-06T06:00:00Z"), "past");
  assert.equal(e("completed", "2026-12-08T04:00:00Z", "2026-12-08T06:00:00Z"), "past");
  assert.equal(e("cancelled", "2026-12-07T04:00:00Z", "2026-12-07T06:00:00Z"), "cancelled");
  assert.equal(e("draft", null, null), "unscheduled");
});

test("times are India time with no date shift around midnight UTC", () => {
  assert.equal(istDay("2026-12-07T20:00:00Z"), "2026-12-08"); // 1:30 am IST next day
  assert.match(formatRange("2026-12-07T04:00:00Z", "2026-12-07T06:00:00Z"), /7 Dec · 9:30 am – 11:30 am/);
  assert.match(formatRange("2026-12-07T08:30:00Z", "2026-12-08T13:30:00Z"), /7 Dec, 2:00 pm – 8 Dec, 7:00 pm/);
});

test("coverage counts required, assigned, confirmed and gaps; cancelled duties don't count", () => {
  const reqs = [
    { id: "r1", committee_id: "media", required_count: 2, mandatory: true },
    { id: "r2", committee_id: "media", required_count: 1, mandatory: false },
    { id: "r3", committee_id: "smc", required_count: 1, mandatory: true },
  ];
  const duties = [
    { id: "d1", committee_id: "media", requirement_id: "r1", status: "confirmed", membership_id: "a" },
    { id: "d2", committee_id: "media", requirement_id: "r1", status: "cancelled", membership_id: "b" },
    { id: "d3", committee_id: "media", requirement_id: "r2", status: "assigned", membership_id: "a" },
    { id: "d4", committee_id: "media", requirement_id: "r2", status: "assigned", membership_id: "c" }, // extra: capped
    { id: "d5", committee_id: "media", requirement_id: null, status: "assigned", membership_id: "d" },
  ];
  const c = coverage(reqs, duties);
  assert.deepEqual(c.byRequirement.get("r1"), { required: 2, assigned: 1, confirmed: 1, unfilled: 1, mandatoryGaps: 1 });
  assert.deepEqual(c.byRequirement.get("r2"), { required: 1, assigned: 1, confirmed: 0, unfilled: 0, mandatoryGaps: 0 });
  assert.deepEqual(c.byCommittee.get("smc"), { required: 1, assigned: 0, confirmed: 0, unfilled: 1, mandatoryGaps: 1 });
  assert.deepEqual(c.total, { required: 4, assigned: 2, confirmed: 1, unfilled: 2, mandatoryGaps: 2 });
  assert.equal(c.people, 3); // a, c, d (b's duty is cancelled)
});

test("clashing duties are flagged per person, using the reporting time", () => {
  const d = (id: string, person: string, rep: string | null, s: string, e: string, status = "assigned") => ({ id, person, status, reporting_at: rep, starts_at: s, ends_at: e });
  const out = clashingDuties([
    d("a", "p1", "2026-12-07T03:30:00Z", "2026-12-07T04:00:00Z", "2026-12-07T06:00:00Z"),
    d("b", "p1", null, "2026-12-07T05:30:00Z", "2026-12-07T07:00:00Z"),
    d("c", "p2", null, "2026-12-07T05:30:00Z", "2026-12-07T07:00:00Z"),
    d("e", "p2", "2026-12-07T06:45:00Z", "2026-12-07T07:00:00Z", "2026-12-07T08:00:00Z", "cancelled"),
    d("f", "p3", "2026-12-07T02:00:00Z", "2026-12-07T03:00:00Z", "2026-12-07T04:00:00Z"),
    d("g", "p3", "2026-12-07T03:45:00Z", "2026-12-07T04:00:00Z", "2026-12-07T05:00:00Z"), // reporting overlaps f
  ]);
  assert.deepEqual([...out].sort(), ["a", "b", "f", "g"]);
});

test("equipment warnings: unconfirmed, owner's listing and double booking", () => {
  const line = (id: string, over: Partial<Parameters<typeof equipmentWarnings>[0]> = {}) => ({
    id, status: "confirmed", source: "member", member_equipment_id: "cam", reserved_from: "2026-12-07T03:00:00Z", return_by: "2026-12-07T08:00:00Z", ...over,
  });
  assert.deepEqual(equipmentWarnings(line("1"), { availability: "available" }, []), []);
  assert.deepEqual(equipmentWarnings(line("1", { status: "requested" }), { availability: "available" }, []), ["Not confirmed yet."]);
  assert.deepEqual(equipmentWarnings(line("1"), { availability: "unavailable" }, []), ["Owner lists it as not available."]);
  assert.deepEqual(equipmentWarnings(line("1"), null, []), ["The member no longer lists this item."]);
  assert.deepEqual(equipmentWarnings(line("1"), { availability: "available" }, [line("2", { reserved_from: "2026-12-07T07:00:00Z", return_by: "2026-12-07T09:00:00Z" })]),
    ["Already reserved for another event at the same time."]);
  assert.deepEqual(equipmentWarnings(line("1"), { availability: "available" }, [line("2", { status: "returned" })]), []);
  assert.deepEqual(equipmentWarnings(line("1", { source: "college", member_equipment_id: null }), undefined, []), []);
});

test("deliverable state comes from its task", () => {
  assert.equal(deliverableState(null).label, "No task yet");
  assert.equal(deliverableState(null, "https://x").tone, "done");
  assert.equal(deliverableState({ status: "under_review" }).label, "Submitted for review");
  assert.equal(deliverableState({ status: "completed" }).tone, "done");
  assert.equal(deliverableState({ status: "revision_required" }).tone, "warn");
  assert.equal(deliverableState({ status: "in_progress" }).tone, "active");
});

test("calendar-day helpers stay on India days", async () => {
  const { addDays, weekStart, inDays, validDay } = await import("./schedule.ts");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(weekStart("2026-12-06"), "2026-11-30"); // Sunday → Monday before
  assert.equal(weekStart("2026-12-07"), "2026-12-07");
  // 11:00 pm IST on the 7th is still the 7th even though it's 17:30 UTC
  assert.ok(inDays("2026-12-07T17:30:00Z", "2026-12-07T18:00:00Z", "2026-12-07", "2026-12-07"));
  assert.ok(!inDays("2026-12-07T18:30:00Z", "2026-12-07T19:00:00Z", "2026-12-07", "2026-12-07"));
  assert.equal(validDay("nope", "2026-01-01"), "2026-01-01");
});
