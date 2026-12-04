import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { priorityLabel, statusLabel, type TaskPriority, type TaskStatus } from "@/lib/tasks/workflow";
import { BUCKET_LABEL, dueBucket, formatDue, type DueBucket } from "@/lib/tasks/dates";
import { WORKLOAD_LABEL, type WorkloadLevel } from "@/lib/tasks/workload";

// Few colours on purpose: grey for waiting, blue for moving, amber for needs attention, green for done, red for blocked.
const STATUS_TONE: Record<TaskStatus, string> = {
  backlog: "text-muted-foreground",
  assigned: "text-muted-foreground",
  accepted: "border-sky-600/30 text-sky-700 dark:text-sky-400",
  in_progress: "border-sky-600/30 text-sky-700 dark:text-sky-400",
  blocked: "border-destructive/30 text-destructive",
  submitted: "border-amber-600/30 text-amber-700 dark:text-amber-400",
  under_review: "border-amber-600/30 text-amber-700 dark:text-amber-400",
  revision_required: "border-amber-600/30 text-amber-700 dark:text-amber-400",
  approved: "border-emerald-600/30 text-emerald-700 dark:text-emerald-400",
  completed: "border-emerald-600/30 text-emerald-700 dark:text-emerald-400",
  cancelled: "text-muted-foreground line-through",
};

export function TaskStatusBadge({ status, className }: { status: TaskStatus; className?: string }) {
  return (
    <Badge variant="outline" className={cn(STATUS_TONE[status], className)}>
      {statusLabel(status)}
    </Badge>
  );
}

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  if (priority === "normal") return <span className="text-xs text-muted-foreground">Normal</span>;
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs", priority === "low" && "text-muted-foreground")}>
      <span
        aria-hidden
        className={cn("size-1.5 rounded-full", priority === "urgent" ? "bg-destructive" : priority === "high" ? "bg-amber-500" : "bg-muted-foreground/40")}
      />
      {priorityLabel(priority)}
    </span>
  );
}

const BUCKET_TONE: Partial<Record<DueBucket, string>> = {
  overdue: "text-destructive font-medium",
  today: "text-amber-700 dark:text-amber-400",
  late: "text-amber-700 dark:text-amber-400",
};

export function DueLabel({ task, now }: { task: { due_at: string | null; status: string; completed_at?: string | null; approved_at?: string | null }; now?: Date }) {
  const bucket = dueBucket(task, now);
  if (!task.due_at) return <span className="text-muted-foreground">—</span>;
  return (
    <span className={cn("whitespace-nowrap", BUCKET_TONE[bucket])} title={BUCKET_LABEL[bucket]}>
      {bucket === "overdue" && <span className="sr-only">Overdue: </span>}
      {formatDue(task.due_at, now)}
      {(bucket === "overdue" || bucket === "late") && <span className="ml-1 text-xs">· {bucket === "overdue" ? "overdue" : "late"}</span>}
    </span>
  );
}

const WORKLOAD_TONE: Record<WorkloadLevel, string> = {
  available: "border-emerald-600/30 text-emerald-700 dark:text-emerald-400",
  normal: "text-muted-foreground",
  high: "border-amber-600/30 text-amber-700 dark:text-amber-400",
  overloaded: "border-destructive/30 text-destructive",
};
export function WorkloadBadge({ level, count }: { level: WorkloadLevel; count?: number }) {
  return (
    <Badge variant="outline" className={cn("font-normal", WORKLOAD_TONE[level])} title={WORKLOAD_LABEL[level]}>
      {count !== undefined && <span className="tabular-nums">{count} · </span>}
      {WORKLOAD_LABEL[level]}
    </Badge>
  );
}
