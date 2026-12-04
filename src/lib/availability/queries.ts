import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/people/queries";
import type { Block } from "./availability";

export type Shift = { id: string; committee_id: string; label: string; starts_at: string; ends_at: string; capacity: number | null };
export type Signup = { shift_id: string; membership_id: string; status: "preferred" | "confirmed" };
export type DutyStatus = { profile_id: string; status: string; venue: string | null; updated_at: string };

/**
 * The edition's availability as the viewer may see it: RLS trims blocks, signups and statuses to
 * yourself, your team (members), your committee (team leaders) or everyone (coordinators+).
 * shortcut: loads the whole edition in memory like the directory does; fine at fest scale.
 */
export const getAvailability = cache(async (editionId: string) => {
  const supabase = await createClient();
  const [blocks, shifts, signups, statuses] = await Promise.all([
    fetchAll((a, b) =>
      supabase.from("unavailability").select("id, profile_id, starts_at, ends_at, reason, note").eq("edition_id", editionId).order("starts_at").range(a, b),
    ),
    fetchAll((a, b) =>
      supabase.from("shifts").select("id, committee_id, label, starts_at, ends_at, capacity").eq("edition_id", editionId).order("starts_at").range(a, b),
    ),
    fetchAll((a, b) => supabase.from("shift_signups").select("shift_id, membership_id, status").eq("edition_id", editionId).range(a, b)),
    fetchAll((a, b) => supabase.from("duty_status").select("profile_id, status, venue, updated_at").eq("edition_id", editionId).range(a, b)),
  ]);
  const blocksOf = new Map<string, Block[]>();
  for (const b of blocks as Block[]) blocksOf.set(b.profile_id, [...(blocksOf.get(b.profile_id) ?? []), b]);
  return {
    blocks: blocks as Block[],
    blocksOf,
    shifts: shifts as Shift[],
    signups: signups as Signup[],
    statusOf: new Map((statuses as DutyStatus[]).map((s) => [s.profile_id, s])),
  };
});

/** Blocks keyed by person, shaped for recommend() (serialisable for client components). */
export const awayFor = (blocksOf: Map<string, Block[]>, personId: string) =>
  (blocksOf.get(personId) ?? []).map((b) => ({ from: b.starts_at, to: b.ends_at, reason: b.reason }));
