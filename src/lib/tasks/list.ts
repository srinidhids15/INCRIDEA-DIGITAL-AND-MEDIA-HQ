import { dueBucket, type DueBucket } from "./dates.ts";
import { priorityRank, type TaskPriority, type TaskStatus } from "./workflow.ts";

export type TaskListParams = {
  q?: string;
  scope?: string; // all | mine | review
  committee?: string;
  team?: string;
  status?: string; // a status, "open" (default: everything but cancelled) or "all"
  priority?: string;
  due?: string; // a DueBucket
  sort?: string; // due | priority | updated | title
  page?: string;
};

type Listable = {
  id: string;
  title: string;
  committee_id: string;
  team_id: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  due_at: string | null;
  completed_at: string | null;
  approved_at: string | null;
  updated_at: string;
  assignees: { membership_id: string }[];
};

export const TASK_PAGE_SIZE = 25;

export function filterTasks<T extends Listable>(
  tasks: T[],
  p: TaskListParams,
  ctx: { mine: Set<string>; reviewable: (t: T) => boolean; names: (t: T) => string; now?: Date; pageSize?: number },
) {
  const now = ctx.now ?? new Date();
  const q = p.q?.trim().toLowerCase();
  const status = p.status || "open";
  let rows = tasks.filter(
    (t) =>
      (p.scope !== "mine" || t.assignees.some((a) => ctx.mine.has(a.membership_id))) &&
      (p.scope !== "review" || ((t.status === "submitted" || t.status === "under_review") && ctx.reviewable(t))) &&
      (!p.committee || t.committee_id === p.committee) &&
      (!p.team || t.team_id === p.team) &&
      (status === "all" || (status === "open" ? t.status !== "cancelled" : t.status === status)) &&
      (!p.priority || t.priority === p.priority) &&
      (!p.due || dueBucket(t, now) === (p.due as DueBucket)) &&
      (!q || `${t.title} ${ctx.names(t)}`.toLowerCase().includes(q)),
  );
  const due = (t: T) => (t.due_at ? Date.parse(t.due_at) : Infinity);
  const sorters: Record<string, (a: T, b: T) => number> = {
    due: (a, b) => due(a) - due(b) || priorityRank(b.priority) - priorityRank(a.priority),
    priority: (a, b) => priorityRank(b.priority) - priorityRank(a.priority) || due(a) - due(b),
    updated: (a, b) => b.updated_at.localeCompare(a.updated_at),
    title: (a, b) => a.title.localeCompare(b.title),
  };
  rows = [...rows].sort(sorters[p.sort ?? "due"] ?? sorters.due);
  const size = ctx.pageSize ?? TASK_PAGE_SIZE;
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const page = Math.min(pages, Math.max(1, Number(p.page) || 1));
  return { all: rows, rows: rows.slice((page - 1) * size, page * size), total: rows.length, page, pages };
}
