"use server";

// Every mutation runs as the signed-in user: RLS, the asset triggers and set_asset_status() decide what's allowed.
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth";
import { fail, noRows, type ActionResult } from "@/lib/people/result";
import { ASSET_FILE_TYPES, ASSET_MAX_MB, parseTags, VISIBILITIES } from "./assets";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const str = (v: unknown) => String(v ?? "").trim();
const uuidOrNull = (v: unknown) => (UUID.test(str(v)) ? str(v) : null);
const done = <T,>(data?: T): ActionResult<T> => {
  revalidatePath("/", "layout");
  return { ok: true, data };
};
const BAD = { ok: false as const, error: "Unknown item." };

async function ctx() {
  const session = await getSession();
  if (!session.edition) return null;
  return { session, editionId: session.edition.id, supabase: await createClient() };
}

export type AssetMeta = {
  committee_id: string; name: string; description?: string; category_id?: string; tags?: string; visibility?: string;
  task_id?: string; project_id?: string; event_id?: string; collection_id?: string;
};

function meta(m: Partial<AssetMeta>) {
  const name = str(m.name).slice(0, 160);
  if (!name) return "Give the asset a name.";
  return {
    name,
    description: str(m.description).slice(0, 2000) || null,
    category_id: uuidOrNull(m.category_id),
    tags: parseTags(str(m.tags)),
    visibility: VISIBILITIES.find((v) => v.value === m.visibility)?.value ?? "committee",
    task_id: uuidOrNull(m.task_id),
  };
}

/**
 * Step 1 of an upload: the asset record (no file yet). The browser then uploads to assets/<id>/… and calls addVersion.
 * Links to a project/event/collection are added here so the new asset lands where it was uploaded from.
 */
export async function createAsset(m: AssetMeta): Promise<ActionResult<string>> {
  const c = await ctx();
  if (!c) return { ok: false, error: "There is no active edition." };
  const d = meta(m);
  if (typeof d === "string") return { ok: false, error: d };
  if (!UUID.test(m.committee_id)) return { ok: false, error: "Pick the committee this belongs to." };
  const { data, error } = await c.supabase.from("assets")
    .insert({ ...d, edition_id: c.editionId, committee_id: m.committee_id }).select("id").single();
  if (error) return fail(error);
  for (const [kind, value] of [["project", m.project_id], ["event", m.event_id], ["collection", m.collection_id]] as const) {
    if (!uuidOrNull(value)) continue;
    const { error: e } = await c.supabase.from("asset_links").insert(linkRow(data.id, c.editionId, kind, value!));
    if (e) {
      await c.supabase.from("assets").delete().eq("id", data.id); // nothing uploaded yet: the uploader may discard it
      return fail(e, "Couldn't link the asset there.");
    }
  }
  return done(data.id);
}

/** Abandon an asset whose upload failed (only allowed while it has no version). */
export async function discardAsset(id: string): Promise<ActionResult> {
  if (!UUID.test(id)) return BAD;
  const c = await ctx();
  if (!c) return { ok: false, error: "There is no active edition." };
  await c.supabase.from("assets").delete().eq("id", id).eq("current_version", 0);
  return { ok: true };
}

export type VersionInput =
  | { kind: "file"; path: string; file_name: string; mime_type: string; size: number; note?: string; task_id?: string; submission_id?: string }
  | { kind: "link"; url: string; file_name?: string; note?: string; task_id?: string; submission_id?: string };

/** Add a version (the first upload, or a new one). Earlier versions are never touched. */
export async function addVersion(assetId: string, v: VersionInput): Promise<ActionResult> {
  if (!UUID.test(assetId)) return BAD;
  const c = await ctx();
  if (!c) return { ok: false, error: "There is no active edition." };
  const common = { asset_id: assetId, note: str(v.note).slice(0, 500) || null, task_id: uuidOrNull(v.task_id), submission_id: uuidOrNull(v.submission_id) };
  let row;
  if (v.kind === "file") {
    if (!v.path.startsWith(`${assetId}/`) || !ASSET_FILE_TYPES.includes(v.mime_type) || v.size <= 0 || v.size > ASSET_MAX_MB * 1024 * 1024) {
      return { ok: false, error: "That file can't be added." };
    }
    row = { ...common, kind: "file", storage_path: v.path, file_name: v.file_name.slice(0, 200), mime_type: v.mime_type, size_bytes: v.size };
  } else {
    const url = str(v.url);
    if (!/^https?:\/\/\S+$/.test(url) || url.length > 1000) return { ok: false, error: "Paste a full link (https://…)." };
    row = { ...common, kind: "link", url, file_name: str(v.file_name).slice(0, 200) || null };
  }
  const { error } = await c.supabase.from("asset_versions").insert(row);
  return error ? fail(error) : done();
}

