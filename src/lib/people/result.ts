import type { PostgrestError } from "@supabase/supabase-js";

export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

/** Turns a Postgres/PostgREST error into a sentence a member can act on. */
export function fail(error: Pick<PostgrestError, "code" | "message"> | null | undefined, fallback = "Something went wrong."): ActionResult<never> {
  switch (error?.code) {
    case "42501":
      // Our workflow functions raise 42501 with a sentence meant for people; Postgres's own messages aren't.
      return { ok: false, error: /row-level security|permission denied/i.test(error.message) ? "You don't have permission to do that." : error.message };
    case "23505":
      return { ok: false, error: "That already exists." };
    case "23503":
      return { ok: false, error: "That item is linked to something else or no longer exists." };
    case "23514":
      return { ok: false, error: "Some values aren't valid. Check the form and try again." };
    case "P0001":
      return { ok: false, error: error.message };
  }
  return { ok: false, error: fallback };
}

/** An update that RLS filtered out returns no error and no rows: treat that as a permission failure. */
export function noRows<T>(data: T[] | null): ActionResult<never> | null {
  return data && data.length > 0 ? null : { ok: false, error: "You don't have permission to do that, or it no longer exists." };
}
