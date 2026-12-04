import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSkillQuery, type SearchableSkill } from "./search.ts";

const catalogue: SearchableSkill[] = [
  { id: "pr", name: "Adobe Premiere Pro", aliases: ["premiere", "premiere pro", "pr"] },
  { id: "ve", name: "Video editing", aliases: ["video editor"] },
  { id: "ep", name: "Event photography", aliases: ["photographer"] },
  { id: "lr", name: "Adobe Lightroom", aliases: ["lightroom", "lr"] },
  { id: "cg", name: "Colour grading", aliases: ["color grading", "grading"] },
];
const ids = (q: string) => parseSkillQuery(q, catalogue).skills.map((s) => s.id).sort();

test("level + software + role word", () => {
  const r = parseSkillQuery("Advanced Premiere Pro Editor", catalogue);
  assert.deepEqual(r.skills.map((s) => s.id), ["pr"]);
  assert.equal(r.minLevel, 3);
  assert.equal(r.rest, "");
});

test("aliases and multiple skills", () => {
  assert.deepEqual(ids("expert photographer with lightroom"), ["ep", "lr"]);
  assert.equal(parseSkillQuery("expert photographer", catalogue).minLevel, 4);
  assert.deepEqual(ids("color grading"), ["cg"]);
});

test("short aliases only match whole words", () => {
  assert.deepEqual(ids("pr"), ["pr"]);
  assert.deepEqual(ids("priya"), []);
});

test("plain names fall through to text search", () => {
  const r = parseSkillQuery("Kavya Acharya", catalogue);
  assert.equal(r.skills.length, 0);
  assert.equal(r.minLevel, null);
  assert.equal(r.rest, "kavya acharya");
});

test("role words are kept when no skill matched", () => {
  assert.equal(parseSkillQuery("editor", catalogue).rest, "editor");
});
