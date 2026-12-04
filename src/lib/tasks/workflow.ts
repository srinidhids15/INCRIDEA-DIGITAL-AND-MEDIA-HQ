import type { Database } from "@/lib/database.types";

export type TaskStatus = Database["public"]["Enums"]["task_status"];
export type TaskPriority = Database["public"]["Enums"]["task_priority"];

export const STATUSES: { value: TaskStatus; label: string }[] = [
  { value: "backlog", label: "Backlog" },
  { value: "assigned", label: "Assigned" },
  { value: "accepted", label: "Accepted" },
  { value: "in_progress", label: "In Progress" },
  { value: "blocked", label: "Blocked" },
  { value: "submitted", label: "Submitted for Review" },
  { value: "under_review", label: "Under Review" },
  { value: "revision_required", label: "Revision Required" },
  { value: "approved", label: "Approved" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];
export const statusLabel = (s: TaskStatus) => STATUSES.find((x) => x.value === s)!.label;

export const PRIORITIES: { value: TaskPriority; label: string }[] = [
  { value: "urgent", label: "Urgent" },
  { value: "high", label: "High" },
  { value: "normal", label: "Normal" },
  { value: "low", label: "Low" },
];
export const priorityLabel = (p: TaskPriority) => PRIORITIES.find((x) => x.value === p)!.label;
export const priorityRank = (p: TaskPriority) => 4 - PRIORITIES.findIndex((x) => x.value === p); // urgent 4 … low 1

/** Someone is working on it (counts toward workload, gets deadline reminders). */
export const ACTIVE: TaskStatus[] = ["assigned", "accepted", "in_progress", "blocked", "submitted", "under_review", "revision_required"];
export const isActive = (s: TaskStatus) => ACTIVE.includes(s);
export const isClosed = (s: TaskStatus) => s === "completed" || s === "cancelled";
/** Broad bucket answering "pending, ongoing, delayed or completed?" (delayed = overdue, see dates.ts). */
export const phase = (s: TaskStatus) =>
  s === "backlog" || s === "assigned" ? "pending" : s === "approved" || s === "completed" ? "done" : s === "cancelled" ? "cancelled" : "ongoing";

type Who = "assignee" | "manager" | "reviewer" | "either";
/**
 * UI copy of public.task_transition_allowed (the database is the authority; keep the two in sync).
 * submitted / approved / revision_required are reached only through the submit and review forms.
 */
export const TRANSITIONS: [TaskStatus, TaskStatus, Who][] = [
  ["backlog", "assigned", "manager"],
  ["assigned", "accepted", "assignee"],
  ["accepted", "in_progress", "either"],
  ["accepted", "blocked", "either"],
  ["in_progress", "blocked", "either"],
  ["revision_required", "blocked", "either"],
  ["blocked", "in_progress", "either"],
  ["revision_required", "in_progress", "either"],
  ["submitted", "under_review", "reviewer"],
  ["approved", "completed", "manager"],
  ["cancelled", "backlog", "manager"],
];

export type Actor = { assignee: boolean; manager: boolean; reviewer: boolean };

export function canMove(from: TaskStatus, to: TaskStatus, who: Actor) {
  if (to === "cancelled") return who.manager && !isClosed(from);
  return TRANSITIONS.some(
    ([f, t, w]) =>
      f === from &&
      t === to &&
      (w === "assignee" ? who.assignee : w === "manager" ? who.manager : w === "reviewer" ? who.reviewer : who.assignee || who.manager),
  );
}

export const allowedMoves = (from: TaskStatus, who: Actor) => STATUSES.map((s) => s.value).filter((to) => canMove(from, to, who));

/** Button wording for a move on the task page. */
export const MOVE_LABEL: Partial<Record<TaskStatus, string>> = {
  assigned: "Mark assigned",
  accepted: "Accept",
  in_progress: "Start work",
  blocked: "Mark blocked",
  under_review: "Start review",
  completed: "Mark completed",
  cancelled: "Cancel task",
  backlog: "Reopen",
};

/** Kanban columns (cancelled tasks are only in the table view). */
export const BOARD_COLUMNS: TaskStatus[] = [
  "backlog", "assigned", "accepted", "in_progress", "blocked", "submitted", "under_review", "revision_required", "approved", "completed",
];
