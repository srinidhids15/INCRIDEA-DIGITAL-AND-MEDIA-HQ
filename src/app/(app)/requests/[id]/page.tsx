import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ChevronLeftIcon, PlusIcon } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getCommittees, getDirectory, getTeams } from "@/lib/people/queries";
import { getTasks, membershipIndex, taskAccess } from "@/lib/tasks/queries";
import { getRequest, requestOptions } from "@/lib/requests/queries";
import { requestMoves, STAFFABLE, type RequestStatus } from "@/lib/requests/requests";
import { activityLabel } from "@/lib/projects/projects";
import { formatDateTime, formatDue, toIstInput } from "@/lib/tasks/dates";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CommitteeTag } from "@/components/people/badges";
import { PriorityBadge, TaskStatusBadge } from "@/components/tasks/task-badges";
import { RequestStatusBadge } from "@/components/requests/request-badge";
import { RequestDialog } from "@/components/requests/request-dialog";
import { Attachments, CommentBox, DeleteDraft, LinkedList, StatusMoves } from "@/components/requests/request-actions";
import type { TaskPriority } from "@/lib/tasks/workflow";

export const metadata: Metadata = { title: "Support request" };
export const instant = false;

export default async function RequestPage({ params }: PageProps<"/requests/[id]">) {
  const { id } = await params;
  const session = await getSession();
  if (!session.edition || !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const r = await getRequest(id);
  if (!r) notFound();
  const tc = taskAccess(session, await getTeams(session.edition.id));
  const [committees, people, tasks] = await Promise.all([getCommittees(session.edition.id), getDirectory(session.edition.id), getTasks(session.edition.id)]);
  const byMembership = membershipIndex(people);
  const committee = new Map(committees.map((c) => [c.id, c]));
  const me = session.profile.id;

  // UI hints mirroring owns_request()/handles_request(); the database decides.
  const owner = tc.atLeast(r.from_committee_id, "coordinator") || (r.created_by === me && session.memberships.some((m) => m.committee.id === r.from_committee_id));
  const handler = r.status !== "draft" && tc.atLeast(r.to_committee_id, "coordinator");
  const status = r.status as RequestStatus;
  const moves = requestMoves(status, { owner, handler });
  const staffable = handler && STAFFABLE.includes(status);
  const editable = owner && (status === "draft" || status === "submitted");
  const options = editable ? await requestOptions(session.edition.id, tc, committees) : null;

  const memberItems = r.members.map((m) => {
    const p = byMembership.get(m.membership_id)?.person;
    return { value: m.membership_id, label: p ? (p.full_name ?? p.email) : "Former member", href: p ? `/people/${p.id}` : undefined };
  });
  const memberCandidates = people
    .flatMap((p) => p.memberships.filter((m) => m.committee_id === r.to_committee_id && m.status === "active").map((m) => ({ value: m.id, label: p.full_name ?? p.email })))
    .sort((a, b) => a.label.localeCompare(b.label));
  const taskItems = r.tasks.map((t) => ({ value: t.task_id, label: t.title, href: t.can_open ? `/tasks/${t.task_id}` : undefined, meta: t.status.replace(/_/g, " ") }));
  const taskCandidates = tasks
    .filter((t) => t.committee_id === r.to_committee_id && t.status !== "cancelled" && tc.manages(t))
    .map((t) => ({ value: t.id, label: t.title }));
  const newTask = `/tasks/new?${new URLSearchParams({ committee: r.to_committee_id, request: r.id, title: r.title, description: r.description ?? "" })}`;
  const tag = (cid: string) => {
    const c = committee.get(cid);
    return c ? <CommitteeTag name={c.name} color={c.color} /> : null;
  };

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <Link href="/requests" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ChevronLeftIcon className="size-4" /> Requests</Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h1 className="text-xl font-semibold tracking-tight">{r.title}</h1>
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {tag(r.from_committee_id)} → {tag(r.to_committee_id)} <RequestStatusBadge status={r.status} /> <PriorityBadge priority={r.priority as TaskPriority} />
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {editable && options && (
            <RequestDialog
              options={options}
              request={{ ...r, due_local: toIstInput(r.due_at) ?? "", reference_links: r.reference_links ?? [] }}
            />
          )}
          {owner && status === "draft" && <DeleteDraft id={r.id} />}
        </div>
      </div>

      {moves.length > 0 && <StatusMoves id={r.id} moves={moves} handler={handler} />}

      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-4">
          <Card size="sm">
            <CardContent className="space-y-3 text-sm">
              {r.description ? <p className="whitespace-pre-wrap">{r.description}</p> : <p className="text-muted-foreground">No description.</p>}
              {r.instructions && <div><p className="text-xs font-medium text-muted-foreground">Additional instructions</p><p className="whitespace-pre-wrap">{r.instructions}</p></div>}
              {r.decision_note && (
                <div className="rounded-lg border bg-muted/40 p-3">
                  <p className="text-xs font-medium text-muted-foreground">{r.status === "rejected" ? "Rejection reason" : "Note from the receiving committee"}</p>
                  <p className="whitespace-pre-wrap">{r.decision_note}</p>
                </div>
              )}
              {r.reference_links?.length > 0 && (
                <ul className="space-y-1">{r.reference_links.map((l) => <li key={l}><a href={l} target="_blank" rel="noreferrer" className="break-all underline underline-offset-4">{l}</a></li>)}</ul>
              )}
            </CardContent>
          </Card>

          <Card size="sm">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Tasks</CardTitle>
              {staffable && tc.atLeast(r.to_committee_id, "coordinator") && (
                <Button size="sm" variant="outline" nativeButton={false} render={<Link href={newTask} />}><PlusIcon /> Create task</Button>
              )}
            </CardHeader>
            <CardContent>
              <LinkedList id={r.id} kind="task" items={taskItems} candidates={taskCandidates} editable={staffable} empty={staffable ? "Create or link the tasks that deliver this." : "No tasks linked yet."} />
              {r.tasks.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-1">{r.tasks.map((t) => <li key={t.task_id}><TaskStatusBadge status={t.status} /></li>)}</ul>
              )}
            </CardContent>
          </Card>

          <Card size="sm">
            <CardHeader><CardTitle>Comments</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {r.comments.length ? (
                <ul className="space-y-3 text-sm">
                  {r.comments.map((c) => (
                    <li key={c.id}>
                      <p className="text-xs text-muted-foreground"><span className="font-medium text-foreground">{c.author?.full_name ?? c.author?.email ?? "Someone"}</span> · {formatDateTime(c.created_at)}</p>
                      <p className="whitespace-pre-wrap">{c.body}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No comments yet.</p>
              )}
              <CommentBox id={r.id} />
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card size="sm">
            <CardContent>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
                <dt className="text-muted-foreground">Members</dt><dd className="tabular-nums">{r.members.length} of {r.members_needed}</dd>
                <dt className="text-muted-foreground">Deadline</dt><dd>{r.due_at ? formatDue(r.due_at) : "—"}</dd>
                {r.proposed_due_at && <><dt className="text-muted-foreground">Proposed</dt><dd className="text-amber-700 dark:text-amber-400">{formatDue(r.proposed_due_at)}</dd></>}
                <dt className="text-muted-foreground">Skill</dt><dd>{r.skill?.name ?? "—"}</dd>
                <dt className="text-muted-foreground">Event</dt><dd>{r.event_id ? <Link href={`/events/${r.event_id}`} className="hover:underline">{r.event?.name}</Link> : "—"}</dd>
                <dt className="text-muted-foreground">Project</dt><dd>{r.project ? <Link href={`/projects/${r.project_id}`} className="hover:underline">{r.project.name}</Link> : r.project_id ? <span className="text-muted-foreground">A project you&rsquo;re not on</span> : "—"}</dd>
                <dt className="text-muted-foreground">Raised by</dt><dd className="truncate">{r.creator?.full_name ?? r.creator?.email ?? "—"}</dd>
              </dl>
            </CardContent>
          </Card>
          <Card size="sm">
            <CardHeader><CardTitle>Assigned members</CardTitle></CardHeader>
            <CardContent>
              <LinkedList id={r.id} kind="member" items={memberItems} candidates={memberCandidates} editable={staffable} empty={staffable ? "Put people on it once accepted." : "Nobody assigned yet."} />
            </CardContent>
          </Card>
          <Card size="sm">
            <CardHeader><CardTitle>Attachments</CardTitle></CardHeader>
            <CardContent><Attachments id={r.id} files={r.files} canUpload={owner || handler} canDelete={owner} /></CardContent>
          </Card>
          <Card size="sm">
            <CardHeader><CardTitle>History</CardTitle></CardHeader>
            <CardContent>
              <ul className="space-y-1.5 text-xs text-muted-foreground">
                {r.activity.map((a) => (
                  <li key={a.id}><span className="font-medium text-foreground">{a.actor?.full_name ?? "Someone"}</span> {activityLabel(a.action)} · {formatDateTime(a.created_at)}</li>
                ))}
                <li>Created {formatDateTime(r.created_at)}</li>
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
