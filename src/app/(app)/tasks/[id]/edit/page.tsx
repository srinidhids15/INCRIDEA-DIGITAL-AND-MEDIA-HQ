import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { getTaskDetail } from "@/lib/tasks/queries";
import { toIstInput } from "@/lib/tasks/dates";
import { taskFormData } from "../../form-data";
import { TaskForm } from "../../task-form";

export const metadata: Metadata = { title: "Edit task" };
export const instant = false;

export default async function EditTaskPage({ params }: PageProps<"/tasks/[id]/edit">) {
  const { id } = await params;
  const session = await getSession();
  if (!session.edition) notFound();
  const [detail, data] = await Promise.all([getTaskDetail(id), taskFormData()]);
  if (!detail) notFound();
  const t = detail.task;
  if (!data.can.manages(t)) return <p className="text-sm text-muted-foreground">You can&rsquo;t edit this task.</p>;
  // Keep the task's current team/category selectable even if since deactivated.
  const scopes = data.scopes.some((s) => s.committeeId === t.committee_id) ? data.scopes : [];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <h1 className="text-xl font-semibold tracking-tight">Edit task</h1>
      <TaskForm
        taskId={t.id}
        defaults={{
          committee_id: t.committee_id,
          team_id: t.team_id,
          category_id: t.category_id,
          title: t.title,
          description: t.description,
          deliverables: t.deliverables,
          instructions: t.instructions,
          priority: t.priority,
          start_on: t.start_on,
          due_local: toIstInput(t.due_at),
          skills: detail.skillIds,
        }}
        scopes={scopes}
        teams={data.teams}
        categories={data.categories}
        skillOptions={data.skillOptions}
      />
    </div>
  );
}
