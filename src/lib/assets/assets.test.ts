import { test } from "node:test";
import assert from "node:assert/strict";
import { checkFile, parseTags, previewKind, safeName, searchFilter, statusMoves } from "./assets.ts";
import { findMentions, parseLinks, progress } from "../projects/projects.ts";

test("checkFile: type and size", () => {
  assert.equal(checkFile({ type: "image/png", size: 1000 }), null);
  assert.match(checkFile({ type: "image/svg+xml", size: 10 })!, /Drive/);
  assert.match(checkFile({ type: "video/mp4", size: 51 * 1024 * 1024 })!, /50 MB/);
});

test("parseTags normalises and dedupes", () => {
  assert.deepEqual(parseTags(" Raw, day  2, raw,, "), ["raw", "day 2"]);
  assert.equal(parseTags(Array.from({ length: 30 }, (_, i) => `t${i}`).join(",")).length, 20);
});

test("searchFilter strips PostgREST syntax", () => {
  assert.equal(searchFilter("  "), null);
  const f = searchFilter("poster,(a)*")!;
  assert.ok(!f.includes("(a)") && f.startsWith("name.ilike.*poster a*"));
  assert.ok(f.endsWith('tags.cs.{"poster a"}'));
});

test("previewKind and safeName", () => {
  assert.equal(previewKind({ file_kind: "link", mime_type: null }), "link");
  assert.equal(previewKind({ file_kind: "file", mime_type: "video/mp4" }), "video");
  assert.equal(previewKind({ file_kind: "file", mime_type: "application/pdf" }), "pdf");
  assert.equal(safeName("My poster (final).png"), "My-poster-final-.png");
});

test("statusMoves: task-linked assets only publish/archive", () => {
  assert.deepEqual(statusMoves({ status: "under_review", task_id: "t" }, true), ["archived"]);
  assert.deepEqual(statusMoves({ status: "approved", task_id: "t" }, true), ["published", "archived"]);
  assert.deepEqual(statusMoves({ status: "draft", task_id: null }, false), ["under_review", "archived"]);
  assert.deepEqual(statusMoves({ status: "draft", task_id: null }, true), ["under_review", "approved", "archived"]);
  assert.deepEqual(statusMoves({ status: "archived", task_id: null }, true), ["restore"]);
});

test("project progress ignores cancelled tasks", () => {
  assert.deepEqual(progress([{ status: "completed" }, { status: "approved" }, { status: "in_progress" }, { status: "cancelled" }]), { done: 2, total: 3, pct: 67 });
  assert.deepEqual(progress([]), { done: 0, total: 0, pct: 0 });
});

test("findMentions prefers full names", () => {
  const people = [{ id: "a", name: "Ananya Rao" }, { id: "n", name: "Ananya" }, { id: "k", name: "Kavya Acharya" }];
  assert.deepEqual(findMentions("hey @ananya rao and @Kavya Acharya", people).sort(), ["a", "k"]);
  assert.deepEqual(findMentions("no mentions", people), []);
});

test("parseLinks keeps http(s) only", () => {
  assert.deepEqual(parseLinks("https://a.example.com\njavascript:alert(1) http://b.example.com https://a.example.com"), ["https://a.example.com", "http://b.example.com"]);
});
