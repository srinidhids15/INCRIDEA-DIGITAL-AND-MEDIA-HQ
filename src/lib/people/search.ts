// Smart skill search: turns "Advanced Premiere Pro editor" into { skills: [Premiere Pro], minLevel: 3 }.
// Pure function (no imports) so it can be unit-tested with `node --test`.

export type SearchableSkill = { id: string; name: string; aliases: string[] };
export type ParsedQuery = { skills: SearchableSkill[]; minLevel: number | null; rest: string };

const LEVEL_WORDS: Record<string, number> = {
  beginner: 1, beginners: 1, basic: 1, novice: 1,
  intermediate: 2, mid: 2, decent: 2,
  advanced: 3, strong: 3, experienced: 3, skilled: 3,
  expert: 4, experts: 4, master: 4,
};

// Words that describe a person, not a skill: ignored once a skill has been recognised.
const FILLER = new Set([
  "a", "an", "the", "and", "or", "with", "in", "at", "for", "of", "who", "whos", "can", "knows", "know", "using",
  "use", "uses", "good", "great", "level", "person", "people", "someone", "member", "members", "editor", "editors",
  "designer", "designers", "creator", "creators", "artist", "artists", "operator", "operators", "user", "users",
  "experience", "skills", "skill",
]);

const normalise = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9/+.\- ]+/g, " ").replace(/\s+/g, " ").trim()} `;

export function parseSkillQuery(query: string, catalogue: SearchableSkill[]): ParsedQuery {
  let text = normalise(query);
  let minLevel: number | null = null;

  for (const [word, level] of Object.entries(LEVEL_WORDS)) {
    if (text.includes(` ${word} `)) {
      minLevel = Math.max(minLevel ?? 0, level);
      text = text.replaceAll(` ${word} `, " ");
    }
  }

  // Longest phrases first, so "adobe premiere pro" wins over "pro" and "premiere pro" over "pr".
  const phrases = catalogue
    .flatMap((skill) => [skill.name, ...skill.aliases].map((p) => ({ phrase: normalise(p), skill })))
    .filter((p) => p.phrase.trim().length > 1)
    .sort((a, b) => b.phrase.length - a.phrase.length);

  const found = new Map<string, SearchableSkill>();
  for (const { phrase, skill } of phrases) {
    if (text.includes(phrase)) {
      found.set(skill.id, skill);
      text = text.replaceAll(phrase, " ");
    }
  }

  const rest = text.split(" ").filter((w) => w && !(found.size > 0 && FILLER.has(w))).join(" ");
  return { skills: [...found.values()], minLevel, rest };
}
