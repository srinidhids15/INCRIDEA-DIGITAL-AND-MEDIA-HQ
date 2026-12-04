// Profile completeness: what a member still needs to fill in. Equipment is optional (not everyone owns gear).
export type CompletionInput = {
  avatar_url: string | null;
  department: string | null;
  year_of_study: number | null;
  section: string | null;
  bio: string | null;
  phone: string | null | undefined; // undefined = not visible to the viewer; treated as filled
  skillCount: number;
  softwareCount: number;
  portfolioCount: number;
};

export const COMPLETION_STEPS: { key: string; label: string; done: (p: CompletionInput) => boolean; tab: string }[] = [
  { key: "photo", label: "Add a profile photo", done: (p) => !!p.avatar_url, tab: "details" },
  { key: "academic", label: "Add department, year and section", done: (p) => !!p.department && !!p.year_of_study && !!p.section, tab: "details" },
  { key: "phone", label: "Add a phone number", done: (p) => p.phone !== null && p.phone !== "", tab: "details" },
  { key: "bio", label: "Write a short intro", done: (p) => !!p.bio?.trim(), tab: "details" },
  { key: "skills", label: "Add at least 2 skills", done: (p) => p.skillCount >= 2, tab: "skills" },
  { key: "software", label: "Add the software you use", done: (p) => p.softwareCount >= 1, tab: "skills" },
  { key: "portfolio", label: "Link your portfolio or work samples", done: (p) => p.portfolioCount >= 1, tab: "portfolio" },
];

export function completion(p: CompletionInput) {
  const missing = COMPLETION_STEPS.filter((s) => !s.done(p));
  return { percent: Math.round(((COMPLETION_STEPS.length - missing.length) / COMPLETION_STEPS.length) * 100), missing };
}
