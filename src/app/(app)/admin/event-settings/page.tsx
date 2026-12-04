import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { getCommittees, getTaxonomy } from "@/lib/people/queries";
import { access } from "@/lib/people/access";
import { getEventConfig } from "@/lib/events/queries";
import { Badge } from "@/components/ui/badge";
import { CommitteeTag } from "@/components/people/badges";
import { ConfigActive, ConfigDialog } from "./settings-ui";

export const metadata: Metadata = { title: "Event settings" };
export const instant = false;

type Row = { id: string; name: string; sort_order: number; is_active: boolean; area?: string; skill_id?: string | null };

export default async function EventSettingsPage() {
  const session = await getSession();
  const can = access(session);
  const [committees, config, taxonomy] = await Promise.all([getCommittees(session.edition?.id), getEventConfig(), getTaxonomy()]);
  const mine = committees.filter((c) => can.atLeast(c.id, "head"));
  if (!mine.length) return <p className="text-sm text-muted-foreground">Event settings are managed by committee heads.</p>;
  const skillName = new Map(taxonomy.skills.map((s) => [s.id, s.name]));

  const list = (kind: "category" | "role" | "type", rows: Row[], committeeId?: string, skills?: { value: string; label: string }[]) => (
    <ul className="divide-y rounded-xl border">
      {rows.map((r) => (
        <li key={r.id} className="flex items-center gap-3 px-3 py-2 text-sm">
          <span className="w-8 text-xs text-muted-foreground tabular-nums">{r.sort_order}</span>
          <span className={`min-w-0 flex-1 ${r.is_active ? "" : "text-muted-foreground line-through"}`}>
            {r.name}
            {kind === "role" && (
              <span className="block text-xs text-muted-foreground">
                {r.area}{r.skill_id ? ` · suggests people with ${skillName.get(r.skill_id) ?? "a skill"}` : " · no skill linked"}
              </span>
            )}
          </span>
          {!r.is_active && <Badge variant="outline">Inactive</Badge>}
          <ConfigDialog kind={kind} committeeId={committeeId} row={r} skills={skills} />
          <ConfigActive kind={kind} id={r.id} active={r.is_active} />
        </li>
      ))}
      {rows.length === 0 && <li className="px-3 py-2 text-sm text-muted-foreground">None yet.</li>}
    </ul>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Event settings</h1>
        <p className="text-sm text-muted-foreground">Event categories are shared by all committees. Coverage roles and deliverable types belong to the committees you head. Deactivated items stay on past events.</p>
      </div>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-medium">Event categories</h2>
          <ConfigDialog kind="category" />
        </div>
        {list("category", config.categories)}
      </section>

      {mine.map((c) => {
        const skills = taxonomy.skills
          .filter((s) => s.is_active && (s.committee_ids.length === 0 || s.committee_ids.includes(c.id)))
          .map((s) => ({ value: s.id, label: `${s.name} (${s.category})` }));
        return (
          <section key={c.id} className="space-y-3">
            <h2 className="text-sm font-medium"><CommitteeTag name={c.name} color={c.color} /></h2>
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm text-muted-foreground">Coverage roles</h3>
                  <ConfigDialog kind="role" committeeId={c.id} skills={skills} />
                </div>
                {list("role", config.roles.filter((r) => r.committee_id === c.id), c.id, skills)}
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm text-muted-foreground">Deliverable types</h3>
                  <ConfigDialog kind="type" committeeId={c.id} />
                </div>
                {list("type", config.deliverableTypes.filter((t) => t.committee_id === c.id), c.id)}
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
