import Link from "next/link";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { access } from "@/lib/people/access";
import { getCommittees, getDirectory } from "@/lib/people/queries";
import { getEvents } from "@/lib/events/queries";
import { getLibraryOptions, getUploadOptions, searchAssets, type AssetParams } from "@/lib/assets/queries";
import { ASSET_MAX_MB, ASSET_STATUSES, clearanceLabel } from "@/lib/assets/assets";
import { formatDay } from "@/lib/events/schedule";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CommitteeTag } from "@/components/people/badges";
import { UrlFilters } from "@/components/events/url-filters";
import { AssetGrid, AssetStatusBadge, AssetThumb } from "@/components/assets/asset-grid";
import { UploadDialog } from "@/components/assets/upload-dialog";
import { CategoriesDialog, CollectionDialog } from "@/components/assets/asset-ui";

export const metadata: Metadata = { title: "Asset Library" };
export const instant = false;

export default async function AssetLibraryPage({ searchParams }: PageProps<"/assets">) {
  const session = await getSession();
  if (!session.edition) return <p className="text-sm text-muted-foreground">There is no active edition yet.</p>;
  const editionId = session.edition.id;
  const raw = await searchParams;
  const params = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as Record<string, string | undefined>;
  const can = access(session);
  const [result, opts, committees, events, people, uploadOptions] = await Promise.all([
    searchAssets(editionId, params as AssetParams),
    getLibraryOptions(editionId),
    getCommittees(editionId),
    getEvents(editionId),
    getDirectory(editionId),
    getUploadOptions(session, editionId),
  ]);
  const view = params.view === "list" ? "list" : "grid";
  const href = (page: number) => {
    const sp = new URLSearchParams(Object.entries({ ...params, page: String(page) }).filter(([, v]) => v) as [string, string][]);
    return `/assets?${sp}`;
  };
  const project = params.project && opts.projects.find((p) => p.id === params.project);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Asset Library</h1>
          <p className="text-sm text-muted-foreground">
            Photos, video, designs and exports from every committee. Files up to {ASSET_MAX_MB} MB; raw footage lives on Drive as links.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can.anyAtLeast("head") && <CategoriesDialog categories={opts.categories} />}
          {can.anyAtLeast("coordinator") && <CollectionDialog />}
          <UploadDialog options={uploadOptions} context={project ? { project_id: project.id } : {}} />
        </div>
      </div>

      <UrlFilters
        basePath="/assets"
        params={params}
        search="Search name, file, description or tag"
        views={{ key: "view", options: [{ value: "grid", label: "Grid", icon: "grid" }, { value: "list", label: "List", icon: "list" }] }}
        dates={{ from: "from", to: "to" }}
        selects={[
          { key: "category", placeholder: "Any category", options: opts.categories.map((c) => ({ value: c.id, label: `${c.group_name} · ${c.name}` })) },
          { key: "committee", placeholder: "Any committee", options: committees.map((c) => ({ value: c.id, label: c.name })) },
          { key: "collection", placeholder: "Any collection", options: opts.collections.map((c) => ({ value: c.id, label: c.name })) },
          { key: "project", placeholder: "Any project", options: opts.projects.map((p) => ({ value: p.id, label: p.name })) },
          { key: "event", placeholder: "Any event", options: events.map((e) => ({ value: e.id, label: e.name })) },
          { key: "uploader", placeholder: "Anyone", options: people.map((p) => ({ value: p.id, label: p.full_name ?? p.email })) },
          { key: "status", placeholder: "Not archived", options: [...ASSET_STATUSES, { value: "all", label: "All, incl. archived" }] },
          { key: "versions", placeholder: "Any version", options: [{ value: "multi", label: "Revised (v2+)" }] },
          { key: "sort", placeholder: "Newest", options: [{ value: "updated", label: "Recently updated" }, { value: "name", label: "Name A–Z" }] },
        ]}
      />

      <p className="text-sm text-muted-foreground" aria-live="polite">{result.total} {result.total === 1 ? "asset" : "assets"}</p>

      {result.assets.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Nothing matches. Try fewer filters.</p>
      ) : view === "grid" ? (
        <AssetGrid assets={result.assets} />
      ) : (
        <div className="relative overflow-x-auto rounded-xl border [contain:inline-size]">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Asset</TableHead>
                <TableHead className="hidden md:table-cell">Category</TableHead>
                <TableHead className="hidden sm:table-cell">Committee</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden lg:table-cell">Uploaded by</TableHead>
                <TableHead className="hidden md:table-cell">Updated</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.assets.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="max-w-72">
                    <Link href={`/assets/${a.id}`} className="flex items-center gap-2 hover:underline">
                      <span className="size-9 shrink-0 overflow-hidden rounded border bg-muted/40"><AssetThumb asset={a} className="[&_svg]:size-4" /></span>
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{a.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {a.file_kind === "link" ? "Link" : a.file_name} · v{a.current_version}{a.tags.length > 0 && ` · ${a.tags.join(", ")}`}
                        </span>
                      </span>
                    </Link>
                  </TableCell>
                  <TableCell className="hidden text-sm md:table-cell">{a.category?.name ?? "—"}</TableCell>
                  <TableCell className="hidden sm:table-cell">{a.committee && <CommitteeTag name={a.committee.short_name} color={a.committee.color} />}</TableCell>
                  <TableCell>
                    <AssetStatusBadge status={a.status} />
                    {a.clearance !== "internal" && <span className="block text-xs text-muted-foreground">{clearanceLabel(a.clearance)}</span>}
                  </TableCell>
                  <TableCell className="hidden text-sm lg:table-cell">{a.uploader?.full_name ?? "—"}</TableCell>
                  <TableCell className="hidden text-sm md:table-cell">{formatDay(a.updated_at)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {result.pages > 1 && (
        <nav className="flex items-center justify-between text-sm" aria-label="Pagination">
          <span className="text-muted-foreground">Page {result.page} of {result.pages}</span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" nativeButton={result.page <= 1} disabled={result.page <= 1} render={result.page > 1 ? <Link href={href(result.page - 1)} /> : undefined}>Previous</Button>
            <Button variant="outline" size="sm" nativeButton={result.page >= result.pages} disabled={result.page >= result.pages} render={result.page < result.pages ? <Link href={href(result.page + 1)} /> : undefined}>Next</Button>
          </div>
        </nav>
      )}
    </div>
  );
}
