import { createClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/people/queries";

const LIST_COLUMNS =
  "id, title, status, priority, members_needed, due_at, proposed_due_at, from_committee_id, to_committee_id, event_id, project_id, skill_id, created_by, created_at, updated_at, event:events(name), project:projects(name)";

export type RequestListRow = {
  id: string; title: string; status: string; priority: string; members_needed: number; due_at: string | null; proposed_due_at: string | null;
  from_committee_id: string; to_committee_id: string; event_id: string | null; project_id: string | null; skill_id: string | null;
  created_by: string | null; created_at: string; updated_at: string; event: { name: string } | null; project: { name: string } | null;
};

/** Requests the user can see this edition (RLS: both committees' members; drafts only the requesting side). */
export async function listRequests(editionId: string) {
  const supabase = await createClient();
  // shortcut: loads the edition's requests in memory (dozens per fest); page in SQL if it grows.
  return (await fetchAll((a, b) =>
    supabase.from("support_requests").select(LIST_COLUMNS).eq("edition_id", editionId).order("updated_at", { ascending: false }).range(a, b),
  )) as unknown as RequestListRow[];
}

export async function getRequest(id: string) {
  const supabase = await createClient();
  const { data: r, error } = await supabase
    .from("support_requests")
    .select(`${LIST_COLUMNS}, description, instructions, reference_links, decision_note, submitted_at, decided_at, completed_at, edition_id,
      skill:skills(name), creator:profiles!support_requests_created_by_fkey(full_name, email)`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!r) return null;
  const [members, tasks, comments, activity, files] = await Promise.all([
    supabase.from("support_request_members").select("membership_id, created_at").eq("request_id", id),
    supabase.rpc("request_task_summaries", { p_request: id }),
    supabase.from("support_request_comments").select("id, body, created_at, author_id, author:profiles!support_request_comments_author_id_fkey(full_name, email)").eq("request_id", id).order("created_at"),
    supabase.from("collab_activity").select("id, action, details, created_at, actor:profiles!collab_activity_actor_id_fkey(full_name, email)").eq("request_id", id).order("created_at", { ascending: false }).limit(50),
    supabase.storage.from("requests").list(id, { limit: 50, sortBy: { column: "created_at", order: "desc" } }),
  ]);
  for (const res of [members, tasks, comments, activity]) if (res.error) throw res.error;
  const names = (files.data ?? []).filter((f) => f.id).map((f) => `${id}/${f.name}`);
  const signed = names.length ? (await supabase.storage.from("requests").createSignedUrls(names, 3600)).data ?? [] : [];
  return {
    ...(r as unknown as RequestListRow & {
      description: string | null; instructions: string | null; reference_links: string[]; decision_note: string | null; edition_id: string;
      submitted_at: string | null; decided_at: string | null; completed_at: string | null;
      skill: { name: string } | null; creator: { full_name: string | null; email: string } | null;
    }),
    members: members.data!,
    tasks: tasks.data!,
    comments: comments.data as unknown as { id: string; body: string; created_at: string; author_id: string | null; author: { full_name: string | null; email: string } | null }[],
    activity: activity.data as unknown as { id: string; action: string; details: Record<string, unknown>; created_at: string; actor: { full_name: string | null; email: string } | null }[],
    files: signed.flatMap((s, i) => (s.signedUrl ? [{ path: names[i]!, name: names[i]!.split("/").pop()!.replace(/^\d+-/, ""), url: s.signedUrl }] : [])),
  };
}
export type RequestDetail = NonNullable<Awaited<ReturnType<typeof getRequest>>>;

/** Choices for the request dialog: you raise from committees where you're team leader+; events/projects you can see. */
export async function requestOptions(
  editionId: string,
  can: { atLeast: (committeeId: string, role: "team_leader") => boolean },
  committees: { id: string; name: string }[],
) {
  const supabase = await createClient();
  const [events, projects, skills] = await Promise.all([
    supabase.from("events").select("id, name").eq("edition_id", editionId).neq("status", "cancelled").order("starts_at", { nullsFirst: false }),
    supabase.from("projects").select("id, name").eq("edition_id", editionId).not("status", "in", "(completed,cancelled)").order("name"),
    supabase.from("skills").select("id, name").eq("is_active", true).order("name"),
  ]);
  for (const r of [events, projects, skills]) if (r.error) throw r.error;
  const opt = (rows: { id: string; name: string }[]) => rows.map((r) => ({ value: r.id, label: r.name }));
  return {
    from: opt(committees.filter((c) => can.atLeast(c.id, "team_leader"))),
    to: opt(committees),
    events: opt(events.data!),
    projects: opt(projects.data!),
    skills: opt(skills.data!),
  };
}
