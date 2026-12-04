import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { DownloadIcon, ExternalLinkIcon } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getEvents } from "@/lib/events/queries";
import { getAsset, getLibraryOptions, getUploadOptions } from "@/lib/assets/queries";
import { clearanceLabel, formatBytes, previewKind, statusMoves, visibilityLabel } from "@/lib/assets/assets";
import { activityLabel } from "@/lib/projects/projects";
import { formatDay, formatTime } from "@/lib/events/schedule";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CommitteeTag } from "@/components/people/badges";
import { TaskStatusBadge } from "@/components/tasks/task-badges";
import { AssetStatusBadge, AssetThumb } from "@/components/assets/asset-grid";
import { AddLink, DeleteAssetButton, EditAssetDialog, NewVersionDialog, StatusControls, UnlinkButton } from "@/components/assets/asset-ui";
import type { TaskStatus } from "@/lib/tasks/workflow";

export const metadata: Metadata = { title: "Asset" };
export const instant = false;

const when = (iso: string) => `${formatDay(iso)} · ${formatTime(iso)}`;

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-medium">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export default async function AssetPage({ params }: PageProps<"/assets/[id]">) {
  const { id } = await params;
  const session = await getSession();
  if (!session.edition) notFound();
  const detail = await getAsset(id);
  if (!detail) notFound();
  const { asset, versions, can } = detail;
  const current = versions[0];
  const kind = previewKind(asset);
  const curator = can.curate || session.profile.is_super_admin;
  const [opts, events, uploadOptions] = can.edit
    ? await Promise.all([getLibraryOptions(session.edition.id), getEvents(session.edition.id), getUploadOptions(session, session.edition.id)])
    : [null, [], null];
  const approved = asset.status === "approved" || asset.status === "published";

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-xs text-muted-foreground"><Link href="/assets" className="hover:underline">Asset Library</Link> / {asset.category?.group_name ?? "Uncategorised"}</p>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="min-w-0 text-xl font-semibold tracking-tight break-words">{asset.name}</h1>
          <AssetStatusBadge status={asset.status} />
          <Badge variant="outline">{clearanceLabel(asset.clearance)}</Badge>
          {asset.current_version > 0 && <span className="text-sm text-muted-foreground">v{asset.current_version}</span>}
        </div>
        {can.edit && (
          <div className="flex flex-wrap gap-2">
            {opts && uploadOptions && (
              <EditAssetDialog asset={asset} tasks={uploadOptions.tasks}
                categories={opts.categories.filter((c) => c.is_active || c.id === asset.category_id).map((c) => ({ value: c.id, label: `${c.group_name} · ${c.name}` }))} />
            )}
            {asset.status !== "archived" && (
              <NewVersionDialog assetId={asset.id} taskId={asset.task_id}
                submissions={detail.submissions.map((s) => ({ value: s.id, label: `Submission v${s.version} · ${formatDay(s.submitted_at)}` }))} />
            )}
            {session.profile.is_super_admin && asset.status === "archived" && <DeleteAssetButton assetId={asset.id} name={asset.name} />}
          </div>
        )}
        {can.edit && (
          <StatusControls assetId={asset.id} moves={statusMoves(asset, curator)} clearance={asset.clearance} curator={curator && asset.status !== "archived"} approved={approved} />
        )}
        {asset.task && (
          <p className="text-xs text-muted-foreground">Review status follows the task <Link href={`/tasks/${asset.task.id}`} className="underline-offset-4 hover:underline">{asset.task.title}</Link>.</p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {/* ── Preview ── */}
        <div className="space-y-3">
          <div className="overflow-hidden rounded-xl border bg-muted/30">
            {current?.previewUrl && kind === "image" ? (
              // eslint-disable-next-line @next/next/no-img-element -- signed storage URL
              <img src={current.previewUrl} alt={asset.name} className="mx-auto max-h-[70dvh] object-contain" />
            ) : current?.previewUrl && kind === "video" ? (
              <video src={current.previewUrl} controls preload="metadata" className="max-h-[70dvh] w-full" />
            ) : current?.previewUrl && kind === "audio" ? (
              <audio src={current.previewUrl} controls className="w-full p-4" />
            ) : current?.previewUrl && kind === "pdf" ? (
              <iframe src={current.previewUrl} title={asset.name} className="h-[70dvh] w-full" />
            ) : (
              <div className="aspect-video"><AssetThumb asset={{ ...asset, thumb: null }} /></div>
            )}
          </div>
          {current && (
            <div className="flex flex-wrap gap-2">
              {current.kind === "link" ? (
                <Button size="sm" nativeButton={false} render={<a href={current.url!} target="_blank" rel="noreferrer noopener" />}><ExternalLinkIcon /> Open link</Button>
              ) : current.downloadUrl && (
                <Button size="sm" nativeButton={false} render={<a href={current.downloadUrl} />}><DownloadIcon /> Download {formatBytes(current.size_bytes)}</Button>
              )}
            </div>
          )}
          {asset.description && <p className="text-sm whitespace-pre-wrap">{asset.description}</p>}
        </div>

        {/* ── Details, links, versions ── */}
        <div className="space-y-6">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-muted-foreground">Committee</dt>
            <dd>{asset.committee && <CommitteeTag name={asset.committee.short_name} color={asset.committee.color} />}</dd>
            <dt className="text-muted-foreground">Category</dt><dd>{asset.category ? `${asset.category.group_name} · ${asset.category.name}` : "—"}</dd>
            <dt className="text-muted-foreground">Visible to</dt><dd>{visibilityLabel(asset.visibility)}</dd>
            <dt className="text-muted-foreground">File</dt><dd className="break-all">{asset.file_kind === "link" ? "External link" : asset.file_name ?? "—"}</dd>
            <dt className="text-muted-foreground">Uploaded</dt><dd>{asset.uploader?.full_name ?? "—"} · {formatDay(asset.created_at)}</dd>
            {asset.task && (<><dt className="text-muted-foreground">Task</dt><dd className="flex flex-wrap items-center gap-1.5">{asset.task.title} <TaskStatusBadge status={asset.task.status as TaskStatus} /></dd></>)}
            <dt className="text-muted-foreground">Tags</dt>
            <dd className="flex flex-wrap gap-1">{asset.tags.length ? asset.tags.map((t) => <Link key={t} href={`/assets?q=${encodeURIComponent(t)}`}><Badge variant="secondary">{t}</Badge></Link>) : "—"}</dd>
          </dl>

          <Section title="Used in">
            {can.edit && opts && (
              <AddLink assetId={asset.id} targets={{
                project: opts.projects.filter((p) => !detail.links.some((l) => l.project?.id === p.id)).map((p) => ({ value: p.id, label: p.name })),
                event: events.filter((e) => !detail.links.some((l) => l.event?.id === e.id)).map((e) => ({ value: e.id, label: e.name })),
                collection: opts.collections.filter((c) => !detail.links.some((l) => l.collection?.id === c.id)).map((c) => ({ value: c.id, label: c.name })),
              }} />
            )}
            {detail.links.length === 0 ? <p className="text-sm text-muted-foreground">Not linked anywhere yet.</p> : (
              <ul className="divide-y rounded-xl border">
                {detail.links.map((l) => {
                  const [label, href, type] = l.project ? [l.project.name, `/projects/${l.project.id}?tab=assets`, "Project"]
                    : l.event ? [l.event.name, `/events/${l.event.id}`, "Event"]
                    : l.task ? [l.task.title, `/tasks/${l.task.id}`, "Task"]
                    : l.collection ? [l.collection.name, `/assets?collection=${l.collection.id}`, "Collection"] : ["Hidden", "", ""];
                  return (
                    <li key={l.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                      <span className="w-20 shrink-0 text-xs text-muted-foreground">{type}</span>
                      {href ? <Link href={href} className="min-w-0 flex-1 truncate hover:underline">{label}</Link> : <span className="flex-1 text-muted-foreground">{label}</span>}
                      {can.edit && <UnlinkButton linkId={l.id} label={label} />}
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>

          <Section title={`Version history · ${versions.length}`}>
            <ol className="divide-y rounded-xl border">
              {versions.map((v) => (
                <li key={v.id} className="space-y-0.5 px-3 py-2 text-sm">
                  <div className="flex items-center gap-2">
                    <span className="font-medium tabular-nums">v{v.version}</span>
                    <span className="min-w-0 flex-1 truncate text-muted-foreground">{v.kind === "link" ? "Link" : v.file_name} {v.size_bytes ? `· ${formatBytes(v.size_bytes)}` : ""}</span>
                    {v.downloadUrl && (
                      <a href={v.downloadUrl} target={v.kind === "link" ? "_blank" : undefined} rel="noreferrer noopener" className="text-xs underline-offset-4 hover:underline">
                        {v.kind === "link" ? "Open" : "Download"}
                      </a>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {v.uploader?.full_name ?? "—"} · {when(v.created_at)}
                    {v.task && <> · task: {v.task.title}</>}
                    {v.submission && <> · approval ref: submission v{v.submission.version}</>}
                  </p>
                  {v.note && <p className="text-xs">{v.note}</p>}
                </li>
              ))}
            </ol>
          </Section>

          <Section title="History">
            {detail.activity.length === 0 ? <p className="text-sm text-muted-foreground">Nothing yet.</p> : (
              <ol className="space-y-1 text-sm">
                {detail.activity.map((a) => (
                  <li key={a.id} className="flex flex-wrap gap-x-2">
                    <span><span className="font-medium">{a.actor?.full_name ?? "System"}</span> {activityLabel(a.action)}</span>
                    <span className="ml-auto text-xs text-muted-foreground">{when(a.created_at)}</span>
                  </li>
                ))}
              </ol>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}
