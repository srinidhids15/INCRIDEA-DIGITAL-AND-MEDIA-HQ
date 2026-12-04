import type { Metadata } from "next";
import { ProjectList } from "@/components/projects/project-list";

export const metadata: Metadata = { title: "Shared With Me" };
export const instant = false;

export default function SharedProjectsPage() {
  return <ProjectList view="shared" />;
}
