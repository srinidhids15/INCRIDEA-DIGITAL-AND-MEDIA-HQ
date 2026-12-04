import { test } from "node:test";
import assert from "node:assert/strict";
import { filterDirectory, type Person } from "./directory.ts";

const SMC = "smc", MEDIA = "media";
const m = (committee_id: string, status = "active", team_ids: string[] = []) => ({ committee_id, role: "member", status, joined_on: "2026-08-01", team_ids });
const people: Person[] = [
  { id: "a", email: "a@x", full_name: "Asha", year_of_study: 2, memberships: [m(MEDIA, "active", ["t1"])], skills: [{ skill_id: "pr", proficiency: 4 }] },
  { id: "b", email: "b@x", full_name: "Bala", year_of_study: 3, memberships: [m(SMC)], skills: [{ skill_id: "pr", proficiency: 3 }] },
  { id: "c", email: "c@x", full_name: "Chet", year_of_study: 2, memberships: [m(MEDIA)], skills: [{ skill_id: "pr", proficiency: 2 }] },
  { id: "d", email: "d@x", full_name: "Dia", year_of_study: 1, memberships: [m(MEDIA, "inactive")], skills: [{ skill_id: "pr", proficiency: 4 }] },
  { id: "e", email: "e@x", full_name: "Esha", year_of_study: 1, memberships: [m(SMC)], skills: [{ skill_id: "pr", proficiency: null }] },
];
const catalogue = [{ id: "pr", name: "Adobe Premiere Pro", aliases: ["premiere", "premiere pro"], committee_ids: [MEDIA] }];
const ids = (r: { rows: Person[] }) => r.rows.map((p) => p.id);

test("smart search: level floor, active only, committee-relevant first", () => {
  assert.deepEqual(ids(filterDirectory(people, { q: "Advanced Premiere Pro Editor" }, catalogue)), ["a", "b"]);
});

test("wants-to-learn (no proficiency) never matches a skill search", () => {
  assert.ok(!ids(filterDirectory(people, { skills: "pr" }, catalogue)).includes("e"));
});

test("filters: committee, team, year, status", () => {
  assert.deepEqual(ids(filterDirectory(people, { committee: SMC }, catalogue)), ["b", "e"]);
  assert.deepEqual(ids(filterDirectory(people, { team: "t1" }, catalogue)), ["a"]);
  assert.deepEqual(ids(filterDirectory(people, { year: "2" }, catalogue)), ["a", "c"]);
  assert.deepEqual(ids(filterDirectory(people, { status: "inactive" }, catalogue)), ["d"]);
});

test("name search and pagination bounds", () => {
  assert.deepEqual(ids(filterDirectory(people, { q: "esha" }, catalogue)), ["e"]);
  const r = filterDirectory(people, { page: "99" }, catalogue);
  assert.equal(r.page, 1);
  assert.equal(r.total, 4);
});
