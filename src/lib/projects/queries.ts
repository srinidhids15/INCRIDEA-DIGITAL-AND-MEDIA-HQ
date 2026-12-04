import { createClient } from "@/lib/supabase/server";

const COMMITTEE = "committee:committees(id, name, short_name, color)";

export type ProjectListItem = Awaited<ReturnType<typeof listProjects>>[number];

/**
 * Projects the signed-in user can see (RLS), with their own role and linked-task progress.
 * shortcut: loads every visible project of the edition and filters views in memory; fine for a few dozen per fest, paginate past ~200.
 */
export async function listProjects(editionId: string, profileId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("projects")
    .select(`id, name, status, priority, starts_on, target_on, committee_id, ${COMMITTEE},
      committees:project_committees(status, committee:committees(id, short_name, color),
        members:project_members(role, membership:memberships(profile_id)))`)
    .eq("edition_id", editionId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  // Progress comes from a definer function so it counts tasks of other committees without exposing them.
  const { data: prog, error: e2 } = await supabase.rpc("project_progress", { p_edition: editionId });
  if (e2) throw e2;
  return data.map((p) => {
    const mine = p.committees.flatMap((c) => c.members).filter((m) => m.membership?.profile_id === profileId).map((m) => m.role);
    const role = (["owner", "contributor", "viewer"] as const).find((r) => mine.includes(r)) ?? null;
    const pr = prog.find((x) => x.project_id === p.id);
    return { ...p, role, done: pr?.done ?? 0, total: pr?.total ?? 0 };
  });
}

/** Everything the project page shows. Null when the project doesn't exist or isn't visible. */
export async function getProject(id: string) {
  const supabase = await createClient();
  const { data: project, error } = await supabase
    .from("projects")
    .select(`id, edition_id, name, description, cover_path, status, priority, starts_on, target_on, created_at, committee_id, ${COMMITTEE},
      owner:profiles!projects_owner_id_fkey(full_name)`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!project) return null;

  const [committees, members, tasks, events, posts, links, activity, manage, contribute, role, cover] = await Promise.all([
    supabase.from("project_committees").select(`committee_id, status, created_at, ${COMMITTEE}`).eq("project_id", id).order("created_at"),
    supabase.from("project_members")
      .select(`membership_id, committee_id, role, membership:memberships(profile_id, profile:profiles(id, full_name, avatar_url))`)
      .eq("project_id", id).order("created_at"),
    supabase.rpc("project_task_summaries", { p_project: id }),
    supabase.from("project_events").select("event:events(id, name, code, status, venue)").eq("project_id", id),
    supabase.from("project_posts")
      .select(`id, kind, body, links, pinned, created_at, edited_at, author_id, author:profiles!project_posts_author_id_fkey(full_name, avatar_url),
        comments:project_comments(id, body, created_at, author_id, author:profiles!project_comments_author_id_fkey(full_name))`)
      .eq("project_id", id)
      .order("pinned", { ascending: false }).order("created_at", { ascending: false })
      .order("created_at", { referencedTable: "project_comments", ascending: true })
      .limit(50),
    supabase.from("asset_links")
      .select("id, asset:assets(id, name, status, clearance, file_kind, mime_type, storage_path, current_version, updated_at, committee:committees(short_name, color))")
      .eq("project_id", id).order("created_at", { ascending: false }),
    supabase.from("collab_activity").select("id, action, details, created_at, actor:profiles(full_name)")
      .eq("project_id", id).order("created_at", { ascending: false }).limit(40),
    supabase.rpc("can_manage_project", { p_project: id }),
    supabase.rpc("can_contribute_project", { p_project: id }),
    supabase.rpc("project_role", { p_project: id }),
    project.cover_path ? supabase.storage.from("assets").createSignedUrl(project.cover_path, 3600) : Promise.resolve({ data: null }),
  ]);
  for (const r of [committees, members, tasks, events, posts, links, activity]) if (r.error) throw r.error;

  // Assets visible to me among those linked (RLS hides the rest); signed thumbnails for images.
  const assets = links.data!.flatMap((l) => (l.asset ? [{ linkId: l.id, ...l.asset }] : []));
  const thumbs = await signedUrls(assets.filter((a) => a.mime_type?.startsWith("image/")).map((a) => a.storage_path!));

  return {
    project,
    coverUrl: cover.data?.signedUrl ?? null,
    committees: committees.data!,
    members: members.data!,
    tasks: tasks.data!,
    events: events.data!.flatMap((e) => (e.event ? [e.event] : [])),
    posts: posts.data!,
    assets: assets.map((a) => ({ ...a, thumb: a.storage_path ? thumbs.get(a.storage_path) ?? null : null })),
    activity: activity.data!,
    can: { manage: !!manage.data, contribute: !!contribute.data, role: (role.data as string | null) ?? null },
  };
}

/** Signed links for private asset files (1 hour). */
export async function signedUrls(paths: string[], download?: Map<string, string>) {
  const map = new Map<string, string>();
  if (!paths.length) return map;
  const supabase = await createClient();
  if (download) {
    // Downloads need the file name baked into each link, so they're signed one by one.
    await Promise.all(paths.map(async (p) => {
      const { data } = await supabase.storage.from("assets").createSignedUrl(p, 3600, { download: download.get(p) ?? true });
      if (data) map.set(p, data.signedUrl);
    }));
    return map;
  }
  const { data } = await supabase.storage.from("assets").createSignedUrls(paths, 3600);
  for (const s of data ?? []) if (s.path && s.signedUrl) map.set(s.path, s.signedUrl);
  return map;
}
