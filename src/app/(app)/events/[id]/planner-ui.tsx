"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangleIcon, CheckIcon, ListTodoIcon, PencilIcon, PlusIcon, RotateCcwIcon, SparklesIcon, Trash2Icon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { SimpleSelect, type Option } from "@/components/people/simple-select";
import { useAction } from "@/components/people/use-action";
import { WorkloadBadge } from "@/components/tasks/task-badges";
import {
  cancelDuty, checkConflicts, completeDuty, createLinkedTask, deleteContentItem, deleteDeliverable, deleteEquipment, deleteRequirement,
  resolveDutyRequest, restoreDuty, saveContentItem, saveDeliverable, saveDuty, saveEquipment, saveRequirement, type Conflict,
} from "@/lib/events/actions";
import { CONTENT_PHASES, CONTENT_STATUSES, EQUIPMENT_SOURCES, EQUIPMENT_STATUSES } from "@/lib/events/constants";
import { EQUIPMENT_CATEGORIES } from "@/lib/people/constants";
import { recommend, type Candidate } from "@/lib/tasks/recommend";
import { reasonLabel } from "@/lib/availability/availability";
import { formatRange } from "@/lib/events/schedule";
import type { WorkloadSettings } from "@/lib/tasks/workload";

/** Ids every planner form carries for inserts. */
export type Scope = { eventId: string; committeeId: string; editionId: string };
const Hidden = ({ scope, id }: { scope: Scope; id?: string }) => (
  <>
    <input type="hidden" name="event_id" value={scope.eventId} />
    <input type="hidden" name="committee_id" value={scope.committeeId} />
    <input type="hidden" name="edition_id" value={scope.editionId} />
    {id && <input type="hidden" name="id" value={id} />}
  </>
);
const ist = (date: string, time: string) => (date && time ? new Date(`${date}T${time}:00+05:30`).toISOString() : null);

