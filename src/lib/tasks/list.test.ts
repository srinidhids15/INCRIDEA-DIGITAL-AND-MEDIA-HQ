import { test } from "node:test";
import assert from "node:assert/strict";
import { filterTasks } from "./list.ts";

const now = new Date("2026-12-04T06:30:00Z"); // noon IST
const base = { committee_id: "smc", team_id: null, priority: "normal" as const, completed_at: null, approved_at: null, updated_at: "2026-12-01" };
const tasks = [
  { ...base, id: "a", title: "Overdue reel", status: "in_progress" as const, due_at: "2026-12-03T10:00:00Z", assignees: [{ membership_id: "me" }] },
  { ...base, id: "b", title: "Poster", status: "submitted" as const, due_at: "2026-12-04T12:00:00Z", priority: "urgent" as const, assignees: [{ membership_id: "x" }] },
  { ...base, id: "c", title: "Old idea", status: "cancelled" as const, due_at: null, assignees: [] },
  { ...base, id: "d", title: "Later", status: "assigned" as const, due_at: "2026-12-30T10:00:00Z", committee_id: "media", assignees: [{ membership_id: "me" }] },
];
const ctx = { mine: new Set(["me"]), reviewable: () => true, names: () => "", now };

test("cancelled tasks are hidden unless asked for", () => {
  assert.deepEqual(filterTasks(tasks, {}, ctx).all.map((t) => t.id), ["a", "b", "d"]);
  assert.equal(filterTasks(tasks, { status: "all" }, ctx).total, 4);
});

test("scopes, due buckets and sorting", () => {
  assert.deepEqual(filterTasks(tasks, { scope: "mine" }, ctx).all.map((t) => t.id), ["a", "d"]);
  assert.deepEqual(filterTasks(tasks, { scope: "review" }, ctx).all.map((t) => t.id), ["b"]);
  assert.deepEqual(filterTasks(tasks, { due: "overdue" }, ctx).all.map((t) => t.id), ["a"]);
  assert.deepEqual(filterTasks(tasks, { due: "today" }, ctx).all.map((t) => t.id), ["b"]);
  assert.deepEqual(filterTasks(tasks, { sort: "priority" }, ctx).all.map((t) => t.id)[0], "b");
});

test("pagination clamps the page", () => {
  const r = filterTasks(tasks, { page: "9" }, { ...ctx, pageSize: 2 });
  assert.equal(r.page, 2);
  assert.deepEqual(r.rows.map((t) => t.id), ["d"]);
});
