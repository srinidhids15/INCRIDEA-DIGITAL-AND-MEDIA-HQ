import { createClient } from "@/lib/supabase/server";
import { fetchAll, getCommittees, getDirectory, getTaxonomy, getTeams } from "@/lib/people/queries";
import { getDeliverables, getDuties, getEvents } from "@/lib/events/queries";
import { getTasks, membershipIndex } from "@/lib/tasks/queries";
import { listRequests } from "@/lib/requests/queries";
import { requestStatusLabel } from "@/lib/requests/requests";
import { ROLE_LABEL } from "@/lib/people/constants";
import type { AnalyticsScope } from "@/lib/analytics/filters";
import { istStamp, type Cell } from "./csv";

export const REPORTS = [
  { value: "directory", label: "Member directory" },
  { value: "membership", label: "Committee membership" },
  { value: "skills", label: "Member skills" },
  { value: "teams", label: "Team allocation" },
  { value: "task_completion", label: "Task completion" },
  { value: "overdue", label: "Overdue tasks" },
  { value: "workload", label: "Workload distribution" },
  { value: "coverage", label: "Event coverage" },
  { value: "duties", label: "Duty assignments" },
  { value: "deliverables", label: "Event deliverables" },
  { value: "requests", label: "Cross-committee requests" },
  { value: "projects", label: "Project progress" },
  { value: "assets", label: "Asset library" },
  { value: "contributions", label: "Member contributions" },
] as const;
export type ReportType = (typeof REPORTS)[number]["value"];
export type Report = { title: string; columns: string[]; rows: Cell[][] };

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : "");
const inRange = (iso: string | null | undefined, s: AnalyticsScope) =>
  !iso ? !s.fromIso && !s.toIso : (!s.fromIso || iso >= s.fromIso) && (!s.toIso || iso < s.toIso);

/**
 * Builds one report as the signed-in user: every query passes RLS, then rows are limited to the committees
 * the caller runs (Super Admin: all). Phone numbers are never included. The page and the CSV export share this,
 * so both always show the same rows.
 */
