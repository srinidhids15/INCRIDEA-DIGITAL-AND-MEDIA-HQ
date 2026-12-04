// Directory filtering/sorting, kept pure so it can be unit-tested.
import { parseSkillQuery, type SearchableSkill } from "./search.ts";

type Membership = { committee_id: string; role: string; status: string; joined_on: string; team_ids: string[] };
type Skill = { skill_id: string; proficiency: number | null };
export type Person = {
  id: string;
  email: string;
  full_name: string | null;
  year_of_study: number | null;
  memberships: Membership[];
  skills: Skill[];
};

export type DirectoryParams = {
  q?: string;
  committee?: string;
  team?: string;
  year?: string;
  skills?: string; // comma-separated skill ids (skills and software share one id space)
  level?: string; // minimum proficiency 1–4 for the picked skills
  status?: string; // active (default) | inactive | all
  sort?: string; // name (default) | year | joined | match
  page?: string;
};

export const PAGE_SIZE = 25;

export function filterDirectory<P extends Person>(
  people: P[],
  params: DirectoryParams,
  catalogue: (SearchableSkill & { committee_ids: string[] })[],
) {
  const parsed = params.q ? parseSkillQuery(params.q, catalogue) : null;
  const picked = (params.skills ?? "").split(",").filter(Boolean);
  const wanted = [...new Set([...picked, ...(parsed?.skills.map((s) => s.id) ?? [])])];
  const minLevel = Math.max(Number(params.level) || 0, parsed?.minLevel ?? 0) || null;
  const words = parsed?.rest.split(" ").filter(Boolean) ?? [];
  const status = params.status ?? "active";
  const skillCommittees = new Set(catalogue.filter((s) => wanted.includes(s.id)).flatMap((s) => s.committee_ids));

  const scored = people.flatMap((p) => {
    // Memberships in scope: the chosen committee (if any), with the chosen status.
    const ms = p.memberships.filter(
      (m) => (!params.committee || m.committee_id === params.committee) && (status === "all" || m.status === status),
    );
    if (ms.length === 0) return [];
    if (params.team && !ms.some((m) => m.team_ids.includes(params.team!))) return [];
    if (params.year && String(p.year_of_study) !== params.year) return [];

    const hay = `${p.full_name ?? ""} ${p.email}`.toLowerCase();
    if (!words.every((w) => hay.includes(w))) return [];

    let score = 0;
    for (const id of wanted) {
      const s = p.skills.find((x) => x.skill_id === id);
      if (!s || s.proficiency === null || (minLevel && s.proficiency < minLevel)) return [];
      score += s.proficiency;
    }
    // People in a committee the skill belongs to rank first among equals.
    if (wanted.length && ms.some((m) => skillCommittees.has(m.committee_id))) score += 0.5;
    return [{ person: p, score, joined: ms.map((m) => m.joined_on).sort()[0] }];
  });

  const sort = params.sort ?? (wanted.length ? "match" : "name");
  const byName = (a: (typeof scored)[number], b: (typeof scored)[number]) =>
    (a.person.full_name ?? a.person.email).localeCompare(b.person.full_name ?? b.person.email);
  scored.sort((a, b) => {
    if (sort === "match") return b.score - a.score || byName(a, b);
    if (sort === "year") return (a.person.year_of_study ?? 9) - (b.person.year_of_study ?? 9) || byName(a, b);
    if (sort === "joined") return a.joined.localeCompare(b.joined) || byName(a, b);
    return byName(a, b);
  });

  const total = scored.length;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(1, Number(params.page) || 1), pages);
  return {
    rows: scored.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((s) => s.person),
    total,
    page,
    pages,
    interpreted: parsed && (parsed.skills.length || parsed.minLevel) ? { skills: parsed.skills, minLevel } : null,
    sort,
  };
}
