import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { fetchAll, type DirectoryPerson, type Team } from "@/lib/people/queries";
import { access } from "@/lib/people/access";
import type { Membership } from "@/lib/auth";
import { DEFAULT_WORKLOAD, type WorkloadSettings } from "./workload";
import type { TaskPriority, TaskStatus } from "./workflow";

export type TaskAssignee = { membership_id: string; is_primary: boolean; accepted_at: string | null };
export type TaskRow = {
  id: string;
  title: string;
  committee_id: string;
  team_id: string | null;
  category_id: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  start_on: string | null;
  due_at: string | null;
  approved_at: string | null;
  completed_at: string | null;
  created_by: string | null;
  assigned_by: string | null;
  created_at: string;
  updated_at: string;
  event_id?: string | null;
  assignees: TaskAssignee[];
};

const LIST_COLUMNS =
  "id, title, committee_id, team_id, category_id, event_id, priority, status, start_on, due_at, approved_at, completed_at, created_by, assigned_by, created_at, updated_at, assignees:task_assignments(membership_id, is_primary, accepted_at)";

/** Every task the signed-in user may see this edition (RLS decides which). */
export const getTasks = cache(async (editionId: string): Promise<TaskRow[]> => {
  const supabase = await createClient();
  // shortcut: loads the edition's visible tasks and filters in memory (fine for a few thousand); move to SQL if it grows.
  return fetchAll((a, b) => supabase.from("tasks").select(LIST_COLUMNS).eq("edition_id", editionId).order("id").range(a, b)) as Promise<TaskRow[]>;
});

export type TaskCategory = { id: string; committee_id: string; name: string; sort_order: number; is_active: boolean };
export const getTaskCategories = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("task_categories").select("id, committee_id, name, sort_order, is_active").order("sort_order").order("name");
  if (error) throw error;
  return data as TaskCategory[];
});

export const getWorkloadSettings = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("task_settings").select("committee_id, normal_from, high_from, overloaded_from");
  if (error) throw error;
  const map = new Map<string, WorkloadSettings>(data.map((r) => [r.committee_id, r]));
  return (committeeId: string) => map.get(committeeId) ?? DEFAULT_WORKLOAD;
});

/** Open-task counts per person across the whole edition (aggregates only). */
export const getWorkload = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("member_workload");
  if (error) throw error;
  return {
    active: new Map(data.map((r) => [r.profile_id, r.active])),
    overdue: new Map(data.map((r) => [r.profile_id, r.overdue])),
  };
});

/** membership id → the person and that membership (for showing assignee names). */
export function membershipIndex(people: DirectoryPerson[]) {
  const map = new Map<string, { person: DirectoryPerson; membership: DirectoryPerson["memberships"][number] }>();
  for (const person of people) for (const membership of person.memberships) map.set(membership.id, { person, membership });
  return map;
}

/** What the signed-in user may do with tasks (UI hints only: RLS and the workflow functions enforce it). */
export function taskAccess(session: { profile: { id: string; is_super_admin: boolean }; memberships: Membership[] }, teams: Team[]) {
  const can = access(session);
  const mine = new Set(session.memberships.map((m) => m.id));
  const ledTeams = teams.filter((t) => t.is_active && t.lead_membership_id && mine.has(t.lead_membership_id));
  const manages = (t: { committee_id: string; team_id: string | null }) =>
    can.atLeast(t.committee_id, "coordinator") || (!!t.team_id && ledTeams.some((l) => l.id === t.team_id));
  const assigned = (t: { assignees: { membership_id: string }[] }) => t.assignees.some((a) => mine.has(a.membership_id));
  return {
    ...can,
    myMembershipIds: mine,
    ledTeams,
    manages,
    assigned,
    actor: (t: TaskRow) => ({ manager: manages(t), assignee: assigned(t), reviewer: manages(t) && !assigned(t) }),
    /** Can create at least one task somewhere (coordinator+ anywhere, or leads a team). */
    canCreate: can.isSuper || session.memberships.some((m) => m.role === "head" || m.role === "coordinator") || ledTeams.length > 0,
  };
}

export async function getTaskDetail(id: string) {
  const supabase = await createClient();
  const [task, skills, attachments, comments, submissions, reviews, history, activity, deps, dependents] = await Promise.all([
    supabase
      .from("tasks")
      .select(`${LIST_COLUMNS}, edition_id, description, deliverables, instructions, blocked_reason, status_changed_at, submitted_at, cancelled_at`)
      .eq("id", id)
      .maybeSingle(),
    supabase.from("task_skills").select("skill_id").eq("task_id", id),
    supabase.from("task_attachments").select("id, submission_id, kind, title, url, storage_path, mime_type, size_bytes, added_by, created_at").eq("task_id", id).order("created_at"),
    supabase.from("task_comments").select("id, parent_id, author_id, body, mentions, created_at, edited_at").eq("task_id", id).order("created_at"),
    supabase.from("task_submissions").select("id, version, note, links, submitted_by, submitted_at").eq("task_id", id).order("version", { ascending: false }),
    supabase.from("task_reviews").select("id, submission_id, reviewer_id, decision, feedback, created_at").eq("task_id", id).order("created_at"),
    supabase.from("task_status_history").select("id, from_status, to_status, reason, changed_by, changed_at").eq("task_id", id).order("changed_at"),
    supabase.from("task_activity").select("id, actor_id, action, details, created_at").eq("task_id", id).order("created_at"),
    supabase.from("task_dependencies").select("depends_on:tasks!task_dependencies_depends_on_id_fkey(id, title, status)").eq("task_id", id),
    supabase.from("task_dependencies").select("task:tasks!task_dependencies_task_id_fkey(id, title, status)").eq("depends_on_id", id),
  ]);
  for (const r of [task, skills, attachments, comments, submissions, reviews, history, activity, deps, dependents]) if (r.error) throw r.error;
  if (!task.data) return null;

  // Files live in a private bucket: hand out short-lived links to people who can see the task.
  const paths = attachments.data!.filter((a) => a.storage_path).map((a) => a.storage_path!);
  const signed = paths.length ? (await supabase.storage.from("task-files").createSignedUrls(paths, 3600)).data ?? [] : [];
  const signedUrl = new Map(signed.map((s) => [s.path, s.signedUrl]));

  return {
    task: task.data as unknown as TaskRow & {
      edition_id: string;
      description: string | null;
      deliverables: string | null;
      instructions: string | null;
      blocked_reason: string | null;
      status_changed_at: string;
      submitted_at: string | null;
      cancelled_at: string | null;
    },
    skillIds: skills.data!.map((s) => s.skill_id),
    attachments: attachments.data!.map((a) => ({ ...a, href: a.url ?? signedUrl.get(a.storage_path!) ?? null })),
    comments: comments.data!,
    submissions: submissions.data!,
    reviews: reviews.data!,
    history: history.data!,
    activity: activity.data!,
    blockedBy: deps.data!.map((d) => d.depends_on as unknown as { id: string; title: string; status: TaskStatus }),
    blocks: dependents.data!.map((d) => d.task as unknown as { id: string; title: string; status: TaskStatus }),
  };
}
export type TaskDetail = NonNullable<Awaited<ReturnType<typeof getTaskDetail>>>;

export const getUnreadCount = cache(async (userId: string) => {
  const supabase = await createClient();
  const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).eq("profile_id", userId).is("read_at", null);
  return count ?? 0;
});
