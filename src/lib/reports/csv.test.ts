import { test } from "node:test";
import assert from "node:assert/strict";
import { istStamp, toCsv } from "./csv.ts";

test("quotes, escapes and neutralises formulas", () => {
  assert.equal(toCsv(["a", "b"], [["x,y", 'say "hi"'], ["=SUM(A1)", -3]]), 'a,b\n"x,y","say ""hi"""\n\'=SUM(A1),-3\n');
});
test("excel flavour adds BOM and CRLF", () => {
  const out = toCsv(["a"], [["é"]], true);
  assert.ok(out.startsWith("﻿a\r\n"));
  assert.ok(out.endsWith("é\r\n"));
});
test("IST stamps", () => {
  assert.equal(istStamp("2026-12-12T09:00:00Z"), "2026-12-12 14:30");
  assert.equal(istStamp(null), "");
});
