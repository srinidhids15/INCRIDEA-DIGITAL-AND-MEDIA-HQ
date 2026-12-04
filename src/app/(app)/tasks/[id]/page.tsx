import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AlertTriangleIcon, BadgeCheckIcon, OctagonAlertIcon } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getCommittees, getDirectory, getTaxonomy, getTeams } from "@/lib/people/queries";
import { getTaskCategories, getTaskDetail, getTasks, membershipIndex, taskAccess } from "@/lib/tasks/queries";
import { getEvents } from "@/lib/events/queries";
import { allowedMoves, priorityLabel, statusLabel, isClosed, type TaskPriority, type TaskStatus } from "@/lib/tasks/workflow";
import { dueBucket, formatDate, formatDateTime, formatDue } from "@/lib/tasks/dates";
import { Badge } from "@/components/ui/badge";
import { CommitteeTag } from "@/components/people/badges";
import { DueLabel, PriorityBadge, TaskStatusBadge } from "@/components/tasks/task-badges";
import {
  AddDependency, AddReference, Assignees, AttachmentIcon, Comments, RemoveAttachment, RemoveDependency, ReviewForm, StatusActions, SubmitWork,
} from "./task-ui";

export const metadata: Metadata = { title: "Task" };
export const instant = false;

function Section({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-medium">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export default async function TaskPage({ params }: PageProps<"/tasks/[id]">) {
  const { id } = await params;
  const session = await getSession();
  if (!session.edition) notFound();
  const [detail, people, committees, teams, categories, taxonomy, allTasks] = await Promise.all([
    getTaskDetail(id),
    getDirectory(session.edition.id),
    getCommittees(session.edition.id),
    getTeams(session.edition.id),
    getTaskCategories(),
    getTaxonomy(),
    getTasks(session.edition.id),
  ]);
  if (!detail) notFound();
  const { task } = detail;
  const event = task.event_id ? (await getEvents(session.edition.id)).find((e) => e.id === task.event_id) : null;
  const can = taskAccess(session, teams);
  const who = can.actor(task);
  const me = session.profile.id;
  const now = new Date();

  const byMembership = membershipIndex(people);
  const personById = new Map(people.map((p) => [p.id, p]));
  const name = (profileId: string | null | undefined) => {
    if (!profileId) return "System";
    const p = personById.get(profileId);
    return profileId === me ? "You" : p ? (p.full_name ?? p.email) : "Someone";
  };
  const committee = committees.find((c) => c.id === task.committee_id);
  const team = teams.find((t) => t.id === task.team_id);
  const category = categories.find((c) => c.id === task.category_id);
  const skillById = new Map(taxonomy.skills.map((s) => [s.id, s]));
  const statusName = (s: string) => statusLabel(s as TaskStatus);

  const moves = allowedMoves(task.status, who);
  const latest = detail.submissions[0];
  const canSubmit = who.assignee && (task.status === "in_progress" || task.status === "revision_required");
  const canReview = who.reviewer && !!latest && (task.status === "submitted" || task.status === "under_review") && latest.submitted_by !== me;
  const participant = who.assignee || who.manager;
  const bucket = dueBucket(task, now);

  const assignees = [...task.assignees]
    .sort((a, b) => Number(b.is_primary) - Number(a.is_primary))
    .map((a) => {
      const x = byMembership.get(a.membership_id);
      return {
        membershipId: a.membership_id,
        name: x ? (x.person.full_name ?? x.person.email) : "Former member",
        isPrimary: a.is_primary,
        accepted: !!a.accepted_at,
        href: x ? `/people/${x.person.id}` : "#",
      };
    });
  const committeeMembers = people.flatMap((p) => {
    const m = p.memberships.find((x) => x.committee_id === task.committee_id && x.status === "active");
    if (!m) return [];
    // Team leaders can only assign their own teammates; offer just those.
    if (!can.atLeast(task.committee_id, "coordinator") && !(task.team_id && m.team_ids.includes(task.team_id))) return [];
    return [{ value: m.id, label: p.full_name ?? p.email, hint: p.email, profileId: p.id }];
  });
  const mentionOptions = people
    .filter((p) => p.id !== me && p.memberships.some((m) => m.committee_id === task.committee_id && m.status === "active"))
    .map((p) => ({ value: p.id, label: p.full_name ?? p.email }));

  const refs = detail.attachments.filter((a) => !a.submission_id);
  const depOptions = allTasks
    .filter((t) => t.id !== task.id && !isClosed(t.status) && !detail.blockedBy.some((d) => d.id === t.id))
    .map((t) => ({ value: t.id, label: t.title }));

  // One timeline: status changes (with reasons) + everything else, oldest first.
  // Activity first so that, at equal timestamps, "created" and assignments precede the status change they caused.
  const timeline = [
    ...detail.activity
      .filter((a) => !["submitted", "approved", "revision_required"].includes(a.action)) // shown via status history
      .map((a) => {
        const d = a.details as Record<string, unknown>;
        const actor = name(a.actor_id);
        const text = (() => {
          switch (a.action) {
            case "created": return `${actor} created the task`;
            case "assigned": return `${actor} assigned ${name(d.profile as string)}${d.primary ? " (primary)" : ""}`;
            case "unassigned": return `${actor} removed ${name(d.profile as string)}`;
            case "primary": return `${name(d.profile as string)} is now primarily responsible`;
            case "deadline": return `${actor} changed the deadline${d.from ? ` from ${formatDateTime(d.from as string)}` : ""} to ${d.to ? formatDateTime(d.to as string) : "none"}`;
            case "priority": return `${actor} changed priority to ${priorityLabel(d.to as TaskPriority)}`;
            case "team": return `${actor} moved it to ${teams.find((t) => t.id === d.to)?.name ?? "no team"}`;
            case "edited": return `${actor} edited the ${((d.fields as string[]) ?? []).join(", ")}`;
            case "attachment": return `${actor} added ${d.kind === "file" ? "a file" : "a link"}: ${d.title}`;
            case "attachment_removed": return `${actor} removed ${d.title}`;
            case "dependency": return `${actor} marked it blocked by another task`;
            default: return `${actor}: ${a.action}`;
          }
        })();
        return { at: a.created_at, text, note: null as string | null };
      }),
    ...detail.history.filter((h) => h.from_status).map((h) => ({
      at: h.changed_at,
      text: `${name(h.changed_by)} moved it to ${statusName(h.to_status)}`,
      note: h.reason,
    })),
  ].sort((a, b) => a.at.localeCompare(b.at));

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">
          <Link href="/tasks" className="hover:underline">Tasks</Link>
          {committee && (
            <>
              {" / "}
              <Link href={`/tasks?committee=${committee.id}`} className="hover:underline">{committee.short_name}</Link>
            </>
          )}
          {team && (
            <>
              {" / "}
              <Link href={`/tasks?team=${team.id}`} className="hover:underline">{team.name}</Link>
            </>
          )}
        </p>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <h1 className="text-xl font-semibold tracking-tight">{task.title}</h1>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <TaskStatusBadge status={task.status} />
              <PriorityBadge priority={task.priority} />
              {committee && <CommitteeTag name={committee.name} color={committee.color} />}
              {category && <span className="text-muted-foreground">{category.name}</span>}
            </div>
          </div>
          <StatusActions taskId={task.id} moves={moves} canEdit={who.manager && !isClosed(task.status)} canDelete={can.atLeast(task.committee_id, "head")} />
        </div>
        {bucket === "overdue" && (
          <p className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            <AlertTriangleIcon className="size-4" /> Overdue since {formatDue(task.due_at, now)}. It stays open until someone finishes it.
          </p>
        )}
        {task.status === "blocked" && task.blocked_reason && (
          <p className="flex items-center gap-2 rounded-lg border border-destructive/30 px-3 py-2 text-sm">
            <OctagonAlertIcon className="size-4 text-destructive" /> Blocked: {task.blocked_reason}
          </p>
        )}
        {(canSubmit || canReview) && (
          <div className="flex flex-wrap items-start gap-3">
            {canSubmit && <SubmitWork taskId={task.id} revision={task.status === "revision_required"} />}
            {canReview && latest && <div className="w-full max-w-xl"><ReviewForm submissionId={latest.id} version={latest.version} /></div>}
          </div>
        )}
        {who.assignee && who.manager && (task.status === "submitted" || task.status === "under_review") && (
          <p className="text-xs text-muted-foreground">You&rsquo;re on this task, so someone else reviews it.</p>
        )}
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr_18rem]">
        <div className="min-w-0 space-y-8">
          <Section title="Description">
            <p className="text-sm whitespace-pre-wrap">{task.description || <span className="text-muted-foreground">No description.</span>}</p>
          </Section>
          {(task.deliverables || task.instructions) && (
            <div className="grid gap-6 sm:grid-cols-2">
              {task.deliverables && (
                <Section title="Expected deliverables">
                  <p className="text-sm whitespace-pre-wrap">{task.deliverables}</p>
                </Section>
              )}
              {task.instructions && (
                <Section title="Instructions">
                  <p className="text-sm whitespace-pre-wrap">{task.instructions}</p>
                </Section>
              )}
            </div>
          )}

          <Section title="References & files" action={participant && !isClosed(task.status) ? <AddReference taskId={task.id} /> : undefined}>
            {refs.length === 0 ? (
              <p className="text-sm text-muted-foreground">None yet.</p>
            ) : (
              <ul className="divide-y rounded-lg border">
                {refs.map((a) => (
                  <li key={a.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                    <AttachmentIcon kind={a.kind} />
                    {a.href ? (
                      <a href={a.href} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate hover:underline">{a.title || a.url}</a>
                    ) : (
                      <span className="flex-1 truncate">{a.title}</span>
                    )}
                    <span className="hidden text-xs text-muted-foreground sm:inline">{name(a.added_by)}</span>
                    {(a.added_by === me || who.manager) && <RemoveAttachment id={a.id} label={a.title ?? "attachment"} />}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title={`Submissions & reviews${detail.submissions.length ? ` (${detail.submissions.length})` : ""}`}>
            {detail.submissions.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing submitted yet.</p>
            ) : (
              <ol className="space-y-3">
                {detail.submissions.map((s) => {
                  const files = detail.attachments.filter((a) => a.submission_id === s.id);
                  const reviews = detail.reviews.filter((r) => r.submission_id === s.id);
                  return (
                    <li key={s.id} className="rounded-lg border p-3 text-sm">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="font-medium">Version {s.version}</p>
                        <p className="text-xs text-muted-foreground">{name(s.submitted_by)} · {formatDateTime(s.submitted_at)}</p>
                      </div>
                      {s.note && <p className="mt-1 whitespace-pre-wrap">{s.note}</p>}
                      <ul className="mt-2 space-y-1">
                        {s.links.map((l) => (
                          <li key={l} className="flex items-center gap-2"><AttachmentIcon kind="link" /><a href={l} target="_blank" rel="noopener noreferrer" className="truncate hover:underline">{l}</a></li>
                        ))}
                        {files.map((f) => (
                          <li key={f.id} className="flex items-center gap-2"><AttachmentIcon kind="file" /><a href={f.href ?? "#"} target="_blank" rel="noopener noreferrer" className="truncate hover:underline">{f.title}</a></li>
                        ))}
                      </ul>
                      {reviews.map((r) => (
                        <div key={r.id} className="mt-2 border-t pt-2">
                          <p className="flex items-center gap-1.5 text-xs">
                            {r.decision === "approved" ? <BadgeCheckIcon className="size-3.5 text-emerald-600" /> : <AlertTriangleIcon className="size-3.5 text-amber-600" />}
                            <span className="font-medium">{r.decision === "approved" ? "Approved" : "Revision requested"}</span>
                            <span className="text-muted-foreground">by {name(r.reviewer_id)} · {formatDateTime(r.created_at)}</span>
                          </p>
                          {r.feedback && <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{r.feedback}</p>}
                        </div>
                      ))}
                    </li>
                  );
                })}
              </ol>
            )}
          </Section>

          <Section title={`Comments${detail.comments.length ? ` (${detail.comments.length})` : ""}`}>
            <Comments
              taskId={task.id}
              me={me}
              canComment={participant}
              canModerate={who.manager}
              mentionOptions={mentionOptions}
              comments={detail.comments.map((c) => ({
                id: c.id,
                parentId: c.parent_id,
                author: name(c.author_id),
                authorId: c.author_id,
                body: c.body,
                when: formatDateTime(c.created_at),
                mentions: c.mentions.map((m) => name(m)),
              }))}
            />
          </Section>

          <Section title="Activity">
            <ol className="space-y-2 border-l pl-4">
              {timeline.map((e, i) => (
                <li key={i} className="relative text-sm">
                  <span className="absolute top-1.5 -left-[1.3rem] size-2 rounded-full bg-muted-foreground/40" aria-hidden />
                  <span>{e.text}</span> <span className="text-xs text-muted-foreground">· {formatDateTime(e.at)}</span>
                  {e.note && <p className="text-xs text-muted-foreground">{e.note}</p>}
                </li>
              ))}
            </ol>
          </Section>
        </div>

        <aside className="space-y-6">
          <Section title="Responsible">
            <Assignees taskId={task.id} people={assignees} options={committeeMembers} canManage={who.manager && !isClosed(task.status)} />
          </Section>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Assigned by</dt>
            <dd>{task.assigned_by ? name(task.assigned_by) : "—"}</dd>
            <dt className="text-muted-foreground">Created by</dt>
            <dd>{name(task.created_by)}</dd>
            {event && (
              <>
                <dt className="text-muted-foreground">Event</dt>
                <dd><Link href={`/events/${event.id}`} className="hover:underline">{event.name}</Link></dd>
              </>
            )}
            <dt className="text-muted-foreground">Team</dt>
            <dd>{team ? <Link href={`/teams/${team.id}`} className="hover:underline">{team.name}</Link> : "—"}</dd>
            <dt className="text-muted-foreground">Start</dt>
            <dd>{task.start_on ? formatDate(`${task.start_on}T12:00:00+05:30`) : "—"}</dd>
            <dt className="text-muted-foreground">Deadline</dt>
            <dd><DueLabel task={task} now={now} /></dd>
            <dt className="text-muted-foreground">Status since</dt>
            <dd>{formatDateTime(task.status_changed_at)}</dd>
          </dl>
          <Section title="Required skills">
            {detail.skillIds.length ? (
              <div className="flex flex-wrap gap-1">
                {detail.skillIds.map((s) => <Badge key={s} variant="secondary" className="font-normal">{skillById.get(s)?.name ?? "Unknown"}</Badge>)}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">None listed.</p>
            )}
          </Section>
          <Section title="Dependencies">
            {detail.blockedBy.length === 0 && detail.blocks.length === 0 && <p className="text-sm text-muted-foreground">None.</p>}
            {detail.blockedBy.length > 0 && (
              <ul className="space-y-1 text-sm">
                {detail.blockedBy.map((d) => (
                  <li key={d.id} className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">Blocked by</span>
                    <Link href={`/tasks/${d.id}`} className="min-w-0 flex-1 truncate hover:underline">{d.title}</Link>
                    <TaskStatusBadge status={d.status} />
                    {who.manager && <RemoveDependency taskId={task.id} dependsOn={d.id} />}
                  </li>
                ))}
              </ul>
            )}
            {detail.blocks.length > 0 && (
              <ul className="space-y-1 text-sm">
                {detail.blocks.map((d) => (
                  <li key={d.id} className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">Blocks</span>
                    <Link href={`/tasks/${d.id}`} className="min-w-0 flex-1 truncate hover:underline">{d.title}</Link>
                  </li>
                ))}
              </ul>
            )}
            {who.manager && !isClosed(task.status) && <AddDependency taskId={task.id} options={depOptions} />}
          </Section>
        </aside>
      </div>
    </div>
  );
}
