import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { fetchAll, type Team } from "@/lib/people/queries";
import { access } from "@/lib/people/access";
import type { Membership } from "@/lib/auth";
import type { TaskRow } from "@/lib/tasks/queries";
import type { EventStatus } from "./constants";

export type EventSession = { id: string; title: string | null; starts_at: string; ends_at: string; venue: string | null };
export type EventRow = {
  id: string;
  code: string;
  name: string;
  status: EventStatus;
  category_id: string | null;
  venue: string | null;
  starts_at: string | null;
  ends_at: string | null;
  cover_path: string | null;
  created_by: string | null;
  coordinator_name: string | null;
  coordinator_profile_id: string | null;
  committees: { committee_id: string }[];
  sessions: EventSession[];
};
const EVENT_COLUMNS =
  "id, code, name, status, category_id, venue, starts_at, ends_at, cover_path, created_by, coordinator_name, coordinator_profile_id, committees:event_committees(committee_id), sessions:event_sessions(id, title, starts_at, ends_at, venue)";

export type Duty = {
  id: string;
  event_id: string;
  committee_id: string;
  membership_id: string;
  team_id: string | null;
  role_id: string | null;
  requirement_id: string | null;
  session_id: string | null;
  responsibility: string;
  reporting_at: string | null;
  starts_at: string;
  ends_at: string;
  location: string | null;
  instructions: string | null;
  equipment_notes: string | null;
  status: string;
  override_reason: string | null;
  cancelled_reason: string | null;
  confirmed_at: string | null;
  assigned_by: string | null;
};
const DUTY_COLUMNS =
  "id, event_id, committee_id, membership_id, team_id, role_id, requirement_id, session_id, responsibility, reporting_at, starts_at, ends_at, location, instructions, equipment_notes, status, override_reason, cancelled_reason, confirmed_at, assigned_by";

const sortSessions = <T extends { sessions: EventSession[] }>(e: T) => ({
  ...e,
  sessions: [...e.sessions].sort((a, b) => a.starts_at.localeCompare(b.starts_at)),
});

/** Every event of the edition (RLS: edition members). */
export const getEvents = cache(async (editionId: string): Promise<EventRow[]> => {
  const supabase = await createClient();
  // shortcut: loads the whole edition's events in memory (a fest has dozens to a few hundred); page in SQL if that grows.
  const rows = await fetchAll((a, b) => supabase.from("events").select(EVENT_COLUMNS).eq("edition_id", editionId).order("starts_at", { nullsFirst: false }).range(a, b));
  return (rows as unknown as EventRow[]).map(sortSessions);
});

/** Every duty of the edition (the duty sheet is visible to the whole edition). */
export const getDuties = cache(async (editionId: string): Promise<Duty[]> => {
  const supabase = await createClient();
  return fetchAll((a, b) => supabase.from("event_assignments").select(DUTY_COLUMNS).eq("edition_id", editionId).order("starts_at").range(a, b)) as Promise<Duty[]>;
});

export type RequirementRow = { id: string; event_id: string; committee_id: string; role_id: string; session_id: string | null; required_count: number; mandatory: boolean };
export const getRequirements = cache(async (editionId: string): Promise<RequirementRow[]> => {
  const supabase = await createClient();
  return fetchAll((a, b) =>
    supabase.from("event_requirements").select("id, event_id, committee_id, role_id, session_id, required_count, mandatory").eq("edition_id", editionId).order("id").range(a, b),
  ) as Promise<RequirementRow[]>;
});

export type DeliverableRow = { id: string; event_id: string; committee_id: string; name: string; due_at: string | null; task_id: string | null; output_url: string | null; membership_id: string | null };
export const getDeliverables = cache(async (editionId: string): Promise<DeliverableRow[]> => {
  const supabase = await createClient();
  return fetchAll((a, b) =>
    supabase.from("event_deliverables").select("id, event_id, committee_id, name, due_at, task_id, output_url, membership_id").eq("edition_id", editionId).order("id").range(a, b),
  ) as Promise<DeliverableRow[]>;
});

export type CoverageRole = { id: string; committee_id: string; area: string; name: string; skill_id: string | null; sort_order: number; is_active: boolean };
export type DeliverableType = { id: string; committee_id: string; name: string; sort_order: number; is_active: boolean };
export type EventCategory = { id: string; name: string; sort_order: number; is_active: boolean };

export const getEventConfig = cache(async () => {
  const supabase = await createClient();
  const [cats, roles, types] = await Promise.all([
    supabase.from("event_categories").select("id, name, sort_order, is_active").order("sort_order").order("name"),
    supabase.from("coverage_roles").select("id, committee_id, area, name, skill_id, sort_order, is_active").order("sort_order").order("name"),
    supabase.from("deliverable_types").select("id, committee_id, name, sort_order, is_active").order("sort_order").order("name"),
  ]);
  for (const r of [cats, roles, types]) if (r.error) throw r.error;
  return { categories: cats.data as EventCategory[], roles: roles.data as CoverageRole[], deliverableTypes: types.data as DeliverableType[] };
});

export async function coverUrl(path: string | null) {
  if (!path) return null;
  const supabase = await createClient();
  return supabase.storage.from("event-covers").getPublicUrl(path).data.publicUrl;
}

