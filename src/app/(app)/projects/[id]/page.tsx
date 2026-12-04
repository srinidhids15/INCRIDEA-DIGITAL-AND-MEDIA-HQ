import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { CalendarIcon, ExternalLinkIcon, PinIcon, UserIcon } from "lucide-react";
import { getSession } from "@/lib/auth";
import { access } from "@/lib/people/access";
import { getCommittees, getDirectory } from "@/lib/people/queries";
import { getTasks } from "@/lib/tasks/queries";
import { getEvents } from "@/lib/events/queries";
import { getProject } from "@/lib/projects/queries";
import { getUploadOptions } from "@/lib/assets/queries";
import { activityLabel, progress, PROJECT_ROLES, projectRoleLabel, projectStatusLabel } from "@/lib/projects/projects";
import { formatDay, formatTime } from "@/lib/events/schedule";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { CommitteeTag, PersonAvatar } from "@/components/people/badges";
import { DueLabel, PriorityBadge, TaskStatusBadge } from "@/components/tasks/task-badges";
import { EventStatusBadge } from "@/components/events/event-badges";
import { ProjectDialog } from "@/components/projects/project-dialog";
import { AssetGrid } from "@/components/assets/asset-grid";
import { UploadDialog } from "@/components/assets/upload-dialog";
import {
  AddMember, CommentForm, CommitteeButtons, CoverButton, DeleteComment, InviteCommittee, LinkWork, MemberControls, PostActions, PostForm, UnlinkWork,
} from "./project-ui";

export const metadata: Metadata = { title: "Project" };
export const instant = false;

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "updates", label: "Updates" },
  { key: "assets", label: "Assets" },
  { key: "activity", label: "Activity" },
] as const;

const when = (iso: string) => `${formatDay(iso)} · ${formatTime(iso)}`;
const date = (d: string) => formatDay(`${d}T12:00:00+05:30`);

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-medium">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
const Empty = ({ children }: { children: React.ReactNode }) => <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">{children}</p>;

