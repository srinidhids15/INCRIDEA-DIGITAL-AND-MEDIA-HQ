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
import { createRequest, updateRequest } from "@/lib/requests/actions";
import { PRIORITIES } from "@/lib/tasks/workflow";

export type RequestOptions = { from: Option[]; to: Option[]; events: Option[]; projects: Option[]; skills: Option[] };
type Editable = {
  id: string; title: string; description: string | null; instructions: string | null; event_id: string | null; project_id: string | null;
  skill_id: string | null; members_needed: number; due_local: string; priority: string; reference_links: string[];
};
const NONE = { value: "", label: "None" };

/** Raise a request (saved as draft or submitted straight away) or edit one before it's reviewed. */
export function RequestDialog({ options, request }: { options: RequestOptions; request?: Editable }) {
  const [open, setOpen] = useState(false);
  const [pending, run] = useAction();
  const router = useRouter();
  const [from, setFrom] = useState(options.from[0]?.value ?? "");
  const submit = (fd: FormData) =>
    request
      ? run(() => updateRequest(request.id, fd), "Request saved", () => setOpen(false))
      : run(() => createRequest(fd), fd.get("submit") === "1" ? "Request submitted" : "Draft saved", (id) => { setOpen(false); if (id) router.push(`/requests/${id}`); });
  if (!request && !options.from.length) return null;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" variant={request ? "outline" : "default"} />}>
        {request ? <><PencilIcon /> Edit</> : <><PlusIcon /> New request</>}
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{request ? "Edit request" : "Request support from another committee"}</DialogTitle>
          <DialogDescription>Their coordinators and heads review it. Nothing is assigned until they accept.</DialogDescription>
        </DialogHeader>
        <form action={submit} className="space-y-3">
          {!request && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="r-from">From</Label>
                <SimpleSelect id="r-from" name="from_committee_id" options={options.from} value={from} onValueChange={setFrom} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="r-to">To</Label>
                <SimpleSelect id="r-to" name="to_committee_id" options={options.to.filter((o) => o.value !== from)} placeholder="Committee" />
              </div>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="r-title">Title</Label>
            <Input id="r-title" name="title" required minLength={3} maxLength={160} defaultValue={request?.title} placeholder="Videographer for Robo Wars finals" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="r-desc">What you need</Label>
            <Textarea id="r-desc" name="description" rows={3} maxLength={5000} defaultValue={request?.description ?? ""} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="r-event">Event</Label>
              <SimpleSelect id="r-event" name="event_id" options={[NONE, ...options.events]} defaultValue={request?.event_id ?? ""} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="r-project">Project</Label>
              <SimpleSelect id="r-project" name="project_id" options={[NONE, ...options.projects]} defaultValue={request?.project_id ?? ""} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="r-skill">Skill needed</Label>
              <SimpleSelect id="r-skill" name="skill_id" options={[NONE, ...options.skills]} defaultValue={request?.skill_id ?? ""} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="r-count">Members needed</Label>
              <Input id="r-count" name="members_needed" type="number" min={1} max={20} defaultValue={request?.members_needed ?? 1} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="r-due">Preferred deadline (IST)</Label>
              <Input id="r-due" name="due_at" type="datetime-local" defaultValue={request?.due_local ?? ""} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="r-priority">Priority</Label>
              <SimpleSelect id="r-priority" name="priority" options={PRIORITIES} defaultValue={request?.priority ?? "normal"} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="r-links">Reference links (one per line)</Label>
            <Textarea id="r-links" name="reference_links" rows={2} defaultValue={request?.reference_links.join("\n") ?? ""} placeholder="https://drive.google.com/…" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="r-instr">Additional instructions</Label>
            <Textarea id="r-instr" name="instructions" rows={2} maxLength={2000} defaultValue={request?.instructions ?? ""} />
          </div>
          <p className="text-xs text-muted-foreground">Attach files from the request page once it&rsquo;s saved.</p>
          <DialogFooter className="gap-2">
            {request ? (
              <Button type="submit" disabled={pending}>Save</Button>
            ) : (
              <>
                <Button type="submit" variant="outline" disabled={pending}>Save draft</Button>
                <Button type="submit" name="submit" value="1" disabled={pending}>Submit</Button>
              </>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
