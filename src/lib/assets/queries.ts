import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { signedUrls } from "@/lib/projects/queries";
import { fromIstInput } from "@/lib/tasks/dates";
import { getTasks } from "@/lib/tasks/queries";
import { getCommittees } from "@/lib/people/queries";
import { ASSET_PAGE_SIZE, searchFilter } from "./assets";

export type AssetParams = {
  q?: string; category?: string; committee?: string; event?: string; project?: string; collection?: string;
  uploader?: string; status?: string; from?: string; to?: string; versions?: string; sort?: string; page?: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const id = (v?: string) => (v && UUID.test(v) ? v : undefined);

const LIST_COLUMNS = `id, name, file_name, file_kind, mime_type, storage_path, url, current_version, status, clearance, visibility, tags,
  task_id, created_at, updated_at, committee:committees(short_name, color), category:asset_categories(name, group_name),
  uploader:profiles!assets_created_by_fkey(full_name)`;

/** One page of the library, filtered and counted in Postgres (RLS decides what is visible). */
export async function searchAssets(editionId: string, p: AssetParams) {
  const supabase = await createClient();
  // Context filters join through asset_links; each gets its own alias so they can combine.
  const joins = [
    id(p.project) && "pl:asset_links!inner(project_id)",
    id(p.event) && "el:asset_links!inner(event_id)",
    id(p.collection) && "cl:asset_links!inner(collection_id)",
  ].filter(Boolean);
  let query = supabase.from("assets").select([LIST_COLUMNS, ...joins].join(", "), { count: "exact" }).eq("edition_id", editionId);
  if (id(p.project)) query = query.eq("pl.project_id", p.project!);
  if (id(p.event)) query = query.eq("el.event_id", p.event!);
  if (id(p.collection)) query = query.eq("cl.collection_id", p.collection!);
  if (id(p.category)) query = query.eq("category_id", p.category!);
  if (id(p.committee)) query = query.eq("committee_id", p.committee!);
  if (id(p.uploader)) query = query.eq("created_by", p.uploader!);
  // Archived assets stay out of the way unless asked for.
  query = p.status && p.status !== "all" ? query.eq("status", p.status) : p.status === "all" ? query : query.neq("status", "archived");
  if (p.from && DAY.test(p.from)) query = query.gte("created_at", fromIstInput(`${p.from}T00:00`)!);
  if (p.to && DAY.test(p.to)) query = query.lt("created_at", new Date(Date.parse(fromIstInput(`${p.to}T00:00`)!) + 86_400_000).toISOString());
  if (p.versions === "multi") query = query.gt("current_version", 1);
  const or = searchFilter(p.q ?? "");
  if (or) query = query.or(or);
  query = p.sort === "name" ? query.order("name") : query.order(p.sort === "updated" ? "updated_at" : "created_at", { ascending: false });

  const page = Math.max(1, Number.parseInt(p.page ?? "1", 10) || 1);
  const { data, count, error } = await query.range((page - 1) * ASSET_PAGE_SIZE, page * ASSET_PAGE_SIZE - 1);
  if (error) throw error;
  const rows = data as unknown as AssetListRow[];
  const thumbs = await signedUrls(rows.filter((a) => a.storage_path && /^(image|video)\//.test(a.mime_type ?? "")).map((a) => a.storage_path!));
  return {
    assets: rows.map((a) => ({ ...a, thumb: a.storage_path ? thumbs.get(a.storage_path) ?? null : null })),
    total: count ?? 0,
    page,
    pages: Math.max(1, Math.ceil((count ?? 0) / ASSET_PAGE_SIZE)),
  };
}

export type AssetListRow = {
  id: string; name: string; file_name: string | null; file_kind: string | null; mime_type: string | null; storage_path: string | null;
  url: string | null; current_version: number; status: string; clearance: string; visibility: string; tags: string[];
  task_id: string | null; created_at: string; updated_at: string;
  committee: { short_name: string; color: string } | null; category: { name: string; group_name: string } | null;
  uploader: { full_name: string | null } | null;
};

/** Filter and form options for the library. */
export const getLibraryOptions = cache(async (editionId: string) => {
  const supabase = await createClient();
  const [categories, collections, projects] = await Promise.all([
    supabase.from("asset_categories").select("id, group_name, name, sort_order, is_active").order("sort_order").order("name"),
    supabase.from("asset_collections").select("id, name, description").eq("edition_id", editionId).order("name"),
    supabase.from("projects").select("id, name").eq("edition_id", editionId).order("name"),
  ]);
  for (const r of [categories, collections, projects]) if (r.error) throw r.error;
  return { categories: categories.data!, collections: collections.data!, projects: projects.data! };
});

/** The asset page: metadata, versions (with signed preview/download links), links, history and what I may do. */
export async function getAsset(assetId: string) {
  if (!UUID.test(assetId)) return null;
  const supabase = await createClient();
  const { data: asset, error } = await supabase
    .from("assets")
    .select(`${LIST_COLUMNS}, edition_id, committee_id, category_id, description, created_by,
      task:tasks(id, title, status)`)
    .eq("id", assetId)
    .maybeSingle();
  if (error) throw error;
  if (!asset) return null;
  const a = asset as unknown as AssetListRow & {
    edition_id: string; committee_id: string; category_id: string | null; description: string | null; created_by: string | null;
    task: { id: string; title: string; status: string } | null;
  };

  const [versions, links, activity, edit, curate, submissions] = await Promise.all([
    supabase.from("asset_versions")
      .select(`id, version, kind, storage_path, url, file_name, mime_type, size_bytes, note, created_at, task_id, submission_id,
        uploader:profiles!asset_versions_uploaded_by_fkey(full_name), task:tasks(title), submission:task_submissions(version)`)
      .eq("asset_id", assetId).order("version", { ascending: false }),
    supabase.from("asset_links")
      .select("id, project:projects(id, name), event:events(id, name), task:tasks(id, title), collection:asset_collections(id, name)")
      .eq("asset_id", assetId).order("created_at"),
    supabase.from("collab_activity").select("id, action, details, created_at, actor:profiles(full_name)")
      .eq("asset_id", assetId).order("created_at", { ascending: false }).limit(40),
    supabase.rpc("can_edit_asset", { p_asset: assetId }),
    supabase.rpc("curates_assets", { p_asset: assetId }),
    // Approval references for new versions: the associated task's submissions.
    a.task_id ? supabase.from("task_submissions").select("id, version, submitted_at").eq("task_id", a.task_id).order("version", { ascending: false })
      : Promise.resolve({ data: [] as { id: string; version: number; submitted_at: string }[] }),
  ]);
  for (const r of [versions, links, activity]) if (r.error) throw r.error;

  const files = versions.data!.filter((v) => v.storage_path);
  const [preview, download] = await Promise.all([
    signedUrls(files.map((v) => v.storage_path!)),
    signedUrls(files.map((v) => v.storage_path!), new Map(files.map((v) => [v.storage_path!, v.file_name ?? "file"]))),
  ]);
  return {
    asset: a,
    versions: versions.data!.map((v) => ({
      ...v,
      previewUrl: v.storage_path ? preview.get(v.storage_path) ?? null : v.url,
      downloadUrl: v.storage_path ? download.get(v.storage_path) ?? null : v.url,
    })),
    links: links.data!,
    activity: activity.data!,
    submissions: submissions.data ?? [],
    can: { edit: !!edit.data, curate: !!curate.data },
  };
}

/** Choices for the upload dialog: your committees (all for Super Admin), active categories, collections, open visible tasks. */
export async function getUploadOptions(session: { profile: { is_super_admin: boolean }; memberships: { committee: { id: string; name: string } }[] }, editionId: string) {
  const [opts, committees, tasks] = await Promise.all([getLibraryOptions(editionId), getCommittees(editionId), getTasks(editionId)]);
  const mine = session.profile.is_super_admin ? committees : session.memberships.map((m) => m.committee);
  return {
    committees: mine.map((c) => ({ value: c.id, label: c.name })),
    categories: opts.categories.filter((c) => c.is_active).map((c) => ({ value: c.id, label: `${c.group_name} · ${c.name}` })),
    collections: opts.collections.map((c) => ({ value: c.id, label: c.name })),
    tasks: tasks.filter((t) => t.status !== "cancelled" && t.status !== "completed").map((t) => ({ value: t.id, label: t.title })),
  };
}
