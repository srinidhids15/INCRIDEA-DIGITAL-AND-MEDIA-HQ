import type { MemberSkill, TaxonomySkill } from "@/lib/people/queries";

/**
 * How many people have each skill, split by level (proficient = Advanced/Expert).
 * Wants-to-learn entries (no level) are not counted.
 */
export function SkillDistribution({
  people,
  catalogue,
  kind,
  limit = 8,
}: {
  people: { skills: MemberSkill[] }[];
  catalogue: TaxonomySkill[];
  kind: "skill" | "software";
  limit?: number;
}) {
  const byId = new Map(catalogue.filter((s) => s.kind === kind).map((s) => [s.id, s]));
  const counts = new Map<string, { total: number; strong: number }>();
  for (const p of people)
    for (const s of p.skills) {
      if (s.proficiency === null || !byId.has(s.skill_id)) continue;
      const c = counts.get(s.skill_id) ?? { total: 0, strong: 0 };
      c.total++;
      if (s.proficiency >= 3) c.strong++;
      counts.set(s.skill_id, c);
    }
  const rows = [...counts.entries()].sort((a, b) => b[1].total - a[1].total || b[1].strong - a[1].strong).slice(0, limit);
  const max = rows[0]?.[1].total ?? 1;
  if (!rows.length) return <p className="text-sm text-muted-foreground">No {kind === "skill" ? "skills" : "software"} recorded yet.</p>;
  return (
    <ul className="space-y-2" aria-label={`${kind === "skill" ? "Skills" : "Software"} distribution`}>
      {rows.map(([id, c]) => (
        <li key={id} className="space-y-1 text-sm">
          <div className="flex items-baseline justify-between gap-2">
            <span className="truncate" title={byId.get(id)!.name}>{byId.get(id)!.name}</span>
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
              {c.total} <span className="sr-only">people, {c.strong} advanced or expert</span>
              <span aria-hidden>· {c.strong}★</span>
            </span>
          </div>
          <span className="flex h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
            <span className="bg-foreground" style={{ width: `${(c.strong / max) * 100}%` }} />
            <span className="bg-foreground/35" style={{ width: `${((c.total - c.strong) / max) * 100}%` }} />
          </span>
        </li>
      ))}
      <li className="pt-1 text-xs text-muted-foreground">Dark bar and ★ = Advanced or Expert.</li>
    </ul>
  );
}
