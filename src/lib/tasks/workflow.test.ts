import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { allowedMoves, canMove, TRANSITIONS } from "./workflow.ts";

const member = { assignee: true, manager: false, reviewer: false };
const lead = { assignee: false, manager: true, reviewer: true };
const leadOnTask = { assignee: true, manager: true, reviewer: false };

test("UI transition table matches the database function", () => {
  const dir = "supabase/migrations";
  const sql = readdirSync(dir).filter((f) => f.endsWith(".sql")).map((f) => readFileSync(`${dir}/${f}`, "utf8")).join("\n");
  const fn = sql.slice(sql.indexOf("function public.task_transition_allowed"));
  const body = fn.slice(0, fn.indexOf("$$;"));
  const rows = [...body.matchAll(/\('(\w+)'(?:::public\.task_status)?,\s*'(\w+)'(?:::public\.task_status)?,\s*'(\w+)'\)/g)].map((m) => [m[1], m[2], m[3]]);
  assert.deepEqual(rows, TRANSITIONS);
});

test("members follow the workflow and can't approve or complete", () => {
  assert.ok(canMove("assigned", "accepted", member));
  assert.ok(!canMove("assigned", "in_progress", member), "must accept first");
  assert.ok(canMove("in_progress", "blocked", member));
  assert.ok(!canMove("submitted", "under_review", member));
  assert.ok(!canMove("approved", "completed", member));
  assert.ok(!canMove("in_progress", "cancelled", member));
  assert.ok(!canMove("in_progress", "approved", lead), "approval only through a review");
});

test("a lead who is also an assignee can't review their own work", () => {
  assert.ok(!canMove("submitted", "under_review", leadOnTask));
  assert.ok(canMove("submitted", "under_review", lead));
});

test("cancel from any open state; reopen from cancelled", () => {
  assert.deepEqual(allowedMoves("cancelled", lead), ["backlog"]);
  assert.ok(canMove("approved", "cancelled", lead));
  assert.ok(!canMove("completed", "cancelled", lead));
});
