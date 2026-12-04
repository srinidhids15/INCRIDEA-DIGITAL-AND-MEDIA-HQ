import type { Metadata } from "next";
import { TasksView } from "./tasks-view";

export const metadata: Metadata = { title: "Tasks" };
export const instant = false;

export default async function TasksPage({ searchParams }: PageProps<"/tasks">) {
  return <TasksView raw={await searchParams} basePath="/tasks" title="Tasks" />;
}
