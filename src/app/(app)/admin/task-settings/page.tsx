import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { getCommittees } from "@/lib/people/queries";
import { access } from "@/lib/people/access";
import { getTaskCategories, getWorkloadSettings } from "@/lib/tasks/queries";
import { Badge } from "@/components/ui/badge";
import { CommitteeTag } from "@/components/people/badges";
import { CategoryActive, CategoryDialog, WorkloadForm } from "./settings-ui";

export const metadata: Metadata = { title: "Task settings" };
export const instant = false;

export default async function TaskSettingsPage() {
  const session = await getSession();
  const can = access(session);
  const [committees, categories, bandsFor] = await Promise.all([getCommittees(session.edition?.id), getTaskCategories(), getWorkloadSettings()]);
  const mine = committees.filter((c) => can.atLeast(c.id, "head"));
  if (!mine.length) return <p className="text-sm text-muted-foreground">Task settings are managed by committee heads.</p>;

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Task settings</h1>
        <p className="text-sm text-muted-foreground">Task categories and workload bands for the committees you head.</p>
      </div>
      {mine.map((c) => {
        const cats = categories.filter((x) => x.committee_id === c.id);
        return (
          <section key={c.id} className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-medium"><CommitteeTag name={c.name} color={c.color} /></h2>
              <CategoryDialog committeeId={c.id} />
            </div>
            <div className="grid gap-4 lg:grid-cols-[1fr_18rem]">
              <ul className="divide-y rounded-xl border">
                {cats.map((cat) => (
                  <li key={cat.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <span className="w-8 text-xs text-muted-foreground tabular-nums">{cat.sort_order}</span>
                    <span className={`flex-1 ${cat.is_active ? "" : "text-muted-foreground line-through"}`}>{cat.name}</span>
                    {!cat.is_active && <Badge variant="outline">Inactive</Badge>}
                    <CategoryDialog committeeId={c.id} category={cat} />
                    <CategoryActive id={cat.id} active={cat.is_active} />
                  </li>
                ))}
                {cats.length === 0 && <li className="px-3 py-2 text-sm text-muted-foreground">No categories yet.</li>}
              </ul>
              <WorkloadForm committeeId={c.id} bands={bandsFor(c.id)} />
            </div>
          </section>
        );
      })}
    </div>
  );
}
