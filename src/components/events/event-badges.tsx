import { AlertTriangleIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { deliverableState, dutyStatusLabel, eventStatusLabel, type EventStatus } from "@/lib/events/constants";

// Same restrained palette as tasks: grey waiting, blue moving, amber attention, green done.
const EVENT_TONE: Record<EventStatus, string> = {
  draft: "text-muted-foreground border-dashed",
  planning: "text-muted-foreground",
  scheduled: "border-sky-600/30 text-sky-700 dark:text-sky-400",
  ongoing: "border-amber-600/30 text-amber-700 dark:text-amber-400",
  completed: "border-emerald-600/30 text-emerald-700 dark:text-emerald-400",
  cancelled: "text-muted-foreground line-through",
};
export function EventStatusBadge({ status, className }: { status: EventStatus; className?: string }) {
  return (
    <Badge variant="outline" className={cn(EVENT_TONE[status], className)}>
      {eventStatusLabel(status)}
    </Badge>
  );
}

const DUTY_TONE: Record<string, string> = {
  assigned: "text-muted-foreground",
  confirmed: "border-emerald-600/30 text-emerald-700 dark:text-emerald-400",
  change_requested: "border-amber-600/30 text-amber-700 dark:text-amber-400",
  completed: "border-emerald-600/30 text-emerald-700 dark:text-emerald-400",
  cancelled: "text-muted-foreground line-through",
};
export function DutyStatusBadge({ status }: { status: string }) {
  return (
    <Badge variant="outline" className={DUTY_TONE[status]}>
      {dutyStatusLabel(status)}
    </Badge>
  );
}

const DELIVERABLE_TONE = {
  idle: "text-muted-foreground",
  active: "border-sky-600/30 text-sky-700 dark:text-sky-400",
  review: "border-amber-600/30 text-amber-700 dark:text-amber-400",
  warn: "border-amber-600/30 text-amber-700 dark:text-amber-400",
  done: "border-emerald-600/30 text-emerald-700 dark:text-emerald-400",
} as const;
export function DeliverableBadge({ task, outputUrl }: { task: { status: string } | null | undefined; outputUrl?: string | null }) {
  const s = deliverableState(task, outputUrl);
  return (
    <Badge variant="outline" className={DELIVERABLE_TONE[s.tone]}>
      {s.label}
    </Badge>
  );
}

/** "3 / 5 filled" with a thin bar; amber when a mandatory role is open. */
export function CoverageMeter({ assigned, required, gaps, className }: { assigned: number; required: number; gaps: number; className?: string }) {
  if (required === 0) return <span className={cn("text-xs text-muted-foreground", className)}>No requirements</span>;
  const pct = Math.round((assigned / required) * 100);
  return (
    <span className={cn("inline-flex min-w-28 flex-col gap-1", className)}>
      <span className={cn("flex items-center gap-1 text-xs tabular-nums", gaps > 0 ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground")}>
        {gaps > 0 && <AlertTriangleIcon className="size-3" aria-hidden />}
        {assigned} / {required} filled
      </span>
      <span className="h-1 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
        <span className={cn("block h-full rounded-full", gaps > 0 ? "bg-amber-500" : "bg-emerald-600")} style={{ width: `${pct}%` }} />
      </span>
    </span>
  );
}
