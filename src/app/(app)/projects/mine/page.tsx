import type { Metadata } from "next";
import { ProjectList } from "@/components/projects/project-list";

export const metadata: Metadata = { title: "My Projects" };
export const instant = false;

export default function MyProjectsPage() {
  return <ProjectList view="mine" />;
}
