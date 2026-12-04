import Link from "next/link";
import { AlertTriangleIcon, MapPinIcon } from "lucide-react";
import { CommitteeTag } from "@/components/people/badges";
import { DutyStatusBadge } from "@/components/events/event-badges";
import { formatDay, formatTime } from "@/lib/events/schedule";
import { cn } from "@/lib/utils";

export type DutyCardData = {
  id: string;
  person: string;
  responsibility: string;
  eventId: string;
  eventName: string;
  reporting_at: string | null;
  starts_at: string;
  ends_at: string;
  location: string | null;
  status: string;
  committee?: { short_name: string; color: string };
  lead?: string | null;
  clash?: boolean;
  showDay?: boolean;
};

/** One duty, phone-first: reporting time big, then who, what, where. */
export function DutyCard({ d, compact }: { d: DutyCardData; compact?: boolean }) {
  const report = d.reporting_at ?? d.starts_at;
  return (
    <div className={cn("rounded-xl border p-3", d.status === "cancelled" && "opacity-60", compact && "p-2")}>
      <div className="flex items-start justify-between gap-2">
        <p className={cn("font-semibold whitespace-nowrap tabular-nums", compact ? "text-sm" : "text-base")}>
          {d.showDay && <span className="mr-1 text-xs font-normal text-muted-foreground">{formatDay(report)}</span>}
          {formatTime(report)}
          {d.reporting_at && <span className="ml-1 text-xs font-normal text-muted-foreground">report</span>}
        </p>
        {!compact && <DutyStatusBadge status={d.status} />}
      </div>
      <p className={cn("font-medium", compact ? "text-sm break-words" : "truncate")}>{d.person}</p>
      <p className="mt-1 text-sm">{d.responsibility}</p>
      <Link href={`/events/${d.eventId}?tab=duties`} className="block truncate text-sm text-muted-foreground hover:underline">{d.eventName}</Link>
      <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
        <MapPinIcon className="size-3 shrink-0" />
        <span className="truncate">{d.location ?? "Venue TBD"} · {formatTime(d.starts_at)}–{formatTime(d.ends_at)}</span>
      </p>
      {(d.committee || d.lead || d.clash) && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {d.committee && <CommitteeTag name={d.committee.short_name} color={d.committee.color} />}
          {d.lead && <span>Lead: {d.lead}</span>}
          {d.clash && (
            <span className="flex items-center gap-1 text-amber-700 dark:text-amber-400"><AlertTriangleIcon className="size-3" /> overlaps</span>
          )}
        </div>
      )}
    </div>
  );
}
