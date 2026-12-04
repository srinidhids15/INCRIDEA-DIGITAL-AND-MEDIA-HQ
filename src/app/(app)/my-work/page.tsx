import type { Metadata } from "next";
import { TasksView } from "../tasks/tasks-view";

export const metadata: Metadata = { title: "My Work" };
export const instant = false;

export default async function MyWorkPage({ searchParams }: PageProps<"/my-work">) {
  return <TasksView raw={await searchParams} basePath="/my-work" title="My Work" forceScope="mine" />;
}
