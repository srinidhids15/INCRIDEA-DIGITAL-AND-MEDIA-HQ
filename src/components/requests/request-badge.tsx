import { Badge } from "@/components/ui/badge";
import { requestStatusLabel } from "@/lib/requests/requests";

const TONE: Record<string, string> = {
  draft: "text-muted-foreground",
  submitted: "border-sky-600/30 text-sky-700 dark:text-sky-400",
  under_review: "border-amber-600/30 text-amber-700 dark:text-amber-400",
  accepted: "border-emerald-600/30 text-emerald-700 dark:text-emerald-400",
  partially_accepted: "border-emerald-600/30 text-emerald-700 dark:text-emerald-400",
  in_progress: "border-sky-600/30 text-sky-700 dark:text-sky-400",
  completed: "border-emerald-600/30 text-emerald-700 dark:text-emerald-400",
  rejected: "border-destructive/30 text-destructive",
  cancelled: "text-muted-foreground line-through",
};

export function RequestStatusBadge({ status }: { status: string }) {
  return <Badge variant="outline" className={TONE[status]}>{requestStatusLabel(status)}</Badge>;
}
