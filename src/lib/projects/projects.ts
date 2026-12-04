// Pure helpers for project workspaces (Phase 5).

export const PROJECT_STATUSES = [
  { value: "planning", label: "Planning" },
  { value: "active", label: "Active" },
  { value: "on_hold", label: "On hold" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
] as const;
export const PROJECT_ROLES = [
  { value: "owner", label: "Owner" },
  { value: "contributor", label: "Contributor" },
  { value: "viewer", label: "Viewer" },
] as const;
export const projectStatusLabel = (s: string) => PROJECT_STATUSES.find((x) => x.value === s)?.label ?? s;
export const projectRoleLabel = (s: string) => PROJECT_ROLES.find((x) => x.value === s)?.label ?? s;

/** Linked-task progress: completed/approved count as done, cancelled tasks don't count. */
export function progress(tasks: { status: string }[]) {
  const live = tasks.filter((t) => t.status !== "cancelled");
  const done = live.filter((t) => t.status === "completed" || t.status === "approved").length;
  return { done, total: live.length, pct: live.length ? Math.round((done / live.length) * 100) : 0 };
}

/** People named as "@Full Name" in a post. Longest names first so "@Rao" never steals "@Ananya Rao". */
export function findMentions(body: string, people: { id: string; name: string }[]): string[] {
  let text = body.toLowerCase();
  const ids: string[] = [];
  for (const p of [...people].sort((a, b) => b.name.length - a.name.length)) {
    const tag = `@${p.name.toLowerCase()}`;
    if (!p.name || !text.includes(tag)) continue;
    text = text.replaceAll(tag, " "); // consumed: "@Ananya" can't also match inside "@Ananya Rao"
    if (!ids.includes(p.id)) ids.push(p.id);
  }
  return ids;
}

/** Only http(s) links, one per line, at most 10. */
export const parseLinks = (input: string) =>
  [...new Set(input.split(/\s+/).map((s) => s.trim()).filter((s) => /^https?:\/\/\S+$/.test(s) && s.length <= 500))].slice(0, 10);

const ACTIONS: Record<string, string> = {
  project_created: "created the project",
  project_status: "changed the status",
  committee_invited: "invited a committee",
  committee_joined: "joined with a committee",
  committee_removed: "removed a committee",
  member_added: "added a member",
  member_role: "changed a member's role",
  member_removed: "removed a member",
  task_linked: "linked a task",
  event_linked: "linked an event",
  update_posted: "posted an update",
  announcement_posted: "posted an announcement",
  asset_created: "uploaded the asset",
  asset_edited: "edited details",
  version_added: "added a new version",
  asset_status: "changed review status",
  asset_archived: "archived it",
  asset_restored: "restored it",
  asset_linked: "linked an asset",
  asset_unlinked: "unlinked an asset",
  request_submitted: "submitted the request",
  request_under_review: "started reviewing it",
  request_accepted: "accepted it",
  request_partially_accepted: "accepted part of it",
  request_rejected: "rejected it",
  request_in_progress: "marked it in progress",
  request_completed: "marked it completed",
  request_cancelled: "cancelled it",
  request_member_added: "assigned a member",
  request_member_removed: "removed a member",
  request_task_linked: "linked a task",
  request_task_unlinked: "unlinked a task",
};
export const activityLabel = (action: string) => ACTIONS[action] ?? action.replace(/_/g, " ");
