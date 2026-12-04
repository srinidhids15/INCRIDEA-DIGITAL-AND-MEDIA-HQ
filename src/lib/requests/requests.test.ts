import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { requestMoves, REQUEST_STATUSES } from "./requests.ts";

// Parse the CASE in set_request_status() so the UI's buttons can't drift from what SQL allows.
const sql = readFileSync(new URL("../../../supabase/migrations/20261211000000_operations.sql", import.meta.url), "utf8");
const body = sql.slice(sql.indexOf("v_ok := case p_status"), sql.indexOf("else false end;"));
const rules = [...body.matchAll(/when '(\w+)' then (v_owner|v_handler) and r\.status (?:= '(\w+)'|in \(([^)]*)\))/g)].map((m) => ({
  to: m[1]!, side: m[2] === "v_owner" ? "owner" : "handler", from: m[3] ? [m[3]] : m[4]!.split(",").map((s) => s.trim().replace(/'/g, "")),
}));

test("SQL rules were found", () => assert.equal(rules.length, 8));

test("requestMoves mirrors set_request_status", () => {
  for (const { value: from } of REQUEST_STATUSES)
    for (const side of ["owner", "handler"] as const) {
      const expected = rules.filter((r) => r.side === side && r.from.includes(from)).map((r) => r.to).sort();
      const got = requestMoves(from, { owner: side === "owner", handler: side === "handler" }).sort();
      assert.deepEqual(got, expected, `${side} from ${from}`);
    }
});