export async function updateAsset(id: string, m: Partial<AssetMeta>): Promise<ActionResult> {
  if (!UUID.test(id)) return BAD;
  const c = await ctx();
  if (!c) return { ok: false, error: "There is no active edition." };
  const d = meta(m);
  if (typeof d === "string") return { ok: false, error: d };
  const { data, error } = await c.supabase.from("assets").update(d).eq("id", id).select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

/** Review state, archive/restore ("archived" / "restore") and usage clearance. */
export async function setAssetStatus(id: string, status: string | null, clearance: string | null = null): Promise<ActionResult> {
  if (!UUID.test(id)) return BAD;
  const c = await ctx();
  if (!c) return { ok: false, error: "There is no active edition." };
  const { error } = await c.supabase.rpc("set_asset_status", { p_asset: id, p_status: status ?? undefined, p_clearance: clearance ?? undefined });
  return error ? fail(error) : done();
}

export async function linkAsset(assetId: string, kind: "project" | "event" | "task" | "collection", targetId: string): Promise<ActionResult> {
  if (!UUID.test(assetId) || !UUID.test(targetId) || !["project", "event", "task", "collection"].includes(kind)) return BAD;
  const c = await ctx();
  if (!c) return { ok: false, error: "There is no active edition." };
  const { error } = await c.supabase.from("asset_links").insert(linkRow(assetId, c.editionId, kind, targetId));
  return error ? fail(error) : done();
}

const linkRow = (asset_id: string, edition_id: string, kind: "project" | "event" | "task" | "collection", id: string) => ({
  asset_id, edition_id,
  project_id: kind === "project" ? id : null, event_id: kind === "event" ? id : null,
  task_id: kind === "task" ? id : null, collection_id: kind === "collection" ? id : null,
});

export async function unlinkAsset(linkId: string): Promise<ActionResult> {
  if (!UUID.test(linkId)) return BAD;
  const c = await ctx();
  if (!c) return { ok: false, error: "There is no active edition." };
  const { data, error } = await c.supabase.from("asset_links").delete().eq("id", linkId).select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

/** Super Admin only, archived assets only (RLS). Removes the stored files too. */
export async function deleteAsset(id: string): Promise<ActionResult> {
  if (!UUID.test(id)) return BAD;
  const c = await ctx();
  if (!c) return { ok: false, error: "There is no active edition." };
  const { data: asset } = await c.supabase.from("assets").select("status").eq("id", id).maybeSingle();
  if (!c.session.profile.is_super_admin || asset?.status !== "archived") return { ok: false, error: "Only Super Admin can delete, and only archived assets." };
  // Files first: storage only lets you delete objects you can still see, which needs the asset row.
  const { data: files } = await c.supabase.from("asset_versions").select("storage_path").eq("asset_id", id).not("storage_path", "is", null);
  if (files?.length) {
    const { error: e } = await c.supabase.storage.from("assets").remove(files.map((f) => f.storage_path!));
    if (e) return { ok: false, error: "Couldn't remove the stored files. Nothing was deleted." };
  }
  const { data, error } = await c.supabase.from("assets").delete().eq("id", id).select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

export async function saveCategory(id: string | null, group: string, name: string, active = true): Promise<ActionResult> {
  const g = str(group).slice(0, 40), n = str(name).slice(0, 60);
  if (!g || !n || (id && !UUID.test(id))) return { ok: false, error: "Give the group and the category a name." };
  const c = await ctx();
  if (!c) return { ok: false, error: "There is no active edition." };
  const q = c.supabase.from("asset_categories");
  if (!id) {
    const { error } = await q.insert({ group_name: g, name: n, sort_order: 100 });
    return error ? fail(error) : done();
  }
  const { data, error } = await q.update({ group_name: g, name: n, is_active: active }).eq("id", id).select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

export async function createCollection(name: string, description: string): Promise<ActionResult> {
  const n = str(name).slice(0, 80);
  if (!n) return { ok: false, error: "Name the collection." };
  const c = await ctx();
  if (!c) return { ok: false, error: "There is no active edition." };
  const { error } = await c.supabase.from("asset_collections").insert({ edition_id: c.editionId, name: n, description: str(description).slice(0, 500) || null });
  return error ? fail(error) : done();
}
