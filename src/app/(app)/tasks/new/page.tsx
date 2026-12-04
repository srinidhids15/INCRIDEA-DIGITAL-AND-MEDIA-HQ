import Link from "next/link";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { taskFormData } from "../form-data";
import { TaskForm } from "../task-form";

export const metadata: Metadata = { title: "New task" };
export const instant = false;

export default async function NewTaskPage({ searchParams }: PageProps<"/tasks/new">) {
  const session = await getSession();
  if (!session.edition) return <p className="text-sm text-muted-foreground">There is no active edition yet.</p>;
  const sp = await searchParams;
  const data = await taskFormData();
  if (!data.scopes.length)
    return (
      <p className="text-sm text-muted-foreground">
        Only coordinators, heads and team leaders create tasks. <Link href="/my-work" className="underline">See your work</Link>.
      </p>
    );
  const team = typeof sp.team === "string" ? data.teams.find((t) => t.id === sp.team) : undefined;
  const committee = team?.committee_id ?? (typeof sp.committee === "string" ? sp.committee : undefined);
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.slice(0, 2000) : undefined);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">New task</h1>
        <p className="text-sm text-muted-foreground">Say what&rsquo;s needed, by when, and who owns it.</p>
      </div>
      <TaskForm
        defaults={{
          committee_id: data.scopes.some((s) => s.committeeId === committee) ? committee : undefined,
          team_id: team?.id,
          title: one(sp.title)?.slice(0, 160),
          description: one(sp.description),
          request_id: one(sp.request),
        }}
        scopes={data.scopes}
        teams={data.teams}
        categories={data.categories}
        skillOptions={data.skillOptions}
        people={data.people}
        activeCount={data.activeCount}
        settings={data.settings}
      />
    </div>
  );
}
