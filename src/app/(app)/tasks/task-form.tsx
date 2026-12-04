"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheckIcon, InfoIcon, PlusIcon, StarIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { SimpleSelect } from "@/components/people/simple-select";
import { MultiSelect, type GroupedOption } from "@/components/people/multi-select";
import { Level } from "@/components/people/badges";
import { useAction } from "@/components/people/use-action";
import { WorkloadBadge } from "@/components/tasks/task-badges";
import { createTask, updateTask } from "@/lib/tasks/actions";
import { PRIORITIES } from "@/lib/tasks/workflow";
import { recommend, type Candidate } from "@/lib/tasks/recommend";
import { workloadLevel, type WorkloadSettings } from "@/lib/tasks/workload";
import { fromIstInput } from "@/lib/tasks/dates";
import { reasonLabel } from "@/lib/availability/availability";

export type Scope = { committeeId: string; name: string; fullAccess: boolean; teamIds: string[] };
type TeamOpt = { id: string; name: string; committee_id: string };
type CategoryOpt = { id: string; name: string; committee_id: string };

export type TaskDefaults = {
  committee_id?: string;
  team_id?: string | null;
  category_id?: string | null;
  title?: string;
  description?: string | null;
  deliverables?: string | null;
  instructions?: string | null;
  priority?: string;
  start_on?: string | null;
  due_local?: string;
  skills?: string[];
  /** New task fulfils this cross-committee request: linked after it's created. */
  request_id?: string;
};

