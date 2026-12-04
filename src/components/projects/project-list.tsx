import Link from "next/link";
import { getSession } from "@/lib/auth";
import { access } from "@/lib/people/access";
import { listProjects } from "@/lib/projects/queries";
import { projectRoleLabel, projectStatusLabel } from "@/lib/projects/projects";
import { formatDay } from "@/lib/events/schedule";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CommitteeTag } from "@/components/people/badges";
import { PriorityBadge } from "@/components/tasks/task-badges";
import { ProjectDialog } from "./project-dialog";

const VIEWS = [
  { href: "/projects", label: "All" },
  { href: "/projects/mine", label: "My projects" },
  { href: "/projects/shared", label: "Shared with me" },
] as const;

const DESCRIPTION = {
  all: "Cross-committee workspaces. Tasks stay in Tasks; a project groups them with events, updates and assets.",
  mine: "Projects you are a member of.",
  shared: "Projects led by another committee that you or your committee take part in.",
};

/** The three project lists share one view; only the filter differs. */
export async function ProjectList({ view }: { view: "all" | "mine" | "shared" }) {
  const session = await getSession();
  if (!session.edition) return <p className="text-sm text-muted-foreground">There is no active edition yet.</p>;
  const can = access(session);
  const all = await listProjects(session.edition.id, session.profile.id);
  const myCommittees = new Set(session.memberships.map((m) => m.committee.id));
  const rows = all.filter((p) =>
    view === "mine" ? p.role !== null : view === "shared" ? !myCommittees.has(p.committee_id) && (p.role !== null || !can.isSuper) : true);
  const leadOptions = session.memberships
    .filter((m) => can.atLeast(m.committee.id, "coordinator"))
    .map((m) => ({ value: m.committee.id, label: m.committee.name }));
  const href = VIEWS[view === "all" ? 0 : view === "mine" ? 1 : 2].href;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Projects</h1>
          <p className="text-sm text-muted-foreground">{DESCRIPTION[view]}</p>
        </div>
        {leadOptions.length > 0 && <ProjectDialog committees={leadOptions} />}
      </div>

      <nav aria-label="Project views">
        <ul className="flex gap-1 border-b">
          {VIEWS.map((v) => (
            <li key={v.href}>
              <Link
                href={v.href}
                className={`-mb-px block border-b-2 px-3 py-2 text-sm ${v.href === href ? "border-foreground font-medium" : "border-transparent text-muted-foreground hover:text-foreground"}`}
                aria-current={v.href === href ? "page" : undefined}
              >
                {v.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          {view === "mine" ? "You aren't on any project yet." : view === "shared" ? "Nothing shared with you yet." : "No projects yet."}
        </p>
      ) : (
        <div className="relative overflow-x-auto rounded-xl border [contain:inline-size]">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Project</TableHead>
                <TableHead className="hidden md:table-cell">Committees</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden sm:table-cell">Target</TableHead>
                <TableHead className="hidden sm:table-cell">Tasks</TableHead>
                <TableHead className="hidden lg:table-cell">Your role</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((p) => {
                const prog = { done: p.done, total: p.total, pct: p.total ? Math.round((p.done / p.total) * 100) : 0 };
                return (
                  <TableRow key={p.id}>
                    <TableCell className="max-w-64">
                      <Link href={`/projects/${p.id}`} className="block truncate font-medium hover:underline">{p.name}</Link>
                      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        Led by {p.committee?.short_name}
                        {p.priority !== "normal" && <PriorityBadge priority={p.priority} />}
                      </span>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <div className="flex flex-wrap gap-1">
                        {p.committees.map((c) => c.committee && (
                          <span key={c.committee.id} className={c.status === "invited" ? "opacity-50" : undefined} title={c.status === "invited" ? "Invited" : undefined}>
                            <CommitteeTag name={c.committee.short_name} color={c.committee.color} />
                          </span>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell><Badge variant={p.status === "active" ? "secondary" : "outline"}>{projectStatusLabel(p.status)}</Badge></TableCell>
                    <TableCell className="hidden text-sm sm:table-cell">{p.target_on ? formatDay(`${p.target_on}T12:00:00+05:30`) : "—"}</TableCell>
                    <TableCell className="hidden w-36 sm:table-cell">
                      {prog.total ? (
                        <div className="space-y-1">
                          <span className="text-xs text-muted-foreground tabular-nums">{prog.done}/{prog.total} done</span>
                          <Progress value={prog.pct} aria-label={`${prog.pct}% of linked tasks done`} />
                        </div>
                      ) : <span className="text-xs text-muted-foreground">None linked</span>}
                    </TableCell>
                    <TableCell className="hidden text-sm lg:table-cell">{p.role ? projectRoleLabel(p.role) : <span className="text-muted-foreground">Committee access</span>}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