export default async function ProjectPage({ params, searchParams }: PageProps<"/projects/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const session = await getSession();
  if (!session.edition || !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const editionId = session.edition.id;
  const [detail, people, committees] = await Promise.all([getProject(id), getDirectory(editionId), getCommittees(editionId)]);
  if (!detail) notFound();
  const { project, can } = detail;
  const tab = TABS.find((t) => t.key === sp.tab)?.key ?? "overview";
  const acc = access(session);
  const me = session.profile.id;
  const name = (pid: string | null | undefined) => people.find((p) => p.id === pid)?.full_name ?? "Someone";
  const committeeName = (cid: string) => committees.find((c) => c.id === cid)?.short_name ?? "a committee";
  const joined = detail.committees.filter((c) => c.status === "joined").map((c) => c.committee_id);
  const prog = progress(detail.tasks);

  // Form options (UI hints only: RLS and the project triggers decide).
  const memberIds = new Set(detail.members.map((m) => m.membership_id));
  const staffable = joined.filter((cid) => can.manage || acc.atLeast(cid, "coordinator"));
  const addable = people.flatMap((p) => p.memberships
    .filter((m) => m.status === "active" && staffable.includes(m.committee_id) && !memberIds.has(m.id))
    .map((m) => ({ value: m.id, label: `${p.full_name ?? p.email} · ${committeeName(m.committee_id)}` })));
  const roleOptions = PROJECT_ROLES.filter((r) => can.manage || r.value !== "owner").map((r) => ({ value: r.value, label: r.label }));
  const inviteOptions = committees.filter((c) => !detail.committees.some((pc) => pc.committee_id === c.id)).map((c) => ({ value: c.id, label: c.name }));

  const [tasks, events, uploadOptions] = can.contribute && tab !== "activity"
    ? await Promise.all([getTasks(editionId), getEvents(editionId), getUploadOptions(session, editionId)])
    : [[], [], null];
  const linkedTasks = new Set(detail.tasks.map((t) => t.task_id));
  const linkedEvents = new Set(detail.events.map((e) => e.id));

  return (
    <div className="space-y-6">
      {/* ── Header ── */}
      <div className="flex flex-col gap-4 md:flex-row">
        {detail.coverUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- signed storage URL
          <img src={detail.coverUrl} alt={`${project.name} cover`} className="aspect-video w-full shrink-0 rounded-lg border object-cover md:w-56" />
        )}
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-xs text-muted-foreground"><Link href="/projects" className="hover:underline">Projects</Link> / {project.committee?.short_name}</p>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight">{project.name}</h1>
            <Badge variant={project.status === "active" ? "secondary" : "outline"}>{projectStatusLabel(project.status)}</Badge>
            {project.priority !== "normal" && <PriorityBadge priority={project.priority} />}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="flex items-center gap-1"><UserIcon className="size-3.5" />Owner: {project.owner?.full_name ?? "—"}</span>
            {(project.starts_on || project.target_on) && (
              <span className="flex items-center gap-1">
                <CalendarIcon className="size-3.5" />
                {project.starts_on ? date(project.starts_on) : "—"} → {project.target_on ? date(project.target_on) : "no target"}
              </span>
            )}
            <span>Your access: {can.role ? projectRoleLabel(can.role) : can.manage ? "Manager" : "View (committee)"}</span>
          </div>
          {project.description && <p className="max-w-prose text-sm whitespace-pre-wrap">{project.description}</p>}
          {can.manage && (
            <div className="flex flex-wrap gap-2">
              <ProjectDialog project={project} />
              <CoverButton projectId={project.id} hasCover={!!detail.coverUrl} />
            </div>
          )}
        </div>
      </div>

      <nav className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0" aria-label="Project sections">
        <ul className="flex min-w-max gap-1 border-b">
          {TABS.map((t) => (
            <li key={t.key}>
              <Link
                href={t.key === "overview" ? `/projects/${project.id}` : `/projects/${project.id}?tab=${t.key}`}
                scroll={false}
                className={cn("-mb-px block border-b-2 px-3 py-2 text-sm", tab === t.key ? "border-foreground font-medium" : "border-transparent text-muted-foreground hover:text-foreground")}
                aria-current={tab === t.key ? "page" : undefined}
              >
                {t.label}
                {t.key === "assets" && detail.assets.length > 0 && <span className="ml-1 text-xs text-muted-foreground">{detail.assets.length}</span>}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {tab === "overview" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="space-y-6">
            <Section
              title={`Linked tasks${prog.total ? ` · ${prog.done}/${prog.total} done` : ""}`}
              action={can.contribute && (
                <LinkWork projectId={project.id} kind="task"
                  options={tasks.filter((t) => !linkedTasks.has(t.id)).map((t) => ({ value: t.id, label: t.title }))} />
              )}
            >
              {prog.total > 0 && <Progress value={prog.pct} aria-label={`${prog.pct}% of linked tasks done`} />}
              {detail.tasks.length === 0 ? <Empty>No tasks linked. Work is assigned and reviewed in Tasks; link it here to track it.</Empty> : (
                <ul className="divide-y rounded-xl border">
                  {detail.tasks.map((t) => (
                    <li key={t.task_id} className="flex items-center gap-2 px-3 py-2 text-sm">
                      <div className="min-w-0 flex-1">
                        {t.can_open ? <Link href={`/tasks/${t.task_id}`} className="block truncate hover:underline">{t.title}</Link> : <span className="block truncate">{t.title}</span>}
                        <span className="text-xs text-muted-foreground">{committeeName(t.committee_id)}{t.due_at && <> · <DueLabel task={t} /></>}</span>
                      </div>
                      <TaskStatusBadge status={t.status} />
                      {can.contribute && <UnlinkWork projectId={project.id} kind="task" id={t.task_id} label={t.title} />}
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section
              title="Events"
              action={can.contribute && (
                <LinkWork projectId={project.id} kind="event"
                  options={events.filter((e) => !linkedEvents.has(e.id)).map((e) => ({ value: e.id, label: e.name }))} />
              )}
            >
              {detail.events.length === 0 ? <Empty>No events linked.</Empty> : (
                <ul className="divide-y rounded-xl border">
                  {detail.events.map((e) => (
                    <li key={e.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                      <Link href={`/events/${e.id}`} className="min-w-0 flex-1 truncate hover:underline">{e.name}</Link>
                      <EventStatusBadge status={e.status} />
                      {can.contribute && <UnlinkWork projectId={project.id} kind="event" id={e.id} label={e.name} />}
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </div>

          <div className="space-y-6">
            <Section title="Committees" action={can.manage && <InviteCommittee projectId={project.id} options={inviteOptions} />}>
              <ul className="divide-y rounded-xl border">
                {detail.committees.map((c) => (
                  <li key={c.committee_id} className="flex items-center gap-2 px-3 py-2 text-sm">
                    {c.committee && <CommitteeTag name={c.committee.short_name} color={c.committee.color} />}
                    <span className="flex-1 text-xs text-muted-foreground">
                      {c.committee_id === project.committee_id ? "Lead" : c.status === "invited" ? "Invited, waiting for their coordinator or head" : "Joined"}
                    </span>
                    <CommitteeButtons
                      projectId={project.id} committeeId={c.committee_id} name={c.committee?.short_name ?? "Committee"}
                      canAccept={c.status === "invited" && acc.atLeast(c.committee_id, "coordinator")}
                      canRemove={c.committee_id !== project.committee_id && (can.manage || acc.atLeast(c.committee_id, "coordinator"))}
                    />
                  </li>
                ))}
              </ul>
            </Section>

            <Section title={`Members · ${detail.members.length}`}>
              {staffable.length > 0 && <AddMember projectId={project.id} people={addable} roles={roleOptions} />}
              <ul className="divide-y rounded-xl border">
                {detail.members.map((m) => {
                  const p = m.membership?.profile;
                  const isMe = m.membership?.profile_id === me;
                  return (
                    <li key={m.membership_id} className="flex items-center gap-2 px-3 py-2 text-sm">
                      <PersonAvatar name={p?.full_name ?? "?"} url={p?.avatar_url ?? null} className="size-6" />
                      <div className="min-w-0 flex-1">
                        <Link href={`/people/${p?.id}`} className="block truncate hover:underline">{p?.full_name ?? "Member"}{isMe && " (you)"}</Link>
                        <span className="text-xs text-muted-foreground">{committeeName(m.committee_id)} · {projectRoleLabel(m.role)}</span>
                      </div>
                      <MemberControls
                        projectId={project.id} membershipId={m.membership_id} role={m.role} isMe={isMe}
                        canChangeRole={can.manage}
                        canRemove={can.manage || acc.atLeast(m.committee_id, "coordinator") || isMe}
                      />
                    </li>
                  );
                })}
              </ul>
            </Section>
          </div>
        </div>
      )}

      {tab === "updates" && (
        <div className="max-w-3xl space-y-4">
          {can.contribute && (
            <PostForm projectId={project.id} canAnnounce={can.manage}
              people={detail.members.flatMap((m) => (m.membership?.profile?.full_name && m.membership.profile_id !== me ? [m.membership.profile.full_name] : []))} />
          )}
          {detail.posts.length === 0 ? <Empty>No updates yet.</Empty> : detail.posts.map((post) => (
            <article key={post.id} className={cn("space-y-3 rounded-xl border p-3", post.kind === "announcement" && "border-foreground/30")}>
              <header className="flex items-start gap-2">
                <PersonAvatar name={post.author?.full_name ?? "?"} url={post.author?.avatar_url ?? null} className="size-7" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{post.author?.full_name ?? "Someone"}</p>
                  <p className="text-xs text-muted-foreground">{when(post.created_at)}</p>
                </div>
                {post.pinned && <PinIcon className="size-3.5 text-muted-foreground" aria-label="Pinned" />}
                {post.kind === "announcement" && <Badge>Announcement</Badge>}
                <PostActions postId={post.id} pinned={post.pinned} canPin={can.manage} canDelete={can.manage || post.author_id === me} />
              </header>
              <p className="text-sm whitespace-pre-wrap">{post.body}</p>
              {post.links.length > 0 && (
                <ul className="space-y-0.5 text-sm">
                  {post.links.map((l) => (
                    <li key={l}><a href={l} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 break-all underline-offset-4 hover:underline"><ExternalLinkIcon className="size-3.5 shrink-0" />{l}</a></li>
                  ))}
                </ul>
              )}
              <div className="space-y-2 border-t pt-2">
                {post.comments.map((c) => (
                  <div key={c.id} className="flex items-start gap-2 text-sm">
                    <p className="min-w-0 flex-1"><span className="font-medium">{c.author?.full_name ?? "Someone"}</span> <span className="whitespace-pre-wrap">{c.body}</span> <span className="text-xs text-muted-foreground">· {when(c.created_at)}</span></p>
                    {(can.manage || c.author_id === me) && <DeleteComment id={c.id} />}
                  </div>
                ))}
                <CommentForm projectId={project.id} postId={post.id} />
              </div>
            </article>
          ))}
        </div>
      )}

      {tab === "assets" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">Assets linked to this project that you can see. Files aren&rsquo;t copied: one asset can sit in many projects.</p>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" nativeButton={false} render={<Link href={`/assets?project=${project.id}`} />}>Open in library</Button>
              {uploadOptions && <UploadDialog options={uploadOptions} context={{ project_id: project.id }} />}
            </div>
          </div>
          {detail.assets.length === 0 ? <Empty>No assets yet.</Empty> : <AssetGrid assets={detail.assets} />}
        </div>
      )}

      {tab === "activity" && (
        detail.activity.length === 0 ? <Empty>Nothing yet.</Empty> : (
          <ol className="max-w-3xl divide-y rounded-xl border">
            {detail.activity.map((a) => {
              const d = (a.details ?? {}) as Record<string, string>;
              const extra = d.member ? name(d.member) : d.committee ? committeeName(d.committee) : d.to ? projectStatusLabel(d.to) : d.name ?? "";
              return (
                <li key={a.id} className="flex flex-wrap items-baseline gap-x-2 px-3 py-2 text-sm">
                  <span><span className="font-medium">{a.actor?.full_name ?? "System"}</span> {activityLabel(a.action)}{extra && <> · {extra}</>}{d.role && <> ({projectRoleLabel(d.role)})</>}</span>
                  <span className="ml-auto text-xs text-muted-foreground">{when(a.created_at)}</span>
                </li>
              );
            })}
          </ol>
        )
      )}
    </div>
  );
}
