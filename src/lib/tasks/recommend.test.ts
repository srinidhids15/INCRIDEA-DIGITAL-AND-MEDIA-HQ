import { test } from "node:test";
import assert from "node:assert/strict";
import { recommend, type Candidate } from "./recommend.ts";
import { workloadLevel, DEFAULT_WORKLOAD } from "./workload.ts";

const PR = "premiere", CG = "grading";
const person = (id: string, skills: [string, number | null, boolean?, boolean?][], opts: { committee?: string; status?: string; teams?: string[] } = {}): Candidate => ({
  id, full_name: id, email: `${id}@example.com`,
  memberships: [{ id: `m-${id}`, committee_id: opts.committee ?? "media", status: opts.status ?? "active", team_ids: opts.teams ?? [] }],
  skills: skills.map(([skill_id, proficiency, verified, available = true]) => ({ skill_id, proficiency, verified_at: verified ? "x" : null, available })),
});

const people = [
  person("expert-busy", [[PR, 4, true], [CG, 4, true]]),
  person("advanced-free", [[PR, 3], [CG, 3]]),
  person("partial", [[PR, 2]]),
  person("no-skill", []),
  person("wants-only", [[PR, null]]),
  person("inactive", [[PR, 4], [CG, 4]], { status: "inactive" }),
  person("other-committee", [[PR, 4], [CG, 4]], { committee: "smc" }),
];
const run = (active: Record<string, number>) =>
  recommend({ people, committeeId: "media", skillIds: [PR, CG], activeCount: new Map(Object.entries(active)), settings: DEFAULT_WORKLOAD });

test("only active committee members with at least one matching skill", () => {
  assert.deepEqual(run({}).map((r) => r.personId).sort(), ["advanced-free", "expert-busy", "partial"]);
});

test("best fit first when workloads are equal; verification counts", () => {
  const r = run({});
  assert.equal(r[0]!.personId, "expert-busy");
  assert.deepEqual(r[0]!.matches.map((m) => m.verified), [true, true]);
  assert.deepEqual(r.find((x) => x.personId === "partial")!.missing, [CG]);
});

test("an overloaded expert drops below a free advanced member", () => {
  const r = run({ "expert-busy": 7 });
  assert.equal(r[0]!.personId, "advanced-free");
  assert.equal(r.find((x) => x.personId === "expert-busy")!.workload, "overloaded");
});

test("workload bands", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map((n) => workloadLevel(n)), ["available", "available", "normal", "normal", "high", "high", "overloaded"]);
  assert.equal(workloadLevel(3, { normal_from: 3, high_from: 5, overloaded_from: 8 }), "normal");
});

test("time off overlapping the window sinks a candidate and says why", () => {
  const away = [{ from: "2026-12-10T00:00:00Z", to: "2026-12-12T00:00:00Z", reason: "exam" }];
  const pool = [{ ...person("expert-away", [[PR, 4, true], [CG, 4, true]]), away }, person("advanced-free", [[PR, 3], [CG, 3]])];
  const rank = (window: { from: string; to: string } | null) =>
    recommend({ people: pool, committeeId: "media", skillIds: [PR, CG], activeCount: new Map(), settings: DEFAULT_WORKLOAD, window });
  const during = rank({ from: "2026-12-11T04:00:00Z", to: "2026-12-11T08:00:00Z" });
  assert.equal(during[0]!.personId, "advanced-free");
  assert.equal(during.find((r) => r.personId === "expert-away")!.away, "exam");
  const after = rank({ from: "2026-12-12T00:00:00Z", to: "2026-12-12T02:00:00Z" }); // half-open: block has ended
  assert.equal(after[0]!.personId, "expert-away");
  assert.equal(after[0]!.away, null);
  assert.equal(rank(null)[0]!.away, null);
});
