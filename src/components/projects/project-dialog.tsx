"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PencilIcon, PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { SimpleSelect, type Option } from "@/components/people/simple-select";
import { useAction } from "@/components/people/use-action";
import { createProject, updateProject } from "@/lib/projects/actions";
import { PROJECT_STATUSES } from "@/lib/projects/projects";
import { PRIORITIES } from "@/lib/tasks/workflow";

type Project = { id: string; name: string; description: string | null; starts_on: string | null; target_on: string | null; priority: string; status: string };

/** Create a project (pick the lead committee) or edit one's details. */
export function ProjectDialog({ committees = [], project }: { committees?: Option[]; project?: Project }) {
  const [open, setOpen] = useState(false);
  const [pending, run] = useAction();
  const router = useRouter();
  const submit = (fd: FormData) =>
    project
      ? run(() => updateProject(project.id, fd), "Project saved", () => setOpen(false))
      : run(() => createProject(fd), "Project created", (id) => { setOpen(false); if (id) router.push(`/projects/${id}`); });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" variant={project ? "outline" : "default"} />}>
        {project ? <><PencilIcon /> Edit</> : <><PlusIcon /> New project</>}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{project ? "Edit project" : "New project"}</DialogTitle>
          <DialogDescription>
            {project ? "Details everyone on the project sees." : "Your committee leads it and you become its owner. Invite other committees from the project page."}
          </DialogDescription>
        </DialogHeader>
        <form action={submit} className="space-y-3">
          {!project && committees.length > 1 && (
            <div className="space-y-1.5">
              <Label htmlFor="p-committee">Lead committee</Label>
              <SimpleSelect id="p-committee" name="committee_id" options={committees} defaultValue={committees[0]!.value} />
            </div>
          )}
          {!project && committees.length === 1 && <input type="hidden" name="committee_id" value={committees[0]!.value} />}
          <div className="space-y-1.5">
            <Label htmlFor="p-name">Name</Label>
            <Input id="p-name" name="name" required minLength={3} maxLength={120} defaultValue={project?.name} placeholder="Incridea 2027 Aftermovie" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-desc">Description</Label>
            <Textarea id="p-desc" name="description" rows={3} maxLength={5000} defaultValue={project?.description ?? ""} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="p-start">Start</Label>
              <Input id="p-start" name="starts_on" type="date" defaultValue={project?.starts_on ?? ""} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-target">Target completion</Label>
              <Input id="p-target" name="target_on" type="date" defaultValue={project?.target_on ?? ""} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-priority">Priority</Label>
              <SimpleSelect id="p-priority" name="priority" options={PRIORITIES} defaultValue={project?.priority ?? "normal"} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-status">Status</Label>
              <SimpleSelect id="p-status" name="status" options={[...PROJECT_STATUSES]} defaultValue={project?.status ?? "active"} />
            </div>
          </div>
          <DialogFooter><Button type="submit" disabled={pending}>{project ? "Save" : "Create"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