export function TaskForm({
  taskId,
  defaults = {},
  scopes,
  teams,
  categories,
  skillOptions,
  people,
  activeCount,
  settings,
}: {
  taskId?: string;
  defaults?: TaskDefaults;
  scopes: Scope[];
  teams: TeamOpt[];
  categories: CategoryOpt[];
  skillOptions: GroupedOption[];
  /** Only needed when creating (assignment happens on the task page afterwards). */
  people?: Candidate[];
  activeCount?: Record<string, number>;
  settings?: Record<string, WorkloadSettings>;
}) {
  const router = useRouter();
  const [pending, run] = useAction();
  const editing = !!taskId;
  const [committee, setCommittee] = useState(defaults.committee_id ?? (scopes.length === 1 ? scopes[0]!.committeeId : ""));
  const scope = scopes.find((s) => s.committeeId === committee);
  const teamChoices = teams.filter((t) => t.committee_id === committee && (scope?.fullAccess || scope?.teamIds.includes(t.id)));
  const [team, setTeam] = useState(defaults.team_id ?? (scope && !scope.fullAccess && scope.teamIds.length === 1 ? scope.teamIds[0]! : ""));
  const [skills, setSkills] = useState<string[]>(defaults.skills ?? []);
  const [assignees, setAssignees] = useState<string[]>([]);
  const [primary, setPrimary] = useState("");
  const [mode, setMode] = useState<"people" | "team">("people");
  const [teamPicked, setTeamPicked] = useState<string[] | null>(null); // team mode: reviewed member list
  const [due, setDue] = useState(defaults.due_local ?? "");

  const skillName = new Map(skillOptions.map((o) => [o.value, o.label]));
  const counts = new Map(Object.entries(activeCount ?? {}));
  const bands = settings?.[committee] ?? { normal_from: 2, high_from: 4, overloaded_from: 6 };

  // Who can be assigned: active members of the committee; team leaders only their own teammates.
  const pool = (people ?? []).flatMap((p) => {
    const m = p.memberships.find((x) => x.committee_id === committee && x.status === "active");
    if (!m || (scope && !scope.fullAccess && !(team && m.team_ids.includes(team)))) return [];
    return [{ person: p, membershipId: m.id, teamIds: m.team_ids }];
  });
  const nameOf = (membershipId: string) => {
    const p = pool.find((x) => x.membershipId === membershipId)?.person;
    return p ? (p.full_name ?? p.email) : "?";
  };
  // Availability "at the due time": the last 24 hours before the deadline.
  const dueIso = fromIstInput(due);
  const dueWindow = dueIso ? { from: new Date(Date.parse(dueIso) - 86_400_000).toISOString(), to: dueIso } : null;
  const recs =
    committee && people
      ? recommend({ people: pool.map((x) => x.person), committeeId: committee, teamId: team || null, skillIds: skills, activeCount: counts, settings: bands, window: dueWindow }).slice(0, 8)
      : [];
  const teamMembers = pool.filter((x) => team && x.teamIds.includes(team));

  const finalAssignees = mode === "team" ? (teamPicked ?? []) : assignees;
  const finalPrimary = finalAssignees.includes(primary) ? primary : (finalAssignees[0] ?? "");
  const add = (id: string) => setAssignees((a) => (a.includes(id) ? a : [...a, id]));

  const changeCommittee = (v: string) => {
    setCommittee(v);
    const s = scopes.find((x) => x.committeeId === v);
    setTeam(s && !s.fullAccess && s.teamIds.length === 1 ? s.teamIds[0]! : "");
    setAssignees([]);
    setTeamPicked(null);
  };

  return (
    <form
      action={(fd) => {
        if (editing) return run(() => updateTask(taskId, fd), "Task updated", () => router.push(`/tasks/${taskId}`));
        run(() => createTask(fd), "Task created", (id) => router.push(`/tasks/${id}`));
      }}
      className="grid gap-6 lg:grid-cols-[1fr_20rem]"
    >
      {defaults.request_id && <input type="hidden" name="request_id" value={defaults.request_id} />}
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="title">Title</Label>
          <Input id="title" name="title" required minLength={3} maxLength={160} defaultValue={defaults.title} placeholder="Edit promotional reel for Robo Wars" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="description">What needs to be done</Label>
          <Textarea id="description" name="description" rows={4} maxLength={5000} defaultValue={defaults.description ?? ""} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="deliverables">Expected deliverables</Label>
            <Textarea id="deliverables" name="deliverables" rows={3} maxLength={2000} defaultValue={defaults.deliverables ?? ""} placeholder="1080×1920 MP4, under 30 s" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="instructions">Additional instructions</Label>
            <Textarea id="instructions" name="instructions" rows={3} maxLength={2000} defaultValue={defaults.instructions ?? ""} />
          </div>
        </div>
        {!editing && (
          <div className="space-y-1.5">
            <Label htmlFor="links">Reference links</Label>
            <Textarea id="links" name="links" rows={2} placeholder={"One per line, optionally with a label:\nBrief | https://drive.google.com/…"} />
            <p className="text-xs text-muted-foreground">Images and PDFs (up to 10 MB) can be attached on the task page after it&rsquo;s created. Put footage and large files on Drive and link them.</p>
          </div>
        )}

        {!editing && people && (
          <fieldset className="space-y-3 rounded-xl border p-4" disabled={!committee}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <legend className="text-sm font-medium">Assign</legend>
              <ToggleGroup value={[mode]} onValueChange={(v) => v[0] && setMode(v[0] as "people" | "team")} variant="outline" size="sm">
                <ToggleGroupItem value="people">People</ToggleGroupItem>
                <ToggleGroupItem value="team" disabled={!team}>Whole team</ToggleGroupItem>
              </ToggleGroup>
            </div>
            {!committee && <p className="text-sm text-muted-foreground">Pick a committee first.</p>}

            {mode === "people" && committee && (
              <>
                <MultiSelect
                  options={pool.map((x) => ({ value: x.membershipId, label: x.person.full_name ?? x.person.email, hint: x.person.email }))}
                  value={assignees}
                  onChange={setAssignees}
                  placeholder={scope?.fullAccess ? "Choose members" : "Choose teammates"}
                />
                <div className="space-y-2">
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <InfoIcon className="size-3.5" />
                    {skills.length
                      ? "Suggested by required skills, level, verification and current open tasks."
                      : "Add required skills to see who fits best. Showing people with the lightest load."}{" "}
                    {dueWindow ? "People with time off in the 24 h before the deadline are ranked last and flagged." : "Set a deadline to check time off."}
                  </p>
                  {recs.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Nobody in this {scope?.fullAccess ? "committee" : "team"} has these skills yet.</p>
                  ) : (
                    <ul className="divide-y rounded-lg border">
                      {(skills.length ? recs : [...recs].sort((a, b) => Number(!!a.away) - Number(!!b.away) || a.active - b.active)).map((r) => (
                        <li key={r.membershipId} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
                          <span className="min-w-32 flex-1 font-medium">
                            {r.name}
                            {r.inTeam && <span className="ml-1.5 text-xs font-normal text-muted-foreground">in team</span>}
                          </span>
                          <span className="flex flex-wrap gap-x-3 gap-y-1">
                            {r.matches.map((m) => (
                              <span key={m.skill_id} className="inline-flex items-center gap-1 text-xs">
                                {skillName.get(m.skill_id)}
                                <Level value={m.proficiency} showLabel={false} />
                                {m.verified && <BadgeCheckIcon className="size-3.5 text-sky-600" aria-label="verified" />}
                                {!m.available && <span className="text-muted-foreground">(not taking work)</span>}
                              </span>
                            ))}
                          </span>
                          {r.away && <span className="text-xs text-amber-700 dark:text-amber-400">Away: {reasonLabel(r.away)}</span>}
                          <WorkloadBadge level={r.workload} count={r.active} />
                          <Button type="button" size="xs" variant={assignees.includes(r.membershipId) ? "secondary" : "outline"} onClick={() => add(r.membershipId)} disabled={assignees.includes(r.membershipId)}>
                            {assignees.includes(r.membershipId) ? "Added" : <><PlusIcon /> Add</>}
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            )}

            {mode === "team" && team && (
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">
                  Review who gets this task. Untick anyone who shouldn&rsquo;t.
                </p>
                <ul className="divide-y rounded-lg border">
                  {teamMembers.map((x) => {
                    const picked = teamPicked ?? teamMembers.map((t) => t.membershipId);
                    const n = counts.get(x.person.id) ?? 0;
                    return (
                      <li key={x.membershipId} className="flex items-center gap-3 px-3 py-2 text-sm">
                        <Checkbox
                          id={`tm-${x.membershipId}`}
                          checked={picked.includes(x.membershipId)}
                          onCheckedChange={(c) => setTeamPicked(c ? [...picked, x.membershipId] : picked.filter((p) => p !== x.membershipId))}
                        />
                        <Label htmlFor={`tm-${x.membershipId}`} className="flex-1 font-normal">{x.person.full_name ?? x.person.email}</Label>
                        <WorkloadBadge level={workloadLevel(n, bands)} count={n} />
                      </li>
                    );
                  })}
                  {teamMembers.length === 0 && <li className="px-3 py-2 text-sm text-muted-foreground">No active members in this team.</li>}
                </ul>
                {teamPicked === null && teamMembers.length > 0 && (
                  <Button type="button" size="sm" variant="outline" onClick={() => setTeamPicked(teamMembers.map((t) => t.membershipId))}>
                    Confirm these {teamMembers.length} members
                  </Button>
                )}
              </div>
            )}

            {finalAssignees.length > 0 && (
              <div className="space-y-2 border-t pt-3">
                <p className="text-xs font-medium text-muted-foreground">Assigned ({finalAssignees.length}) · the starred person is primarily responsible</p>
                <ul className="flex flex-wrap gap-2">
                  {finalAssignees.map((id) => (
                    <li key={id} className="inline-flex items-center gap-1 rounded-full border py-0.5 pr-1 pl-1 text-sm">
                      <Button type="button" variant="ghost" size="icon-xs" onClick={() => setPrimary(id)} aria-label={`Make ${nameOf(id)} primary`} aria-pressed={finalPrimary === id}>
                        <StarIcon className={finalPrimary === id ? "fill-amber-400 text-amber-500" : "text-muted-foreground"} />
                      </Button>
                      {nameOf(id)}
                      {mode === "people" && (
                        <Button type="button" variant="ghost" size="icon-xs" onClick={() => setAssignees((a) => a.filter((x) => x !== id))} aria-label={`Remove ${nameOf(id)}`}>
                          <XIcon />
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
                {finalAssignees.map((id) => <input key={id} type="hidden" name="assignees" value={id} />)}
                <input type="hidden" name="primary" value={finalPrimary} />
              </div>
            )}
            {mode === "team" && teamPicked === null && team && (
              <p className="text-xs text-muted-foreground">Nobody is assigned until you confirm the list.</p>
            )}
          </fieldset>
        )}
      </div>

      <aside className="space-y-4">
        <div className="space-y-1.5">
          <Label>Committee</Label>
          {editing ? (
            <p className="text-sm">{scopes.find((s) => s.committeeId === committee)?.name}</p>
          ) : (
            <SimpleSelect name="committee_id" value={committee} onValueChange={changeCommittee} options={scopes.map((s) => ({ value: s.committeeId, label: s.name }))} placeholder="Choose committee" />
          )}
        </div>
        <div className="space-y-1.5">
          <Label>Team {scope?.fullAccess && <span className="font-normal text-muted-foreground">(optional)</span>}</Label>
          <SimpleSelect
            name="team_id"
            value={team}
            onValueChange={(v) => { setTeam(v); setTeamPicked(null); if (scope && !scope.fullAccess) setAssignees([]); }}
            options={[...(scope?.fullAccess ? [{ value: "", label: "No team" }] : []), ...teamChoices.map((t) => ({ value: t.id, label: t.name }))]}
            placeholder={scope?.fullAccess ? "No team" : "Choose team"}
            disabled={!committee}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Category</Label>
          <SimpleSelect
            name="category_id"
            defaultValue={defaults.category_id ?? ""}
            key={committee}
            options={[{ value: "", label: "None" }, ...categories.filter((c) => c.committee_id === committee).map((c) => ({ value: c.id, label: c.name }))]}
            placeholder="None"
            disabled={!committee}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Priority</Label>
          <SimpleSelect name="priority" defaultValue={defaults.priority ?? "normal"} options={PRIORITIES} />
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
          <div className="space-y-1.5">
            <Label htmlFor="start_on">Start date</Label>
            <Input id="start_on" name="start_on" type="date" defaultValue={defaults.start_on ?? ""} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="due_at">Deadline <span className="font-normal text-muted-foreground">(IST)</span></Label>
            <Input id="due_at" name="due_at" type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label>Required skills</Label>
          <MultiSelect name="skills" options={skillOptions} value={skills} onChange={setSkills} placeholder="Skills & software" />
        </div>
        <div className="flex gap-2 pt-2">
          <Button type="submit" disabled={pending || !committee}>{editing ? "Save changes" : finalAssignees.length ? "Create & assign" : "Create task"}</Button>
          <Button type="button" variant="ghost" onClick={() => router.back()}>Cancel</Button>
        </div>
        {!editing && finalAssignees.length === 0 && committee && (
          <p className="text-xs text-muted-foreground">With nobody assigned, the task goes to the backlog.</p>
        )}
      </aside>
    </form>
  );
}
