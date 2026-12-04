// Pure helpers for the asset library (Phase 5). The database enforces the rules; these drive the UI and inputs.

export const ASSET_STATUSES = [
  { value: "draft", label: "Draft" },
  { value: "under_review", label: "Under review" },
  { value: "approved", label: "Approved" },
  { value: "published", label: "Published" },
  { value: "archived", label: "Archived" },
] as const;
export const CLEARANCES = [
  { value: "internal", label: "Internal only" },
  { value: "social", label: "Approved for social media" },
  { value: "public", label: "Approved for public distribution" },
  { value: "restricted", label: "Restricted" },
] as const;
export const VISIBILITIES = [
  { value: "committee", label: "Committee (and linked projects)" },
  { value: "edition", label: "Everyone in the edition" },
  { value: "restricted", label: "Restricted (coordinators, heads, uploader)" },
] as const;
export const assetStatusLabel = (s: string) => ASSET_STATUSES.find((x) => x.value === s)?.label ?? s;
export const clearanceLabel = (s: string) => CLEARANCES.find((x) => x.value === s)?.label ?? s;
export const visibilityLabel = (s: string) => VISIBILITIES.find((x) => x.value === s)?.label.split(" (")[0] ?? s;

/** Must match the `assets` bucket (migration 20261210000000). Bigger or other files go on Drive as a link. */
export const ASSET_MAX_MB = 50;
export const ASSET_FILE_TYPES = [
  "image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf",
  "video/mp4", "video/webm", "video/quicktime", "audio/mpeg", "audio/wav", "application/zip",
];
export const ASSET_PAGE_SIZE = 24;

export function checkFile(f: { type: string; size: number }): string | null {
  if (!ASSET_FILE_TYPES.includes(f.type)) return "Upload images, PDFs, short videos, audio or ZIP files. Add anything else as a Drive link.";
  if (f.size > ASSET_MAX_MB * 1024 * 1024) return `Files must be ${ASSET_MAX_MB} MB or smaller. Put raw or long video on Drive and add the link.`;
  return null;
}

export type Preview = "image" | "video" | "audio" | "pdf" | "link" | "file";
export function previewKind(a: { file_kind: string | null; mime_type: string | null }): Preview {
  if (a.file_kind === "link") return "link";
  const m = a.mime_type ?? "";
  if (m.startsWith("image/")) return "image";
  if (m.startsWith("video/")) return "video";
  if (m.startsWith("audio/")) return "audio";
  return m === "application/pdf" ? "pdf" : "file";
}

/** Storage-safe file name: keeps the extension, drops odd characters. */
export const safeName = (name: string) => name.replace(/[^\w.-]+/g, "-").replace(/^-+/, "").slice(-80) || "file";

/** "Raw, day 2, raw" → ["raw", "day 2"]: lowercase, trimmed, unique, at most 20 of ≤30 chars. */
export function parseTags(input: string): string[] {
  const out: string[] = [];
  for (const t of input.split(",")) {
    const tag = t.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 30);
    if (tag && !out.includes(tag)) out.push(tag);
  }
  return out.slice(0, 20);
}

/** PostgREST `or` filter for free-text search over name, file name, description and tags. */
export function searchFilter(q: string): string | null {
  const term = q.replace(/[,()*%\\"{}:]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  if (!term) return null;
  return [`name.ilike.*${term}*`, `file_name.ilike.*${term}*`, `description.ilike.*${term}*`, `tags.cs.{"${term.toLowerCase()}"}`].join(",");
}

export const formatBytes = (n: number | null) =>
  n == null ? "" : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;

/** Which manual status moves to offer. Task-linked assets follow their task: only publish/archive/restore. */
export function statusMoves(a: { status: string; task_id: string | null }, curator: boolean): string[] {
  if (a.status === "archived") return ["restore"];
  const moves: string[] = [];
  if (!a.task_id) {
    if (a.status === "draft") moves.push("under_review");
    if (curator && (a.status === "draft" || a.status === "under_review")) moves.push("approved");
    if (a.status === "approved" || a.status === "under_review") moves.push("draft");
  }
  if (curator && a.status === "approved") moves.push("published");
  moves.push("archived");
  return moves;
}