export async function getEventDetail(id: string) {
  const supabase = await createClient();
  const [event, committees, requirements, duties, requests, content, deliverables, equipment, activity, tasks] = await Promise.all([
    supabase
      .from("events")
      .select(`${EVENT_COLUMNS}, edition_id, description, venue_details, requirements, instructions, reference_links, confirmation_required, cancelled_reason, created_at, updated_at`)
      .eq("id", id)
      .maybeSingle(),
    supabase.from("event_committees").select("committee_id, responsibilities").eq("event_id", id),
    supabase.from("event_requirements").select("id, committee_id, role_id, session_id, required_count, mandatory, notes").eq("event_id", id).order("created_at"),
    supabase.from("event_assignments").select(DUTY_COLUMNS).eq("event_id", id).order("starts_at"),
    supabase
      .from("event_assignment_requests")
      .select("id, assignment_id, kind, message, status, requested_by, resolved_by, resolved_at, resolution_note, created_at, duty:event_assignments!inner(event_id)")
      .eq("duty.event_id", id)
      .order("created_at", { ascending: false }),
    supabase.from("event_content_items").select("id, committee_id, phase, title, membership_id, planned_at, status, reference_url, task_id, notes").eq("event_id", id).order("planned_at", { nullsFirst: false }),
    supabase.from("event_deliverables").select("id, committee_id, type_id, name, membership_id, task_id, due_at, format, dimensions, brief, reference_links, output_url").eq("event_id", id).order("due_at", { nullsFirst: false }),
    supabase
      .from("event_equipment")
      .select("id, committee_id, assignment_id, item, category, quantity, source, member_equipment_id, provider, responsible_membership_id, reserved_from, return_by, status, notes")
      .eq("event_id", id)
      .order("created_at"),
    supabase.from("event_activity").select("id, assignment_id, committee_id, actor_id, action, details, created_at").eq("event_id", id).order("created_at", { ascending: false }).limit(200),
    supabase
      .from("tasks")
      .select("id, title, committee_id, team_id, category_id, priority, status, start_on, due_at, approved_at, completed_at, created_by, assigned_by, created_at, updated_at, assignees:task_assignments(membership_id, is_primary, accepted_at)")
      .eq("event_id", id),
  ]);
  for (const r of [event, committees, requirements, duties, requests, content, deliverables, equipment, activity, tasks]) if (r.error) throw r.error;
  if (!event.data) return null;
  return {
    event: sortSessions(event.data as unknown as EventRow & {
      edition_id: string;
      description: string | null;
      venue_details: string | null;
      requirements: string | null;
      instructions: string | null;
      reference_links: { url: string; title: string | null }[];
      confirmation_required: boolean;
      cancelled_reason: string | null;
      created_at: string;
      updated_at: string;
    }),
    committees: committees.data!,
    requirements: requirements.data!,
    duties: duties.data as Duty[],
    requests: requests.data!.map((r) => ({ ...r, duty: undefined })),
    content: content.data!,
    deliverables: deliverables.data!,
    equipment: equipment.data!,
    activity: activity.data!,
    tasks: tasks.data as unknown as TaskRow[],
  };
}
export type EventDetail = NonNullable<Awaited<ReturnType<typeof getEventDetail>>>;

/** Gear members have declared (for equipment planning). RLS shows what the viewer may see. */
export const getMemberEquipment = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("member_equipment").select("id, profile_id, name, category, availability, ownership").order("name");
  if (error) throw error;
  return data;
});

/** Other plans' reservations of members' gear, for double-booking warnings. */
export const getGearReservations = cache(async (editionId: string) => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("event_equipment")
    .select("id, status, source, member_equipment_id, reserved_from, return_by")
    .eq("edition_id", editionId)
    .not("member_equipment_id", "is", null);
  if (error) throw error;
  return data;
});

/** Open change requests the viewer can act on (RLS: their committee's coordinators+ and team leaders). */
export const getOpenRequests = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("event_assignment_requests").select("id, assignment_id, kind, message, status, requested_by, created_at").eq("status", "open");
  if (error) throw error;
  return data;
});

/** What the signed-in user may do with events (UI hints only: RLS and the triggers enforce it). */
export function eventAccess(session: { profile: { id: string; is_super_admin: boolean }; memberships: Membership[] }, teams: Team[]) {
  const can = access(session);
  const mine = new Set(session.memberships.map((m) => m.id));
  const ledTeams = teams.filter((t) => t.is_active && t.lead_membership_id && mine.has(t.lead_membership_id));
  const canCreate = can.anyAtLeast("coordinator");
  const managesCoverage = (committeeId: string) => can.atLeast(committeeId, "coordinator");
  return {
    ...can,
    myMembershipIds: mine,
    ledTeams,
    canCreate,
    managesCoverage,
    managesEvent: (e: { created_by: string | null; committees: { committee_id: string }[] }) =>
      can.isSuper || (e.created_by === session.profile.id && canCreate) || e.committees.some((c) => managesCoverage(c.committee_id)),
    ledTeamsIn: (committeeId: string) => ledTeams.filter((t) => t.committee_id === committeeId),
    /** Can give duties in this committee (coverage manager, or team leader for their team). */
    canAssign: (committeeId: string) => managesCoverage(committeeId) || ledTeams.some((t) => t.committee_id === committeeId),
  };
}