function Field({ label, htmlFor, children, hint }: { label: string; htmlFor?: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function EditTrigger({ edit, label }: { edit: boolean; label: string }) {
  return edit ? (
    <DialogTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Edit ${label}`} />}><PencilIcon /></DialogTrigger>
  ) : (
    <DialogTrigger render={<Button variant="outline" size="sm" />}><PlusIcon /> {label}</DialogTrigger>
  );
}

// ───────────── Generic remove ─────────────

const REMOVERS = { requirement: deleteRequirement, content: deleteContentItem, deliverable: deleteDeliverable, equipment: deleteEquipment };
export function RemoveButton({ kind, id, what }: { kind: keyof typeof REMOVERS; id: string; what: string }) {
  const [pending, run] = useAction();
  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Remove ${what}`} disabled={pending} />}><Trash2Icon /></AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove {what}?</AlertDialogTitle>
          <AlertDialogDescription>This removes it from the plan. Linked tasks stay as they are.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction onClick={() => run(() => REMOVERS[kind](id), "Removed")}>Remove</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// ───────────── Requirements ─────────────

export function RequirementDialog({
  scope, roles, sessions, value,
}: {
  scope: Scope;
  roles: Option[];
  sessions: Option[];
  value?: { id: string; role_id: string; session_id: string | null; required_count: number; mandatory: boolean; notes: string | null };
}) {
  const [open, setOpen] = useState(false);
  const [pending, run] = useAction();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <EditTrigger edit={!!value} label="Requirement" />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{value ? "Edit requirement" : "Add a coverage requirement"}</DialogTitle>
          <DialogDescription>How many people this event needs in a role. Nobody is assigned automatically.</DialogDescription>
        </DialogHeader>
        <form id="req-form" action={(fd) => run(() => saveRequirement(fd), "Requirement saved", () => setOpen(false))} className="space-y-3">
          <Hidden scope={scope} id={value?.id} />
          <Field label="Role">
            <SimpleSelect name="role_id" defaultValue={value?.role_id ?? ""} options={roles} placeholder="Pick a role" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="People needed" htmlFor="required_count">
              <Input id="required_count" name="required_count" type="number" min={1} max={50} defaultValue={value?.required_count ?? 1} required />
            </Field>
            {sessions.length > 1 && (
              <Field label="Session">
                <SimpleSelect name="session_id" defaultValue={value?.session_id ?? ""} options={[{ value: "", label: "Whole event" }, ...sessions]} placeholder="Whole event" />
              </Field>
            )}
          </div>
          <Field label="Notes" htmlFor="req-notes">
            <Input id="req-notes" name="notes" maxLength={500} defaultValue={value?.notes ?? ""} placeholder="e.g. one in the pit, one at the console" />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="mandatory" defaultChecked={value?.mandatory ?? true} className="size-4 accent-foreground" /> Mandatory (flag the event if unfilled)
          </label>
        </form>
        <DialogFooter>
          <Button type="submit" form="req-form" disabled={pending}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ───────────── Duties ─────────────

export type RoleInfo = { id: string; name: string; area: string; skill_id: string | null; requirement?: string };
export type DutyValue = {
  id: string;
  membership_id: string;
  team_id: string | null;
  role_id: string | null;
  session_id: string | null;
  responsibility: string;
  date: string;
  report: string;
  from: string;
  to: string;
  location: string | null;
  instructions: string | null;
  equipment_notes: string | null;
};
export type DutyContext = {
  scope: Scope;
  roles: RoleInfo[];
  sessions: { id: string; label: string; date: string; from: string; to: string; venue: string }[];
  defaultVenue: string;
  /** Members this user may assign (team leaders: only their teammates), shaped for recommend(). */
  candidates: (Candidate & { teamIds: string[] })[];
  teams: Option[];
  activeCount: Record<string, number>;
  settings: WorkloadSettings;
  /** Everyone's active duty windows (profile id → windows), to flag people already busy. */
  busy: Record<string, { id: string; from: string; to: string; label: string }[]>;
  canOverride: boolean;
};

const KIND_TEXT = { duty_overlap: "Overlapping duty", venue_clash: "Different venue at the same time", task_due: "Task due during this duty", unavailable: "Marked unavailable" } as const;

export function DutyDialog({ ctx, value, preset, triggerLabel }: { ctx: DutyContext; value?: DutyValue; preset?: { roleId?: string; sessionId?: string }; triggerLabel?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const firstSession = ctx.sessions.find((s) => s.id === preset?.sessionId) ?? ctx.sessions[0];
  const init = () => ({
    role: value?.role_id ?? preset?.roleId ?? "",
    member: value?.membership_id ?? "",
    team: value?.team_id ?? "",
    session: value?.session_id ?? preset?.sessionId ?? "",
    date: value?.date ?? firstSession?.date ?? "",
    report: value?.report ?? "",
    from: value?.from ?? firstSession?.from ?? "",
    to: value?.to ?? firstSession?.to ?? "",
    location: value?.location ?? firstSession?.venue ?? ctx.defaultVenue,
    responsibility: value?.responsibility ?? ctx.roles.find((r) => r.id === preset?.roleId)?.name ?? "",
  });
  const [f, setF] = useState(init);
  const [conflicts, setConflicts] = useState<Conflict[] | null>(null);
  const [override, setOverride] = useState("");
  const set = (p: Partial<ReturnType<typeof init>>) => {
    setF((x) => ({ ...x, ...p }));
    setConflicts(null);
  };

  const role = ctx.roles.find((r) => r.id === f.role);
  const fromIso = ist(f.date, f.report || f.from);
  let toIso = ist(f.date, f.to);
  if (fromIso && toIso && Date.parse(toIso) <= Date.parse(ist(f.date, f.from) ?? fromIso)) toIso = new Date(Date.parse(toIso) + 86_400_000).toISOString();
  const rank = (skillIds: string[]) =>
    recommend({
      people: ctx.candidates,
      committeeId: ctx.scope.committeeId,
      teamId: f.team || null,
      skillIds,
      activeCount: new Map(Object.entries(ctx.activeCount)),
      settings: ctx.settings,
      window: fromIso && toIso ? { from: fromIso, to: toIso } : null,
    });
  // Skilled people first (best fit, lightest load), then everyone else you can assign, by name.
  const skilled = role?.skill_id ? rank([role.skill_id]) : [];
  const ranked = [...skilled, ...rank([]).filter((r) => !skilled.some((s) => s.membershipId === r.membershipId)).sort((a, b) => a.name.localeCompare(b.name))];
  const busyNow = (personId: string) =>
    fromIso && toIso ? (ctx.busy[personId] ?? []).filter((w) => w.id !== value?.id && Date.parse(w.from) < Date.parse(toIso!) && Date.parse(fromIso) < Date.parse(w.to)) : [];
  const candidate = ctx.candidates.find((c) => c.memberships.some((m) => m.id === f.member));
  const hard = (conflicts ?? []).filter((c) => c.kind !== "task_due");

  const save = (overrideReason: string | null) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries({
      event_id: ctx.scope.eventId, committee_id: ctx.scope.committeeId, edition_id: ctx.scope.editionId, id: value?.id ?? "",
      membership_id: f.member, team_id: f.team, role_id: f.role, session_id: f.session, responsibility: f.responsibility,
      date: f.date, report: f.report, from: f.from, to: f.to, location: f.location ?? "", override_reason: overrideReason ?? "",
    })) fd.set(k, v);
    const form = document.getElementById(`duty-extra-${value?.id ?? "new"}`) as HTMLFormElement | null;
    if (form) for (const [k, v] of new FormData(form)) fd.set(k, v);
    start(async () => {
      const res = await saveDuty(fd);
      if (!res.ok) return void toast.error(res.error);
      toast.success(value ? "Duty updated" : "Duty assigned");
      setOpen(false);
      router.refresh();
    });
  };

  const check = () => {
    if (!f.member) return void toast.error("Pick a member.");
    if (!fromIso || !toIso) return void toast.error("Give the duty a date, a start and an end time.");
    start(async () => {
      const res = await checkConflicts(f.member, fromIso, toIso!, f.location || null, value?.id);
      if (!res.ok) return void toast.error(res.error);
      if (res.data!.length === 0) return save(null);
      setConflicts(res.data!);
    });
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) { setF(init()); setConflicts(null); setOverride(""); } }}>
      {value ? (
        <DialogTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Edit duty" />}><PencilIcon /></DialogTrigger>
      ) : (
        <DialogTrigger render={<Button variant={preset ? "ghost" : "outline"} size="sm" />}><PlusIcon /> {triggerLabel ?? "Assign"}</DialogTrigger>
      )}
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{value ? "Edit duty" : "Assign a duty"}</DialogTitle>
          <DialogDescription>Times are India time. Clashes are checked before anything is saved.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Coverage role">
            <SimpleSelect
              value={f.role}
              onValueChange={(v) => set({ role: v, responsibility: f.responsibility && f.responsibility !== role?.name ? f.responsibility : (ctx.roles.find((r) => r.id === v)?.name ?? "") })}
              options={[{ value: "", label: "General duty (no role)" }, ...ctx.roles.map((r) => ({ value: r.id, label: `${r.name}${r.requirement ? ` · ${r.requirement}` : ""}` }))]}
              placeholder="General duty (no role)"
            />
          </Field>
          <Field label="Responsibility" htmlFor="d-resp">
            <Input id="d-resp" value={f.responsibility} onChange={(e) => set({ responsibility: e.target.value })} maxLength={200} placeholder="What they're doing" />
          </Field>
        </div>

        <div className="space-y-1.5">
          <Label>Member</Label>
          <SimpleSelect
            value={f.member}
            onValueChange={(v) => set({ member: v })}
            options={ranked.map((r) => ({ value: r.membershipId, label: r.name }))}
            placeholder="Choose a member"
          />
          <ul className="max-h-44 space-y-1 overflow-y-auto rounded-lg border p-1" aria-label="Suggested members">
            {ranked.slice(0, 8).map((r) => {
              const clash = busyNow(r.personId);
              return (
                <li key={r.membershipId}>
                  <button
                    type="button"
                    onClick={() => set({ member: r.membershipId })}
                    className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted ${f.member === r.membershipId ? "bg-muted" : ""}`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate">{r.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {r.matches.length ? `Skill level ${Math.max(...r.matches.map((m) => m.proficiency ?? 0))}/4${r.matches.some((m) => m.verified) ? " · verified" : ""}` : role?.skill_id ? "No matching skill" : "Any member"}
                        {clash.length > 0 && <span className="text-amber-700 dark:text-amber-400"> · busy: {clash[0]!.label}</span>}
                        {r.away && <span className="text-amber-700 dark:text-amber-400"> · away: {reasonLabel(r.away)}</span>}
                      </span>
                    </span>
                    <WorkloadBadge level={r.workload} count={r.active} />
                  </button>
                </li>
              );
            })}
            {ranked.length === 0 && <li className="px-2 py-1.5 text-sm text-muted-foreground">Nobody you can assign here.</li>}
          </ul>
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <SparklesIcon className="size-3" /> Ranked by the role&rsquo;s skill, current task load and time off during this slot.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {ctx.teams.length > 0 && (
            <Field label="Team">
              <SimpleSelect value={f.team} onValueChange={(v) => set({ team: v })} options={[{ value: "", label: "No team" }, ...ctx.teams.filter((t) => !candidate || (candidate as { teamIds: string[] }).teamIds.includes(t.value))]} placeholder="No team" />
            </Field>
          )}
          {ctx.sessions.length > 1 && (
            <Field label="Session">
              <SimpleSelect
                value={f.session}
                onValueChange={(v) => {
                  const s = ctx.sessions.find((x) => x.id === v);
                  set(s ? { session: v, date: s.date, from: s.from, to: s.to, location: s.venue || ctx.defaultVenue } : { session: "" });
                }}
                options={[{ value: "", label: "Not tied to a session" }, ...ctx.sessions.map((s) => ({ value: s.id, label: s.label }))]}
                placeholder="Not tied to a session"
              />
            </Field>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="Date" htmlFor="d-date"><Input id="d-date" type="date" value={f.date} onChange={(e) => set({ date: e.target.value })} required /></Field>
          <Field label="Report at" htmlFor="d-rep"><Input id="d-rep" type="time" value={f.report} onChange={(e) => set({ report: e.target.value })} /></Field>
          <Field label="Start" htmlFor="d-from"><Input id="d-from" type="time" value={f.from} onChange={(e) => set({ from: e.target.value })} required /></Field>
          <Field label="End" htmlFor="d-to"><Input id="d-to" type="time" value={f.to} onChange={(e) => set({ to: e.target.value })} required /></Field>
        </div>
        <Field label="Location or stage" htmlFor="d-loc">
          <Input id="d-loc" value={f.location ?? ""} onChange={(e) => set({ location: e.target.value })} maxLength={160} />
        </Field>
        <form id={`duty-extra-${value?.id ?? "new"}`} className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => e.preventDefault()}>
          <Field label="Instructions" htmlFor="d-ins"><Textarea id="d-ins" name="instructions" rows={2} maxLength={2000} defaultValue={value?.instructions ?? ""} /></Field>
          <Field label="Equipment needed" htmlFor="d-eq"><Textarea id="d-eq" name="equipment_notes" rows={2} maxLength={500} defaultValue={value?.equipment_notes ?? ""} placeholder="e.g. 70–200mm, 2 batteries" /></Field>
        </form>

        {conflicts && conflicts.length > 0 && (
          <div className="space-y-2 rounded-lg border border-amber-600/40 bg-amber-50 p-3 text-sm dark:bg-amber-950/30" role="alert">
            <p className="flex items-center gap-1.5 font-medium text-amber-800 dark:text-amber-300"><AlertTriangleIcon className="size-4" /> Check before saving</p>
            <ul className="space-y-1">
              {conflicts.map((c, i) => (
                <li key={i}>
                  {c.kind === "unavailable" ? <span className="font-medium">{c.title}</span> : <><span className="font-medium">{KIND_TEXT[c.kind]}:</span> {c.title}</>}
                  <span className="text-muted-foreground"> · {formatRange(c.starts_at, c.kind === "unavailable" ? c.ends_at : null)}{c.location ? ` · ${c.location}` : ""}</span>
                </li>
              ))}
            </ul>
            {hard.length > 0 &&
              (ctx.canOverride ? (
                <Field label="Override reason (recorded in the history)" htmlFor="d-ovr">
                  <Input id="d-ovr" value={override} onChange={(e) => setOverride(e.target.value)} maxLength={300} placeholder="Why this is OK" />
                </Field>
              ) : (
                <p className="text-amber-800 dark:text-amber-300">Only a coordinator or head can override a clash. Pick another time or member.</p>
              ))}
          </div>
        )}
        <DialogFooter>
          {!conflicts ? (
            <Button onClick={check} disabled={pending}>{value ? "Check & save" : "Check & assign"}</Button>
          ) : (
            <Button onClick={() => save(hard.length ? override.trim() : null)} disabled={pending || (hard.length > 0 && (!ctx.canOverride || override.trim().length < 3))}>
              {hard.length ? "Override and save" : "Save anyway"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function DutyActions({ id, status, canManage }: { id: string; status: string; canManage: boolean }) {
  const [pending, run] = useAction();
  const [reason, setReason] = useState("");
  if (!canManage) return null;
  if (status === "cancelled")
    return (
      <Button variant="ghost" size="icon-sm" aria-label="Restore duty" title="Restore" disabled={pending} onClick={() => run(() => restoreDuty(id), "Duty restored")}>
        <RotateCcwIcon />
      </Button>
    );
  if (status === "completed") return null;
  return (
    <>
      <Button variant="ghost" size="icon-sm" aria-label="Mark duty done" title="Mark done" disabled={pending} onClick={() => run(() => completeDuty(id), "Marked done")}>
        <CheckIcon />
      </Button>
      <AlertDialog onOpenChange={() => setReason("")}>
        <AlertDialogTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Cancel duty" title="Cancel duty" disabled={pending} />}><XIcon /></AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this duty?</AlertDialogTitle>
            <AlertDialogDescription>The member is notified. The duty stays in the history and can be restored.</AlertDialogDescription>
          </AlertDialogHeader>
          <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (optional, the member sees it)" maxLength={300} />
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction onClick={() => run(() => cancelDuty(id, reason), "Duty cancelled")}>Cancel duty</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function ResolveRequest({ id }: { id: string }) {
  const [pending, run] = useAction();
  const [note, setNote] = useState("");
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reply (optional)" maxLength={500} className="h-8" />
      <div className="flex gap-2">
        <Button size="sm" disabled={pending} onClick={() => run(() => resolveDutyRequest(id, true, note), "Approved: now edit or reassign the duty")}>Approve</Button>
        <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => resolveDutyRequest(id, false, note), "Declined")}>Decline</Button>
      </div>
    </div>
  );
}

// ───────────── Content schedule ─────────────

export type ContentValue = { id: string; phase: string; title: string; membership_id: string | null; planned_at: string; status: string; reference_url: string | null; notes: string | null };
export function ContentDialog({ scope, members, value }: { scope: Scope; members: Option[]; value?: ContentValue }) {
  const [open, setOpen] = useState(false);
  const [pending, run] = useAction();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <EditTrigger edit={!!value} label="Content item" />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{value ? "Edit content item" : "Add to the content schedule"}</DialogTitle>
          <DialogDescription>Approval happens on the linked task.</DialogDescription>
        </DialogHeader>
        <form id="content-form" action={(fd) => run(() => saveContentItem(fd), "Saved", () => setOpen(false))} className="space-y-3">
          <Hidden scope={scope} id={value?.id} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Phase"><SimpleSelect name="phase" defaultValue={value?.phase ?? "during"} options={CONTENT_PHASES} /></Field>
            <Field label="Status"><SimpleSelect name="status" defaultValue={value?.status ?? "planned"} options={CONTENT_STATUSES} /></Field>
          </div>
          <Field label="What goes out" htmlFor="c-title"><Input id="c-title" name="title" required maxLength={160} defaultValue={value?.title} placeholder="Opening coverage story" /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Responsible"><SimpleSelect name="membership_id" defaultValue={value?.membership_id ?? ""} options={[{ value: "", label: "Unassigned" }, ...members]} placeholder="Unassigned" /></Field>
            <Field label="Planned publishing time" htmlFor="c-at"><Input id="c-at" name="planned_at" type="datetime-local" defaultValue={value?.planned_at} /></Field>
          </div>
          <Field label="Reference" htmlFor="c-ref"><Input id="c-ref" name="reference_url" type="url" defaultValue={value?.reference_url ?? ""} placeholder="https://…" /></Field>
          <Field label="Notes" htmlFor="c-notes"><Textarea id="c-notes" name="notes" rows={2} maxLength={1000} defaultValue={value?.notes ?? ""} /></Field>
        </form>
        <DialogFooter><Button type="submit" form="content-form" disabled={pending}>Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ───────────── Deliverables ─────────────

export type DeliverableValue = {
  id: string; type_id: string | null; name: string; membership_id: string | null; due_at: string; format: string | null; dimensions: string | null;
  brief: string | null; reference_links: string[]; output_url: string | null;
};
export function DeliverableDialog({ scope, members, types, creative, value }: { scope: Scope; members: Option[]; types: Option[]; creative: boolean; value?: DeliverableValue }) {
  const [open, setOpen] = useState(false);
  const [pending, run] = useAction();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <EditTrigger edit={!!value} label={creative ? "Creative" : "Deliverable"} />
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{value ? "Edit" : "Add"} {creative ? "creative requirement" : "deliverable"}</DialogTitle>
          <DialogDescription>Create a task from it to run the submission and review workflow.</DialogDescription>
        </DialogHeader>
        <form id="deliv-form" action={(fd) => run(() => saveDeliverable(fd), "Saved", () => setOpen(false))} className="space-y-3">
          <Hidden scope={scope} id={value?.id} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={creative ? "Creative type" : "Type"}><SimpleSelect name="type_id" defaultValue={value?.type_id ?? ""} options={[{ value: "", label: "Other" }, ...types]} placeholder="Other" /></Field>
            <Field label="Name" htmlFor="dl-name"><Input id="dl-name" name="name" required maxLength={160} defaultValue={value?.name} /></Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={creative ? "Designer" : "Responsible"}><SimpleSelect name="membership_id" defaultValue={value?.membership_id ?? ""} options={[{ value: "", label: "Unassigned" }, ...members]} placeholder="Unassigned" /></Field>
            <Field label="Deadline" htmlFor="dl-due"><Input id="dl-due" name="due_at" type="datetime-local" defaultValue={value?.due_at} /></Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Format" htmlFor="dl-fmt"><Input id="dl-fmt" name="format" maxLength={80} defaultValue={value?.format ?? ""} placeholder="PNG, MP4, JPG set…" /></Field>
            <Field label="Dimensions or platform" htmlFor="dl-dim"><Input id="dl-dim" name="dimensions" maxLength={80} defaultValue={value?.dimensions ?? ""} placeholder="1080×1350 Instagram" /></Field>
          </div>
          <Field label="Brief" htmlFor="dl-brief"><Textarea id="dl-brief" name="brief" rows={2} maxLength={2000} defaultValue={value?.brief ?? ""} /></Field>
          <Field label="Reference links" htmlFor="dl-refs" hint="One per line."><Textarea id="dl-refs" name="reference_links" rows={2} defaultValue={value?.reference_links.join("\n") ?? ""} /></Field>
          <Field label="Delivered file or link" htmlFor="dl-out" hint="Drive/YouTube link to the final output. Large footage stays off the platform."><Input id="dl-out" name="output_url" type="url" defaultValue={value?.output_url ?? ""} placeholder="https://…" /></Field>
        </form>
        <DialogFooter><Button type="submit" form="deliv-form" disabled={pending}>Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function CreateTaskButton({ kind, id }: { kind: "deliverable" | "content"; id: string }) {
  const router = useRouter();
  const [pending, run] = useAction();
  return (
    <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(() => createLinkedTask(kind, id), "Task created", (taskId) => router.push(`/tasks/${taskId}`))}>
      <ListTodoIcon /> Create task
    </Button>
  );
}

// ───────────── Equipment ─────────────

export type EquipmentValue = {
  id: string; item: string; category: string; quantity: number; source: string; member_equipment_id: string | null; provider: string | null;
  responsible_membership_id: string | null; assignment_id: string | null; reserved_from: string; return_by: string; status: string; notes: string | null;
};
export function EquipmentDialog({
  scope, members, memberGear, duties, value,
}: {
  scope: Scope;
  members: Option[];
  memberGear: (Option & { category: string; availability: string })[];
  duties: Option[];
  value?: EquipmentValue;
}) {
  const [open, setOpen] = useState(false);
  const [pending, run] = useAction();
  const [source, setSource] = useState(value?.source ?? "member");
  const [gear, setGear] = useState(value?.member_equipment_id ?? "");
  const picked = memberGear.find((g) => g.value === gear);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <EditTrigger edit={!!value} label="Equipment" />
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{value ? "Edit equipment" : "Plan equipment"}</DialogTitle>
          <DialogDescription>A member&rsquo;s listed gear is never assumed free: keep it &ldquo;Requested&rdquo; until they confirm.</DialogDescription>
        </DialogHeader>
        <form id="gear-form" action={(fd) => run(() => saveEquipment(fd), "Saved", () => setOpen(false))} className="space-y-3">
          <Hidden scope={scope} id={value?.id} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Source"><SimpleSelect name="source" value={source} onValueChange={setSource} options={EQUIPMENT_SOURCES} /></Field>
            <Field label="Status"><SimpleSelect name="status" defaultValue={value?.status ?? "requested"} options={EQUIPMENT_STATUSES} /></Field>
          </div>
          {source === "member" && (
            <Field label="Member's item" hint={picked && picked.availability !== "available" ? `Owner lists it as ${picked.availability}.` : undefined}>
              <SimpleSelect name="member_equipment_id" value={gear} onValueChange={setGear} options={[{ value: "", label: "Not from a member's list" }, ...memberGear]} placeholder="Pick from members' gear" />
            </Field>
          )}
          <div className="grid gap-3 sm:grid-cols-[1fr_9rem_5rem]">
            <Field label="Item" htmlFor="g-item"><Input id="g-item" name="item" required maxLength={120} defaultValue={value?.item ?? picked?.label.split(" · ")[0]} key={gear} /></Field>
            <Field label="Category"><SimpleSelect name="category" defaultValue={value?.category ?? picked?.category ?? "other"} options={EQUIPMENT_CATEGORIES} key={gear} /></Field>
            <Field label="Qty" htmlFor="g-qty"><Input id="g-qty" name="quantity" type="number" min={1} max={50} defaultValue={value?.quantity ?? 1} /></Field>
          </div>
          {source !== "member" && <Field label="Owner or provider" htmlFor="g-prov"><Input id="g-prov" name="provider" maxLength={120} defaultValue={value?.provider ?? ""} placeholder="College AV room" /></Field>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Responsible person"><SimpleSelect name="responsible_membership_id" defaultValue={value?.responsible_membership_id ?? ""} options={[{ value: "", label: "Nobody yet" }, ...members]} placeholder="Nobody yet" /></Field>
            <Field label="For duty"><SimpleSelect name="assignment_id" defaultValue={value?.assignment_id ?? ""} options={[{ value: "", label: "Whole event" }, ...duties]} placeholder="Whole event" /></Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Reserved from" htmlFor="g-from"><Input id="g-from" name="reserved_from" type="datetime-local" defaultValue={value?.reserved_from} /></Field>
            <Field label="Return by" htmlFor="g-to"><Input id="g-to" name="return_by" type="datetime-local" defaultValue={value?.return_by} /></Field>
          </div>
          <Field label="Notes" htmlFor="g-notes"><Input id="g-notes" name="notes" maxLength={500} defaultValue={value?.notes ?? ""} /></Field>
        </form>
        <DialogFooter><Button type="submit" form="gear-form" disabled={pending}>Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
