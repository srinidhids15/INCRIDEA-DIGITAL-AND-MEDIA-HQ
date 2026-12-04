import { test } from "node:test";
import assert from "node:assert/strict";
import { blockLabel, blocksDuring, canSeeAvailability, dayState, upcoming } from "./availability.ts";

// IST = UTC+5:30. 2026-12-10 in India runs 2026-12-09T18:30Z → 2026-12-10T18:30Z.
const b = (starts_at: string, ends_at: string) => ({ starts_at, ends_at });
const exams = b("2026-12-09T18:30:00Z", "2026-12-12T18:30:00Z"); // 10–12 Dec, whole days
const lab = b("2026-12-14T03:30:00Z", "2026-12-14T06:30:00Z"); // 14 Dec, 9 am – 12 pm

test("blocksDuring is half-open", () => {
  assert.equal(blocksDuring([lab], { from: "2026-12-14T06:30:00Z", to: "2026-12-14T08:00:00Z" }).length, 0);
  assert.equal(blocksDuring([lab], { from: "2026-12-14T06:00:00Z", to: "2026-12-14T08:00:00Z" }).length, 1);
});

test("dayState: whole day, part of a day, free (India days)", () => {
  assert.equal(dayState([exams], "2026-12-10"), "away");
  assert.equal(dayState([exams], "2026-12-12"), "away");
  assert.equal(dayState([exams], "2026-12-13"), "free");
  assert.equal(dayState([exams], "2026-12-09"), "free");
  assert.equal(dayState([lab], "2026-12-14"), "partly");
});

test("upcoming drops finished blocks and sorts", () => {
  assert.deepEqual(upcoming([lab, exams], new Date("2026-12-11T00:00:00Z")), [exams, lab]);
  assert.deepEqual(upcoming([lab, exams], new Date("2026-12-13T00:00:00Z")), [lab]);
});

test("canSeeAvailability mirrors the SQL rule", () => {
  const m = (committee_id: string, role: string, team_ids: string[] = [], status = "active") => ({ committee_id, role, status, team_ids });
  const pooja = { id: "pooja", isSuper: false, memberships: [m("media", "member", ["photo"])] };
  const lakshmi = { id: "lakshmi", memberships: [m("media", "member", ["photo"])] };
  const sid = { id: "sid", memberships: [m("media", "member", ["video"])] };
  const manish = { id: "manish", memberships: [m("digital", "member", ["gfx"])] };
  assert.ok(canSeeAvailability(pooja, lakshmi), "teammate");
  assert.ok(!canSeeAvailability(pooja, sid), "same committee, other team");
  assert.ok(canSeeAvailability({ ...pooja, id: "pooja" }, { id: "pooja", memberships: [] }), "self");
  const kavya = { id: "kavya", isSuper: false, memberships: [m("media", "team_leader", ["photo"])] };
  assert.ok(canSeeAvailability(kavya, sid) && !canSeeAvailability(kavya, manish), "team leader: own committee");
  const karthik = { id: "karthik", isSuper: false, memberships: [m("smc", "coordinator")] };
  assert.ok(canSeeAvailability(karthik, manish), "coordinator: everyone");
  assert.ok(!canSeeAvailability({ ...karthik, memberships: [m("smc", "coordinator", [], "inactive")] }, manish), "inactive roles don't count");
  assert.ok(canSeeAvailability({ id: "admin", isSuper: true, memberships: [] }, manish), "super admin");
});

test("blockLabel: whole days read as days, partial as times", () => {
  assert.equal(blockLabel(exams), "Thu, 10 Dec – Sat, 12 Dec");
  assert.equal(blockLabel(b("2026-12-09T18:30:00Z", "2026-12-10T18:30:00Z")), "Thu, 10 Dec");
  assert.equal(blockLabel(lab), "Mon, 14 Dec · 9:00 am – 12:00 pm");
});
