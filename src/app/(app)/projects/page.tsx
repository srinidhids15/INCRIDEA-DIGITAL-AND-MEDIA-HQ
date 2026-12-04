import type { Metadata } from "next";
import { ProjectList } from "@/components/projects/project-list";

export const metadata: Metadata = { title: "Projects" };
export const instant = false;

export default function ProjectsPage() {
  return <ProjectList view="all" />;
}
