// Labels for event enums. Categories, coverage roles and deliverable types are data (Event settings), not here.

export const EVENT_STATUSES = [
  { value: "draft", label: "Draft" },
  { value: "planning", label: "Planning" },
  { value: "scheduled", label: "Scheduled" },
  { value: "ongoing", label: "Ongoing" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number]["value"];
export const eventStatusLabel = (s: string) => EVENT_STATUSES.find((x) => x.value === s)?.label ?? s;

export const DUTY_STATUSES = [
  { value: "assigned", label: "Assigned" },
  { value: "confirmed", label: "Confirmed" },
  { value: "change_requested", label: "Change requested" },
  { value: "completed", label: "Done" },
  { value: "cancelled", label: "Cancelled" },
] as const;
export type DutyStatus = (typeof DUTY_STATUSES)[number]["value"];
export const dutyStatusLabel = (s: string) => DUTY_STATUSES.find((x) => x.value === s)?.label ?? s;

export const REQUEST_KINDS = [
  { value: "conflict", label: "Schedule conflict" },
  { value: "change", label: "Change needed" },
  { value: "cannot_attend", label: "Can't attend" },
] as const;

export const CONTENT_PHASES = [
  { value: "before", label: "Before event" },
  { value: "start", label: "Event start" },
  { value: "during", label: "During event" },
  { value: "main", label: "Main activity" },
  { value: "after", label: "After event" },
  { value: "final", label: "Final stage" },
] as const;
export const CONTENT_STATUSES = [
  { value: "planned", label: "Planned" },
  { value: "in_progress", label: "In progress" },
  { value: "ready", label: "Ready" },
  { value: "published", label: "Published" },
  { value: "skipped", label: "Skipped" },
] as const;

export const EQUIPMENT_SOURCES = [
  { value: "member", label: "Member's own" },
  { value: "college", label: "College" },
  { value: "rental", label: "Rental" },
  { value: "other", label: "Other" },
] as const;
export const EQUIPMENT_STATUSES = [
  { value: "requested", label: "Requested" },
  { value: "confirmed", label: "Confirmed" },
  { value: "unavailable", label: "Unavailable" },
  { value: "returned", label: "Returned" },
] as const;

/** Which planner sections a committee's tab shows, by committee slug. Committees not listed get the common ones. */
export const PLANNER_SECTIONS: Record<string, { content?: boolean; equipment?: boolean; creativeColumns?: boolean }> = {
  smc: { content: true },
  media: { equipment: true },
  digital: { creativeColumns: true },
};

/** A deliverable's state comes from its task (the source of truth), or from a delivered link when there's no task. */
export function deliverableState(task: { status: string } | null | undefined, outputUrl?: string | null) {
  if (!task) return outputUrl ? ({ label: "Delivered", tone: "done" } as const) : ({ label: "No task yet", tone: "idle" } as const);
  switch (task.status) {
    case "completed":
    case "approved":
      return { label: "Approved", tone: "done" } as const;
    case "submitted":
    case "under_review":
      return { label: "Submitted for review", tone: "review" } as const;
    case "revision_required":
      return { label: "Revision required", tone: "warn" } as const;
    case "cancelled":
      return { label: "Cancelled", tone: "idle" } as const;
    case "backlog":
      return { label: "Not started", tone: "idle" } as const;
    default:
      return { label: "In progress", tone: "active" } as const;
  }
}
export const isDeliverableDone = (task: { status: string } | null | undefined, outputUrl?: string | null) =>
  deliverableState(task, outputUrl).tone === "done";