export async function buildReport(type: ReportType, s: AnalyticsScope): Promise<Report> {
  const edition = s.edition!;
  const supabase = await createClient();
  const title = REPORTS.find((r) => r.value === type)!.label;
  const [committees, teams] = await Promise.all([getCommittees(edition), getTeams(edition)]);
  const cName = new Map(committees.map((c) => [c.id, c.name]));
  const tName = new Map(teams.map((t) => [t.id, t.name]));
  const ok = (committeeId: string) => s.allowed(committeeId) && (!s.committee || committeeId === s.committee);
  const people = await getDirectory(edition);
  const byMembership = membershipIndex(people);
  const who = (mid: string | null | undefined) => {
    const p = mid ? byMembership.get(mid)?.person : undefined;
    return p ? (p.full_name ?? p.email) : "";
  };
  const memberships = people.flatMap((p) => p.memberships.map((m) => ({ p, m })))
    .filter(({ m }) => ok(m.committee_id) && (!s.team || m.team_ids.includes(s.team)))
    .sort((a, b) => (a.p.full_name ?? a.p.email).localeCompare(b.p.full_name ?? b.p.email));

  switch (type) {
    case "directory": {
      const seen = new Set<string>();
      return {
        title,
        columns: ["Name", "Email", "Department", "Year", "Committees"],
        rows: memberships.filter(({ p }) => !seen.has(p.id) && seen.add(p.id)).map(({ p }) => [
          p.full_name, p.email, p.department, p.year_of_study,
          p.memberships.filter((m) => s.allowed(m.committee_id)).map((m) => `${cName.get(m.committee_id)} (${ROLE_LABEL[m.role]}${m.status === "active" ? "" : `, ${m.status}`})`).join("; "),
        ]),
      };
    }
    case "membership":
      return {
        title,
        columns: ["Committee", "Name", "Email", "Role", "Status", "Teams", "Joined"],
        rows: memberships.map(({ p, m }) => [cName.get(m.committee_id), p.full_name, p.email, ROLE_LABEL[m.role], m.status, m.team_ids.map((t) => tName.get(t)).join("; "), m.joined_on]),
      };
    case "skills": {
      const tax = await getTaxonomy();
      const skill = new Map(tax.skills.map((k) => [k.id, k]));
      return {
        title,
        columns: ["Name", "Committee", "Skill / software", "Kind", "Level (1–4)", "Verified", "Learning"],
        rows: memberships.filter(({ m }) => m.status === "active").flatMap(({ p, m }) =>
          p.skills.filter((k) => skill.has(k.skill_id)).map((k) => [
            p.full_name ?? p.email, cName.get(m.committee_id), skill.get(k.skill_id)!.name, skill.get(k.skill_id)!.kind, k.proficiency,
            k.verified_at ? "yes" : "", k.is_learning ? "yes" : "",
          ])),
      };
    }
    case "teams":
      return {
        title,
        columns: ["Committee", "Team", "Active", "Member", "Role", "Team leader"],
        rows: teams.filter((t) => ok(t.committee_id) && (!s.team || t.id === s.team)).flatMap((t) => {
          const ms = memberships.filter(({ m }) => m.team_ids.includes(t.id));
          return ms.length
            ? ms.map(({ p, m }) => [cName.get(t.committee_id), t.name, t.is_active ? "yes" : "no", p.full_name ?? p.email, ROLE_LABEL[m.role], m.id === t.lead_membership_id ? "yes" : ""])
            : [[cName.get(t.committee_id), t.name, t.is_active ? "yes" : "no", "", "", ""]];
        }),
      };
    case "task_completion": {
      const { data, error } = await supabase.rpc("analytics_tasks", {
        p_edition: edition, p_from: s.fromIso, p_to: s.toIso, p_committee: s.committee, p_team: s.team, p_event: s.event, p_project: s.project,
      });
      if (error) throw error;
      return {
        title,
        columns: ["Committee", "Tasks", "Completed", "Completion %", "On time", "Late", "Overdue now", "Revision requests", "Cancelled"],
        rows: committees.filter((c) => ok(c.id)).map((c) => {
          const rows = data.filter((r) => r.committee_id === c.id);
          const n = rows.filter((r) => r.status !== "cancelled").reduce((a, r) => a + r.total, 0);
          const done = rows.filter((r) => r.status === "approved" || r.status === "completed").reduce((a, r) => a + r.total, 0);
          const add = (k: "on_time" | "late" | "overdue" | "revisions") => rows.reduce((a, r) => a + r[k], 0);
          return [c.name, n, done, pct(done, n), add("on_time"), add("late"), add("overdue"), add("revisions"), rows.filter((r) => r.status === "cancelled").reduce((a, r) => a + r.total, 0)];
        }),
      };
    }
    case "overdue": {
      const tasks = await getTasks(edition);
      const now = new Date().toISOString();
      const active = ["assigned", "accepted", "in_progress", "blocked", "submitted", "under_review", "revision_required"];
      return {
        title,
        columns: ["Task", "Committee", "Team", "Priority", "Status", "Due (IST)", "Days overdue", "Assignees"],
        rows: tasks
          .filter((t) => ok(t.committee_id) && t.due_at && t.due_at < now && active.includes(t.status) && (!s.team || t.team_id === s.team) && (!s.event || t.event_id === s.event) && inRange(t.due_at, s))
          .sort((a, b) => a.due_at!.localeCompare(b.due_at!))
          .map((t) => [t.title, cName.get(t.committee_id), t.team_id ? tName.get(t.team_id) : "", t.priority, t.status.replace(/_/g, " "), istStamp(t.due_at),
            Math.floor((Date.parse(now) - Date.parse(t.due_at!)) / 86_400_000), t.assignees.map((a) => who(a.membership_id)).join("; ")]),
      };
    }
    case "workload":
    case "contributions": {
      const { data, error } = await supabase.rpc("analytics_members", { p_edition: edition, p_from: s.fromIso, p_to: s.toIso, p_committee: s.committee, p_team: s.team });
      if (error) throw error;
      const rows = data.filter((m) => ok(m.committee_id)).sort((a, b) => who(a.membership_id).localeCompare(who(b.membership_id)));
      return type === "workload"
        ? { title, columns: ["Member", "Committee", "Active tasks", "Assigned (period)", "Event duties (period)"], rows: rows.map((m) => [who(m.membership_id), cName.get(m.committee_id), m.active, m.assigned, m.duties]) }
        : { title, columns: ["Member", "Committee", "Tasks completed", "Event duties", "Duties completed", "Deliverables owned", "Assets uploaded"],
            rows: rows.map((m) => [who(m.membership_id), cName.get(m.committee_id), m.completed, m.duties, m.duties_done, m.deliverables, m.uploads]) };
    }
    case "coverage": {
      const [{ data, error }, events] = await Promise.all([
        supabase.rpc("analytics_events", { p_edition: edition, p_from: s.fromIso, p_to: s.toIso, p_committee: s.committee, p_event: s.event }),
        getEvents(edition),
      ]);
      if (error) throw error;
      const ev = new Map(events.map((e) => [e.id, e]));
      return {
        title,
        columns: ["Event", "Starts (IST)", "Status", "Committee", "Positions required", "Filled", "Filled %", "Mandatory gaps", "Duties", "Deliverables", "Deliverables done"],
        rows: data.filter((r) => ok(r.committee_id)).map((r) => {
          const e = ev.get(r.event_id);
          return [e?.name, istStamp(e?.starts_at), e?.status, cName.get(r.committee_id), r.required, r.filled, pct(r.filled, r.required), r.mandatory_required - r.mandatory_filled, r.duties, r.deliverables, r.deliverables_done];
        }),
      };
    }
    case "duties": {
      const [duties, events] = await Promise.all([getDuties(edition), getEvents(edition)]);
      const ev = new Map(events.map((e) => [e.id, e.name]));
      return {
        title,
        columns: ["Event", "Member", "Committee", "Team", "Responsibility", "Reporting (IST)", "Starts (IST)", "Ends (IST)", "Location", "Status"],
        rows: duties
          .filter((d) => ok(d.committee_id) && (!s.event || d.event_id === s.event) && (!s.team || d.team_id === s.team) && inRange(d.starts_at, s))
          .map((d) => [ev.get(d.event_id), who(d.membership_id), cName.get(d.committee_id), d.team_id ? tName.get(d.team_id) : "", d.responsibility,
            istStamp(d.reporting_at), istStamp(d.starts_at), istStamp(d.ends_at), d.location, d.status.replace(/_/g, " ")]),
      };
    }
    case "deliverables": {
      const [items, events, tasks] = await Promise.all([getDeliverables(edition), getEvents(edition), getTasks(edition)]);
      const ev = new Map(events.map((e) => [e.id, e.name]));
      const task = new Map(tasks.map((t) => [t.id, t]));
      return {
        title,
        columns: ["Event", "Committee", "Deliverable", "Owner", "Due (IST)", "Task status", "Output link"],
        rows: items
          .filter((v) => ok(v.committee_id) && (!s.event || v.event_id === s.event) && (!s.fromIso && !s.toIso || inRange(v.due_at, s)))
          .map((v) => [ev.get(v.event_id), cName.get(v.committee_id), v.name, who(v.membership_id), istStamp(v.due_at),
            v.task_id ? (task.get(v.task_id)?.status.replace(/_/g, " ") ?? "not visible") : "no task", v.output_url]),
      };
    }
    case "requests": {
      const rows = await listRequests(edition);
      const staffed = await fetchAll((a, b) => supabase.from("support_request_members").select("request_id").eq("edition_id", edition).range(a, b));
      const count = new Map<string, number>();
      for (const r of staffed) count.set(r.request_id, (count.get(r.request_id) ?? 0) + 1);
      return {
        title,
        columns: ["Request", "From", "To", "Status", "Priority", "Members needed", "Members assigned", "Deadline (IST)", "Event", "Project", "Raised"],
        rows: rows
          .filter((r) => r.status !== "draft" && (ok(r.from_committee_id) || ok(r.to_committee_id)) && (!s.event || r.event_id === s.event) && (!s.project || r.project_id === s.project) && inRange(r.created_at, s))
          .map((r) => [r.title, cName.get(r.from_committee_id), cName.get(r.to_committee_id), requestStatusLabel(r.status), r.priority, r.members_needed,
            count.get(r.id) ?? 0, istStamp(r.due_at), r.event?.name, r.project?.name, istStamp(r.created_at)]),
      };
    }
    case "projects": {
      const [list, progress] = await Promise.all([
        supabase.from("projects").select("id, name, committee_id, status, priority, starts_on, target_on, created_at").eq("edition_id", edition).order("name"),
        supabase.rpc("project_progress", { p_edition: edition }),
      ]);
      if (list.error) throw list.error;
      if (progress.error) throw progress.error;
      const prog = new Map(progress.data.map((p) => [p.project_id, p]));
      return {
        title,
        columns: ["Project", "Lead committee", "Status", "Priority", "Start", "Target", "Linked tasks done", "Linked tasks", "Progress %"],
        rows: list.data.filter((p) => ok(p.committee_id) && (!s.project || p.id === s.project) && inRange(p.created_at, s)).map((p) => {
          const g = prog.get(p.id);
          return [p.name, cName.get(p.committee_id), p.status.replace(/_/g, " "), p.priority, p.starts_on, p.target_on, g?.done ?? 0, g?.total ?? 0, pct(g?.done ?? 0, g?.total ?? 0)];
        }),
      };
    }
    case "assets": {
      let q = supabase
        .from("assets")
        .select("name, committee_id, status, clearance, visibility, current_version, file_kind, created_at, category:asset_categories(group_name, name), uploader:profiles!assets_created_by_fkey(full_name, email)")
        .eq("edition_id", edition)
        .order("created_at", { ascending: false });
      if (s.fromIso) q = q.gte("created_at", s.fromIso);
      if (s.toIso) q = q.lt("created_at", s.toIso);
      const { data, error } = await q.limit(5000);
      if (error) throw error;
      return {
        title,
        columns: ["Asset", "Committee", "Category", "Status", "Clearance", "Visibility", "Version", "Kind", "Uploaded by", "Uploaded (IST)"],
        rows: (data as unknown as { name: string; committee_id: string; status: string; clearance: string; visibility: string; current_version: number; file_kind: string | null; created_at: string; category: { group_name: string; name: string } | null; uploader: { full_name: string | null; email: string } | null }[])
          .filter((a) => ok(a.committee_id))
          .map((a) => [a.name, cName.get(a.committee_id), a.category ? `${a.category.group_name} · ${a.category.name}` : "", a.status.replace(/_/g, " "), a.clearance, a.visibility,
            a.current_version, a.file_kind, a.uploader?.full_name ?? a.uploader?.email, istStamp(a.created_at)]),
      };
    }
  }
}
