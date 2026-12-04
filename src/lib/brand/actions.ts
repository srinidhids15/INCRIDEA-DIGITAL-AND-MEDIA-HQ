"use server";

// Runs as the signed-in user: RLS (can_manage_brand) decides who may change the Brand Kit.
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { fail, noRows, type ActionResult } from "@/lib/people/result";
import { BRAND_KINDS, HEX } from "./brand";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const str = (v: FormDataEntryValue | null) => String(v ?? "").trim();
const done = <T,>(data?: T): ActionResult<T> => {
  revalidatePath("/brand");
  return { ok: true, data };
};

function fields(form: FormData, kind: string) {
  const title = str(form.get("title"));
  if (!title || title.length > 120) return "Give it a title (up to 120 characters).";
  const value = str(form.get("value")).slice(0, 200) || null;
  if (kind === "colour" && !(value && HEX.test(value))) return "Colours need an exact hex code like #000000.";
  const url = str(form.get("url")) || null;
  if (url && !/^https?:\/\/\S+$/.test(url)) return "Links must start with http:// or https://.";
  const status = str(form.get("status")) === "published" ? "published" : "draft";
  return { title, body: str(form.get("body")).slice(0, 5000) || null, value, url, status, sort_order: Number(str(form.get("sort_order"))) || 0 };
}

export async function createBrandResource(form: FormData): Promise<ActionResult<string>> {
  const kind = str(form.get("kind"));
  if (!BRAND_KINDS.some((k) => k.value === kind)) return { ok: false, error: "Pick what kind of resource this is." };
  const f = fields(form, kind);
  if (typeof f === "string") return { ok: false, error: f };
  const supabase = await createClient();
  const { data, error } = await supabase.from("brand_resources").insert({ ...f, kind }).select("id").single();
  return error ? fail(error, "Couldn't save it.") : done(data.id);
}

export async function updateBrandResource(id: string, kind: string, form: FormData): Promise<ActionResult> {
  if (!UUID.test(id)) return { ok: false, error: "Unknown item." };
  const f = fields(form, kind);
  if (typeof f === "string") return { ok: false, error: f };
  const supabase = await createClient();
  const { data, error } = await supabase.from("brand_resources").update(f).eq("id", id).select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

/** Records an uploaded file (already in the `brand` bucket under <id>/) as the resource's current file. */
export async function setBrandFile(id: string, path: string, fileName: string, mime: string): Promise<ActionResult> {
  if (!UUID.test(id) || !path.startsWith(`${id}/`)) return { ok: false, error: "Unknown item." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("brand_resources")
    .update({ storage_path: path, file_name: fileName.slice(0, 200), mime_type: mime.slice(0, 100) })
    .eq("id", id)
    .select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

export async function setBrandStatus(id: string, status: "draft" | "published" | "archived"): Promise<ActionResult> {
  if (!UUID.test(id) || !["draft", "published", "archived"].includes(status)) return { ok: false, error: "Unknown item." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("brand_resources").update({ status }).eq("id", id).select("id");
  if (error) return fail(error);
  return noRows(data) ?? done();
}

export async function deleteBrandResource(id: string): Promise<ActionResult> {
  if (!UUID.test(id)) return { ok: false, error: "Unknown item." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("brand_resources").delete().eq("id", id).select("id");
  if (error) return fail(error);
  if (!data.length) return noRows(data)!;
  // Remove its files too (storage policy: brand managers). Version files of an archived resource go with it.
  const files = await supabase.storage.from("brand").list(id);
  if (files.data?.length) await supabase.storage.from("brand").remove(files.data.map((f) => `${id}/${f.name}`));
  return done();
}
