import { workloadLevel, type WorkloadLevel, type WorkloadSettings } from "./workload.ts";

type Skill = { skill_id: string; proficiency: number | null; available: boolean; verified_at: string | null; is_learning?: boolean };
type Membership = { id: string; committee_id: string; status: string; team_ids: string[] };
export type Candidate = { id: string; full_name: string | null; email: string; memberships: Membership[]; skills: Skill[] };

export type Recommendation = {
  personId: string;
  membershipId: string;
  name: string;
  inTeam: boolean;
  matches: { skill_id: string; proficiency: number | null; verified: boolean; available: boolean }[];
  missing: string[];
  active: number;
  workload: WorkloadLevel;
  score: number;
};

/**
 * Rank active committee members for a task. Fit comes from registered skills (level, verification,
 * "available for work" flag); the open-task count pulls overloaded people down so work spreads out.
 * Weekly availability isn't collected yet, so it plays no part. Nobody is assigned automatically.
 */
export function recommend(opts: {
  people: Candidate[];
  committeeId: string;
  teamId?: string | null;
  skillIds: string[];
  activeCount: Map<string, number>;
  settings: WorkloadSettings;
}): Recommendation[] {
  const { people, committeeId, teamId, skillIds, activeCount, settings } = opts;
  const out: Recommendation[] = [];
  for (const p of people) {
    const m = p.memberships.find((x) => x.committee_id === committeeId && x.status === "active");
    if (!m) continue;
    const matches = skillIds
      .map((id) => p.skills.find((s) => s.skill_id === id && s.proficiency !== null))
      .filter((s): s is Skill => !!s)
      .map((s) => ({ skill_id: s.skill_id, proficiency: s.proficiency, verified: !!s.verified_at, available: s.available }));
    if (skillIds.length && !matches.length) continue;
    const active = activeCount.get(p.id) ?? 0;
    const workload = workloadLevel(active, settings);
    const fit = matches.reduce((sum, s) => sum + s.proficiency! + (s.verified ? 0.5 : 0) - (s.available ? 0 : 2), 0);
    const coverage = skillIds.length ? matches.length / skillIds.length : 0;
    const penalty = { available: 0, normal: 1, high: 3, overloaded: 6 }[workload];
    const inTeam = !!teamId && m.team_ids.includes(teamId);
    out.push({
      personId: p.id,
      membershipId: m.id,
      name: p.full_name ?? p.email,
      inTeam,
      matches,
      missing: skillIds.filter((id) => !matches.some((s) => s.skill_id === id)),
      active,
      workload,
      score: fit + coverage * 4 + (inTeam ? 1 : 0) - penalty - active * 0.25,
    });
  }
  return out.sort((a, b) => b.score - a.score || a.active - b.active || a.name.localeCompare(b.name));
}
