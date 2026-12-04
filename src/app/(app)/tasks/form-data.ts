import { getSession } from "@/lib/auth";
import { getCommittees, getDirectory, getTaxonomy, getTeams } from "@/lib/people/queries";
import { getTaskCategories, getWorkload, getWorkloadSettings, taskAccess } from "@/lib/tasks/queries";
import { awayFor, getAvailability } from "@/lib/availability/queries";
import type { Scope } from "./task-form";

/** Everything the task form needs: where this user may create tasks, and who could do them. */
export async function taskFormData() {
  const session = await getSession();
  const editionId = session.edition!.id;
  const [committees, teams, categories, taxonomy, people, workload, bandsFor, av] = await Promise.all([
    getCommittees(editionId),
    getTeams(editionId),
    getTaskCategories(),
    getTaxonomy(),
    getDirectory(editionId),
    getWorkload(),
    getWorkloadSettings(),
    getAvailability(editionId),
  ]);
  const can = taskAccess(session, teams);
  const scopes: Scope[] = committees.flatMap((c) => {
    const full = can.atLeast(c.id, "coordinator");
    const led = can.ledTeams.filter((t) => t.committee_id === c.id).map((t) => t.id);
    return full || led.length ? [{ committeeId: c.id, name: c.name, fullAccess: full, teamIds: led }] : [];
  });
  return {
    can,
    scopes,
    teams: teams.filter((t) => t.is_active).map((t) => ({ id: t.id, name: t.name, committee_id: t.committee_id })),
    categories: categories.filter((c) => c.is_active),
    skillOptions: taxonomy.skills
      .filter((s) => s.is_active)
      .map((s) => ({ value: s.id, label: s.name, group: `${s.kind === "software" ? "Software" : "Skills"} · ${s.category}`, hint: s.aliases.join(" ") })),
    people: people.map((p) => ({
      id: p.id,
      full_name: p.full_name,
      email: p.email,
      memberships: p.memberships.map((m) => ({ id: m.id, committee_id: m.committee_id, status: m.status, team_ids: m.team_ids })),
      skills: p.skills.map((s) => ({ skill_id: s.skill_id, proficiency: s.proficiency, available: s.available, verified_at: s.verified_at })),
      away: awayFor(av.blocksOf, p.id),
    })),
    activeCount: Object.fromEntries(workload.active),
    settings: Object.fromEntries(committees.map((c) => [c.id, bandsFor(c.id)])),
  };
}
