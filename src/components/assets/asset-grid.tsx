import Link from "next/link";
import { FileIcon, FileTextIcon, LinkIcon, MusicIcon, VideoIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { CommitteeTag } from "@/components/people/badges";
import { assetStatusLabel, clearanceLabel, previewKind } from "@/lib/assets/assets";

export type GridAsset = {
  id: string; name: string; status: string; clearance: string; file_kind: string | null; mime_type: string | null;
  current_version: number; thumb: string | null; committee: { short_name: string; color: string } | null;
};

export function AssetStatusBadge({ status }: { status: string }) {
  return (
    <Badge variant={status === "approved" || status === "published" ? "default" : status === "archived" ? "outline" : "secondary"}>
      {assetStatusLabel(status)}
    </Badge>
  );
}

const ICON = { link: LinkIcon, video: VideoIcon, audio: MusicIcon, pdf: FileTextIcon, file: FileIcon, image: FileIcon } as const;

/** Thumbnail for a file or link (images and videos use short-lived signed URLs). */
export function AssetThumb({ asset, className = "" }: { asset: Pick<GridAsset, "name" | "file_kind" | "mime_type" | "thumb">; className?: string }) {
  const kind = previewKind(asset);
  if (asset.thumb && kind === "image") {
    // eslint-disable-next-line @next/next/no-img-element -- signed storage URL
    return <img src={asset.thumb} alt="" loading="lazy" className={`size-full object-cover ${className}`} />;
  }
  if (asset.thumb && kind === "video") return <video src={`${asset.thumb}#t=0.5`} preload="metadata" muted className={`size-full object-cover ${className}`} aria-hidden />;
  const Icon = ICON[kind];
  return <div className={`flex size-full items-center justify-center text-muted-foreground ${className}`}><Icon className="size-8" /></div>;
}

export function AssetGrid({ assets }: { assets: GridAsset[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
      {assets.map((a) => (
        <li key={a.id} className="min-w-0">
          <Link href={`/assets/${a.id}`} className="group block space-y-1.5">
            <div className="aspect-square overflow-hidden rounded-lg border bg-muted/40 group-hover:border-foreground/40">
              <AssetThumb asset={a} />
            </div>
            <p className="truncate text-sm font-medium group-hover:underline">{a.name}</p>
            <div className="flex flex-wrap items-center gap-1">
              <AssetStatusBadge status={a.status} />
              {a.committee && <CommitteeTag name={a.committee.short_name} color={a.committee.color} />}
              {a.current_version > 1 && <span className="text-xs text-muted-foreground">v{a.current_version}</span>}
            </div>
            {a.clearance !== "internal" && <p className="truncate text-xs text-muted-foreground">{clearanceLabel(a.clearance)}</p>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
