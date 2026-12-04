import type { Metadata } from "next";
import Link from "next/link";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fetchAll, getCommittees, getTaxonomy } from "@/lib/people/queries";
import { access } from "@/lib/people/access";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusBadge } from "@/components/people/badges";
import { cn } from "@/lib/utils";
import { ActiveButton, CategoryDialog, SkillDialog, SuggestionReview } from "./skills-admin";

export const metadata: Metadata = { title: "Skills Library" };
export const instant = false;

export default async function SkillsAdminPage({ searchParams }: PageProps<"/admin/skills">) {
  const session = await getSession();
  if (!access(session).canManageSkills) {
    return <p className="text-sm text-muted-foreground">Only heads and Super Admins manage the skills library.</p>;
  }
  const { kind: rawKind } = await searchParams;
  const kind = rawKind === "software" ? "software" : "skill";
  const supabase = await createClient();
  const [taxonomy, committees, suggestions, usage] = await Promise.all([
    getTaxonomy(),
    getCommittees(session.edition?.id),
    supabase
      .from("skill_suggestions")
      .select("id, name, kind, note, committee_id, created_at, by:profiles!skill_suggestions_suggested_by_fkey(full_name, email)")
      .eq("status", "pending")
      .order("created_at"),
    fetchAll((a, b) => supabase.from("member_skills").select("skill_id").range(a, b)),
  ]);
  const usedBy = new Map<string, number>();
  for (const u of usage) usedBy.set(u.skill_id, (usedBy.get(u.skill_id) ?? 0) + 1);
  const committeeById = new Map(committees.map((c) => [c.id, c]));
  const categories = taxonomy.categories.filter((c) => c.kind === kind);
  const categoryOptions = taxonomy.categories.filter((c) => c.is_active).map((c) => ({ value: c.id, label: `${c.name} (${c.kind})`, kind: c.kind }));
  const committeeOptions = committees.map((c) => ({ value: c.id, label: c.name }));
  const pending = suggestions.data ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Skills Library</h1>
          <p className="text-sm text-muted-foreground">The shared list of skills and software members pick from. Deactivated items stay on profiles but can’t be newly added.</p>
        </div>
        <SkillDialog categories={categoryOptions} committees={committeeOptions} />
      </div>

      {pending.length > 0 && (
        <Card size="sm">
          <CardHeader><CardTitle>Suggestions to review ({pending.length})</CardTitle></CardHeader>
          <CardContent>
            <ul className="divide-y">
              {pending.map((s) => {
                const by = s.by as unknown as { full_name: string | null; email: string } | null;
                return (
                  <li key={s.id} className="flex flex-col gap-2 py-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="text-sm">
                      <p>
                        <span className="font-medium">{s.name}</span> <Badge variant="outline" className="ml-1 capitalize">{s.kind}</Badge>
                        {s.committee_id && <span className="text-muted-foreground"> · {committeeById.get(s.committee_id)?.short_name}</span>}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Suggested by {by?.full_name ?? by?.email ?? "a member"}
                        {s.note && ` — "${s.note}"`}
                      </p>
                    </div>
                    <SuggestionReview suggestion={s} categories={categoryOptions} />
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      )}

      <nav className="flex gap-1 border-b" aria-label="Skills or software">
        {(["skill", "software"] as const).map((k) => (
          <Link
            key={k}
            href={`/admin/skills?kind=${k}`}
            aria-current={k === kind ? "page" : undefined}
            className={cn("-mb-px border-b-2 px-3 py-2 text-sm", k === kind ? "border-foreground font-medium" : "border-transparent text-muted-foreground hover:text-foreground")}
          >
            {k === "skill" ? "Skills" : "Software"}{" "}
            <span className="text-muted-foreground">{taxonomy.skills.filter((s) => s.kind === k).length}</span>
          </Link>
        ))}
        <span className="ml-auto self-center pb-1"><CategoryDialog /></span>
      </nav>

      {categories.map((cat) => {
        const items = taxonomy.skills.filter((s) => s.category_id === cat.id);
        return (
          <section key={cat.id} className="space-y-2">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-medium">{cat.name}</h2>
              {!cat.is_active && <StatusBadge status="inactive" />}
              <CategoryDialog category={cat} />
              <ActiveButton id={cat.id} isActive={cat.is_active} kind="category" />
            </div>
            <div className="rounded-xl border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead className="hidden md:table-cell">Aliases</TableHead>
                    <TableHead className="hidden sm:table-cell">Committees</TableHead>
                    <TableHead className="w-20 text-right">People</TableHead>
                    <TableHead className="w-44" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.length === 0 && (
                    <TableRow><TableCell colSpan={5} className="text-muted-foreground">Nothing in this category yet.</TableCell></TableRow>
                  )}
                  {items.map((s) => (
                    <TableRow key={s.id} className={cn(!s.is_active && "text-muted-foreground")}>
                      <TableCell className="font-medium">
                        {s.name} {!s.is_active && <StatusBadge status="inactive" />}
                      </TableCell>
                      <TableCell className="hidden max-w-56 truncate text-muted-foreground md:table-cell">{s.aliases.join(", ") || "—"}</TableCell>
                      <TableCell className="hidden sm:table-cell">
                        {s.committee_ids.map((id) => committeeById.get(id)?.short_name).filter(Boolean).join(", ") || "—"}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{usedBy.get(s.id) ?? 0}</TableCell>
                      <TableCell className="text-right">
                        <SkillDialog skill={s} categories={categoryOptions} committees={committeeOptions} />
                        <ActiveButton id={s.id} isActive={s.is_active} kind="skill" />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </section>
        );
      })}
    </div>
  );
}
