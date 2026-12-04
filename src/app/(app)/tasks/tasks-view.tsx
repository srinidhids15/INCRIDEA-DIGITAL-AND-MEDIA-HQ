import Link from "next/link";
import { GaugeIcon, PlusIcon } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getCommittees, getDirectory, getTeams } from "@/lib/people/queries";
import { getTaskCategories, getTasks, membershipIndex, taskAccess, type TaskRow } from "@/lib/tasks/queries";
import { filterTasks, type TaskListParams } from "@/lib/tasks/list";
import { allowedMoves } from "@/lib/tasks/workflow";
import { dueBucket, formatDue, formatDate } from "@/lib/tasks/dates";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CommitteeTag, PersonAvatar } from "@/components/people/badges";
import { DueLabel, PriorityBadge, TaskStatusBadge } from "@/components/tasks/task-badges";
import { TaskFilters } from "./task-filters";
import { TaskBoard, type BoardCard } from "./task-board";
import { TaskCalendar } from "./task-calendar";

type Params = TaskListParams & { view?: string; month?: string };

/** The task list in table / board / calendar form. Used by /tasks (everything visible) and /my-work. */
export async function TasksView({ raw, basePath, title, forceScope }: {
  raw: Record<string, string | string[] | undefined>;
  basePath: string;
  title: string;
  forceScope?: "mine";
}) {
  const session = await getSession();
  if (!session.edition) return <p className="text-sm text-muted-foreground">There is no active edition yet.</p>;
  const params = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as Params;
  if (forceScope) params.scope = forceScope;

  const [tasks, people, committees, teams, categories] = await Promise.all([
    getTasks(session.edition.id),
    getDirectory(session.edition.id),
    getCommittees(session.edition.id),
    getTeams(session.edition.id),
    getTaskCategories(),
  ]);
  const can = taskAccess(session, teams);
  const byMembership = membershipIndex(people);
  const personById = new Map(people.map((p) => [p.id, p]));
  const committeeById = new Map(committees.map((c) => [c.id, c]));
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const nameOf = (membershipId: string) => {
    const p = byMembership.get(membershipId)?.person;
    return p ? (p.full_name ?? p.email) : "Former member";
  };
  const ordered = (t: TaskRow) => [...t.assignees].sort((a, b) => Number(b.is_primary) - Number(a.is_primary));

  const view = params.view === "board" || params.view === "calendar" ? params.view : "table";
  const now = new Date();
  const result = filterTasks(tasks, view === "board" ? { ...params, status: params.status || "open" } : params, {
    mine: can.myMembershipIds,
    reviewable: (t) => can.actor(t).reviewer,
    names: (t) => t.assignees.map((a) => nameOf(a.membership_id)).join(" "),
    now,
  });
  const overdue = result.all.filter((t) => dueBucket(t, now) === "overdue").length;

  const href = (patch: Record<string, string | undefined>) => {
    const next = { ...params, ...patch };
    if (forceScope) delete next.scope;
    const sp = new URLSearchParams(Object.entries(next).filter(([, v]) => v) as [string, string][]);
    return `${basePath}${sp.size ? `?${sp}` : ""}`;
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground">
            {result.total} {result.total === 1 ? "task" : "tasks"}
            {overdue > 0 && (
              <>
                {" · "}
                <Link href={href({ due: "overdue", page: undefined })} className="text-destructive hover:underline">
                  {overdue} overdue
                </Link>
              </>
            )}
          </p>
        </div>
        <div className="flex gap-2">
          {(can.anyAtLeast("coordinator") || can.ledTeams.length > 0) && (
            <Button variant="outline" nativeButton={false} render={<Link href="/tasks/workload" />}>
              <GaugeIcon /> Workload
            </Button>
          )}
          {can.canCreate && (
            <Button nativeButton={false} render={<Link href="/tasks/new" />}>
              <PlusIcon /> New task
            </Button>
          )}
        </div>
      </div>

      <TaskFilters
        basePath={basePath}
        params={params}
        showScope={!forceScope}
        committees={committees.map((c) => ({ value: c.id, label: c.name }))}
        teams={teams.map((t) => ({ value: t.id, label: t.name, committee_id: t.committee_id }))}
      />

      {view === "board" ? (
        <TaskBoard
          cards={result.all.map(
            (t): BoardCard => ({
              id: t.id,
              title: t.title,
              status: t.status,
              priority: t.priority,
              due: t.due_at ? formatDue(t.due_at, now) : null,
              overdue: dueBucket(t, now) === "overdue",
              committee: committeeById.get(t.committee_id)?.short_name ?? "",
              color: committeeById.get(t.committee_id)?.color ?? "#999",
              assignees: ordered(t).map((a) => nameOf(a.membership_id)),
              moves: allowedMoves(t.status, can.actor(t)),
            }),
          )}
        />
      ) : view === "calendar" ? (
        <TaskCalendar
          month={params.month}
          monthHref={(m) => href({ month: m })}
          tasks={result.all.filter((t) => t.due_at).map((t) => ({ id: t.id, title: t.title, due_at: t.due_at!, status: t.status, overdue: dueBucket(t, now) === "overdue", color: committeeById.get(t.committee_id)?.color ?? "#999" }))}
        />
      ) : result.rows.length === 0 ? (
        <Card className="py-12 text-center text-sm text-muted-foreground">
          {forceScope ? "Nothing assigned to you here. Enjoy the breather." : "No tasks match these filters."}
        </Card>
      ) : (
        <div className="rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Task</TableHead>
                <TableHead className="hidden md:table-cell">Committee</TableHead>
                <TableHead>Assigned to</TableHead>
                <TableHead className="hidden sm:table-cell">Priority</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Due</TableHead>
                <TableHead className="hidden xl:table-cell">Assigned by</TableHead>
                <TableHead className="hidden lg:table-cell">Updated</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.rows.map((t) => {
                const as = ordered(t);
                const by = t.assigned_by ?? t.created_by;
                const byPerson = by ? personById.get(by) : null;
                return (
                  <TableRow key={t.id} className="relative">
                    <TableCell className="max-w-72">
                      <Link href={`/tasks/${t.id}`} className="block truncate font-medium after:absolute after:inset-0">
                        {t.title}
                      </Link>
                      <span className="block truncate text-xs text-muted-foreground">
                        {[t.category_id && categoryById.get(t.category_id)?.name, t.team_id && teamById.get(t.team_id)?.name].filter(Boolean).join(" · ") || " "}
                      </span>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <CommitteeTag name={committeeById.get(t.committee_id)?.short_name ?? "?"} color={committeeById.get(t.committee_id)?.color ?? "#999"} />
                    </TableCell>
                    <TableCell>
                      {as.length === 0 ? (
                        <span className="text-muted-foreground">Unassigned</span>
                      ) : (
                        <span className="flex items-center gap-2">
                          <span className="flex -space-x-1.5">
                            {as.slice(0, 3).map((a) => {
                              const p = byMembership.get(a.membership_id)?.person;
                              return <PersonAvatar key={a.membership_id} name={nameOf(a.membership_id)} url={p?.avatar_url ?? null} className="size-6 ring-2 ring-background" />;
                            })}
                          </span>
                          <span className="hidden truncate text-sm lg:inline">
                            {nameOf(as[0]!.membership_id)}
                            {as.length > 1 && <span className="text-muted-foreground"> +{as.length - 1}</span>}
                          </span>
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="hidden sm:table-cell"><PriorityBadge priority={t.priority} /></TableCell>
                    <TableCell><TaskStatusBadge status={t.status} /></TableCell>
                    <TableCell className="text-sm"><DueLabel task={t} now={now} /></TableCell>
                    <TableCell className="hidden truncate text-sm text-muted-foreground xl:table-cell">
                      {byPerson ? (byPerson.full_name ?? byPerson.email) : "—"}
                    </TableCell>
                    <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">{formatDate(t.updated_at)}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {view === "table" && result.pages > 1 && (
        <nav className="flex items-center justify-between text-sm" aria-label="Pagination">
          <span className="text-muted-foreground">Page {result.page} of {result.pages}</span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" nativeButton={result.page <= 1} disabled={result.page <= 1} render={result.page > 1 ? <Link href={href({ page: String(result.page - 1) })} /> : undefined}>
              Previous
            </Button>
            <Button variant="outline" size="sm" nativeButton={result.page >= result.pages} disabled={result.page >= result.pages} render={result.page < result.pages ? <Link href={href({ page: String(result.page + 1) })} /> : undefined}>
              Next
            </Button>
          </div>
        </nav>
      )}
    </div>
  );
}
