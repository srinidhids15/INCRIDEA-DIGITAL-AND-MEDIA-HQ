// Cross-committee support requests: labels and the lifecycle, mirrored from SQL set_request_status()
// (a unit test pins the two together). The database enforces it; this only decides which buttons show.

export const REQUEST_STATUSES = [
  { value: "draft", label: "Draft" },
  { value: "submitted", label: "Submitted" },
  { value: "under_review", label: "Under review" },
  { value: "accepted", label: "Accepted" },
  { value: "partially_accepted", label: "Partially accepted" },
  { value: "rejected", label: "Rejected" },
  { value: "in_progress", label: "In progress" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number]["value"];
export const requestStatusLabel = (s: string) => REQUEST_STATUSES.find((x) => x.value === s)?.label ?? s;

/** Waiting on someone: counts for dashboards ("outstanding"). */
export const OPEN_REQUEST: RequestStatus[] = ["submitted", "under_review", "accepted", "partially_accepted", "in_progress"];
/** The receiving side can staff and link tasks in these. */
export const STAFFABLE: RequestStatus[] = ["accepted", "partially_accepted", "in_progress"];

const OWNER_MOVES: Partial<Record<RequestStatus, RequestStatus[]>> = {
  draft: ["submitted", "cancelled"],
  submitted: ["cancelled"],
  under_review: ["cancelled"],
  accepted: ["cancelled"],
  partially_accepted: ["cancelled"],
};
const HANDLER_MOVES: Partial<Record<RequestStatus, RequestStatus[]>> = {
  submitted: ["under_review", "accepted", "partially_accepted", "rejected"],
  under_review: ["accepted", "partially_accepted", "rejected"],
  accepted: ["in_progress", "completed"],
  partially_accepted: ["in_progress", "completed"],
  in_progress: ["completed"],
};

/** Statuses this person may move the request to, by side. */
export function requestMoves(status: RequestStatus, side: { owner: boolean; handler: boolean }): RequestStatus[] {
  const out = new Set<RequestStatus>();
  if (side.owner) for (const s of OWNER_MOVES[status] ?? []) out.add(s);
  if (side.handler && status !== "draft") for (const s of HANDLER_MOVES[status] ?? []) out.add(s);
  return [...out];
}
/** These need a note (rejection reason / what's covered). */
export const needsNote = (s: RequestStatus) => s === "rejected" || s === "partially_accepted";

export const MOVE_LABEL: Record<RequestStatus, string> = {
  draft: "Draft", submitted: "Submit", under_review: "Start review", accepted: "Accept", partially_accepted: "Accept partly",
  rejected: "Reject", in_progress: "Mark in progress", completed: "Mark completed", cancelled: "Cancel request",
};
