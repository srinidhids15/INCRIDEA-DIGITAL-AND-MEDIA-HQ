import Link from "next/link";
import type { Metadata } from "next";
import { DownloadIcon, ExternalLinkIcon } from "lucide-react";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { BRAND_SECTIONS, brandKindLabel } from "@/lib/brand/brand";
import { formatDate } from "@/lib/tasks/dates";
import { Logo } from "@/components/logo";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BrandDialog, BrandStatusButtons } from "@/components/brand/brand-ui";

export const metadata: Metadata = { title: "Brand Kit" };
export const instant = false;

export default async function BrandPage({ searchParams }: PageProps<"/brand">) {
  const session = await getSession();
  const sp = await searchParams;
  const supabase = await createClient();
  const [{ data: canManage }, res] = await Promise.all([
    supabase.rpc("can_manage_brand"),
    supabase.from("brand_resources").select("id, kind, title, body, value, url, storage_path, file_name, status, version, sort_order, published_at, updated_at").order("sort_order").order("title"),
  ]);
  if (res.error) throw res.error;
  const showArchived = canManage && sp.archived === "1";
  const rows = res.data.filter((r) => showArchived || r.status !== "archived");
  const paths = rows.map((r) => r.storage_path).filter((p): p is string => !!p);
  const signed = paths.length ? (await supabase.storage.from("brand").createSignedUrls(paths, 3600, { download: true })).data ?? [] : [];
  const fileUrl = new Map(signed.map((s, i) => [paths[i]!, s.signedUrl]));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Brand Kit</h1>
          <p className="text-sm text-muted-foreground">Approved Incridea branding in one place. Use these, not copies from old chats.</p>
        </div>
        {canManage && (
          <div className="flex items-center gap-2">
            <Link href={showArchived ? "/brand" : "/brand?archived=1"} className="text-sm text-muted-foreground hover:text-foreground hover:underline">
              {showArchived ? "Hide archived" : "Show archived"}
            </Link>
            <BrandDialog />
          </div>
        )}
      </div>

      <Card size="sm">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Official logo</CardTitle>
          <a href="/brand/incridea-logo.png" download className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><DownloadIcon className="size-4" /> PNG</a>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex h-36 items-center justify-center rounded-lg border bg-white"><Logo height={80} className="dark:bg-transparent dark:p-0" /></div>
            <div className="flex h-36 flex-col items-center justify-center gap-2 rounded-lg border bg-neutral-900">
              <Logo height={64} className="rounded-md bg-white p-1.5" />
              <span className="text-xs text-neutral-400">On dark backgrounds the app places it on a white panel</span>
            </div>
          </div>
          <div className="text-sm text-muted-foreground">
            <p className="font-medium text-foreground">From the official logo file</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              <li>2480 × 997 px PNG with a transparent background (about 2.5 : 1).</li>
              <li>Black (#000000) script wordmark with a thin white outline, on a black bar carrying the tagline &ldquo;INNOVATE.CREATE.IDEATE&rdquo;.</li>
              <li>Always scale by height with the width following, so it is never stretched, cropped or recoloured.</li>
            </ul>
            <p className="mt-2 text-xs">These are facts about the file, not official guidelines. Official rules appear under Guidelines once an authorised admin publishes them.</p>
          </div>
        </CardContent>
      </Card>

      {BRAND_SECTIONS.map((section) => {
        const items = rows.filter((r) => section.kinds.includes(r.kind as never));
        return (
          <section key={section.title} className="space-y-2">
            <h2 className="text-sm font-medium">{section.title}</h2>
            {items.length === 0 ? (
              <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">{section.empty}</p>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2">
                {items.map((r) => (
                  <li key={r.id} className="rounded-xl border p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        {r.kind === "colour" && r.value && <span className="size-8 shrink-0 rounded-md border" style={{ backgroundColor: r.value }} aria-hidden />}
                        <div className="min-w-0">
                          <p className="truncate font-medium">{r.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {brandKindLabel(r.kind)}{r.value ? ` · ${r.value}` : ""} · v{r.version}
                            {r.published_at ? ` · published ${formatDate(r.published_at)}` : ""}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {r.status !== "published" && <Badge variant="outline" className="text-muted-foreground">{r.status === "draft" ? "Draft" : "Archived"}</Badge>}
                        {canManage && <BrandDialog resource={r} />}
                        {canManage && <BrandStatusButtons id={r.id} status={r.status} canDelete={session.profile.is_super_admin} />}
                      </div>
                    </div>
                    {r.body && <p className="mt-2 text-sm whitespace-pre-wrap">{r.body}</p>}
                    <div className="mt-2 flex flex-wrap gap-3 text-sm">
                      {r.storage_path && fileUrl.get(r.storage_path) && (
                        <a href={fileUrl.get(r.storage_path)!} className="inline-flex items-center gap-1 hover:underline"><DownloadIcon className="size-4" /> {r.file_name ?? "Download"}</a>
                      )}
                      {r.url && <a href={r.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:underline"><ExternalLinkIcon className="size-4" /> Open link</a>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
      <p className="text-xs text-muted-foreground">
        Managed by the Super Admin and the Digital head. Working files and event creatives live in the <Link href="/assets" className="underline">Asset Library</Link>.
      </p>
    </div>
  );
}
